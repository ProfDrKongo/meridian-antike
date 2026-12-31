"""Shared Ollama configuration and bounded request queue."""
import asyncio
import logging
import os
import time
from collections import deque
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

import httpx

log = logging.getLogger("uvicorn.error")


def host(value):
    value = value.strip().rstrip("/") or "127.0.0.1:11434"
    if "://" not in value:
        value = "http://" + value
        if urlsplit(value).port is None:
            value += ":11434"
    # Wildcard bind addresses are not valid client destinations on Windows.
    parsed = urlsplit(value)
    if parsed.hostname in ("0.0.0.0", "::"):
        loopback = "127.0.0.1" if parsed.hostname == "0.0.0.0" else "[::1]"
        value = parsed._replace(netloc=loopback + (f":{parsed.port}" if parsed.port else "")).geturl()
    return value.removesuffix("/api")


HOST = host(os.getenv("OLLAMA_HOST", ""))
CONNECT = float(os.getenv("OLLAMA_CONNECT_TIMEOUT", "3"))
READ = float(os.getenv("DIPLOMACY_READ_TIMEOUT", "60"))
QUEUE = float(os.getenv("OLLAMA_QUEUE_TIMEOUT", "60"))
CTX = int(os.getenv("DIPLOMACY_NUM_CTX", "2048"))
PREDICT = int(os.getenv("DIPLOMACY_NUM_PREDICT", "128"))
if not (0 < CONNECT <= 30 and 0 < READ <= 180 and 0 < QUEUE <= 180 and CTX > 0 and PREDICT > 0):
    raise ValueError("Invalid Ollama timeout, context or prediction limit")


class QueueTimeout(TimeoutError):
    pass


class PriorityLimit:
    """FIFO per class. Running inference is never interrupted."""
    def __init__(self, capacity):
        self.free = capacity
        self.direct = deque()
        self.background = deque()

    async def acquire(self, direct=False):
        if self.free:
            self.free -= 1
            return
        queue = self.direct if direct else self.background
        waiter = asyncio.get_running_loop().create_future()
        queue.append(waiter)
        try:
            await waiter
        except asyncio.CancelledError:
            if waiter in queue:
                queue.remove(waiter)
            elif not waiter.cancelled():
                # Cancelled after release had already transferred this slot.
                self.release()
            raise

    def release(self):
        for queue in (self.direct, self.background):
            while queue:
                waiter = queue.popleft()
                if not waiter.done():
                    waiter.set_result(None)
                    return
        self.free += 1


@asynccontextmanager
async def slot(limit, *, direct=False):
    try:
        async with asyncio.timeout(QUEUE):
            if isinstance(limit, PriorityLimit):
                await limit.acquire(direct)
            else:
                await limit.acquire()
    except TimeoutError as exc:
        raise QueueTimeout("Ollama queue full") from exc
    try:
        yield
    finally:
        limit.release()


def diagnose(exc):
    if isinstance(exc, QueueTimeout):
        return "queue_timeout", "Ollama ist durch andere Anfragen ausgelastet.", False
    if isinstance(exc, httpx.ConnectError):
        return "offline", "Keine Verbindung zum Ollama-Dienst.", False
    if isinstance(exc, httpx.ConnectTimeout):
        return "connect_timeout", "Zeitüberschreitung beim Verbindungsaufbau.", True
    if isinstance(exc, (httpx.TimeoutException, TimeoutError)):
        return "read_timeout", "Zeitlimit für die Modellantwort überschritten.", True
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        if status == 404 and "model" in exc.response.text.lower():
            return "model_missing", "Modell in Ollama nicht gefunden.", False
        return f"http_{status}", f"Ollama meldet HTTP {status}.", status in (502, 503, 504)
    if isinstance(exc, httpx.TransportError):
        return "transport", "Verbindung zu Ollama unterbrochen.", isinstance(exc, (httpx.ReadError, httpx.RemoteProtocolError))
    if str(exc) == "empty":
        return "empty", "Das Modell hat keinen Text geliefert.", False
    if str(exc) == "length":
        return "length", "Das Modell hat das Ausgabelimit erreicht.", False
    return "invalid_response", "Ungültige oder unvollständige Modellantwort.", False


def elapsed(start):
    return round((time.monotonic() - start) * 1000)


async def resident_context(client, model):
    """Reuse an existing runner. Changing num_ctx can force a CPU model reload."""
    if not hasattr(client, "get"):
        return CTX
    try:
        async with asyncio.timeout(0.5):
            response = await client.get(HOST + "/api/ps", timeout=0.5)
            response.raise_for_status()
            for row in response.json()["models"]:
                size = row.get("context_length")
                if row.get("name") == model and isinstance(size, int) and CTX <= size <= 4096:
                    return size
    except (TimeoutError, httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        pass
    return CTX


async def request(client, limit, payload, timeout, stats, *, reuse=False):
    for attempt in (1, 2):
        stats["attempts"] = attempt
        start = time.monotonic()
        try:
            async with slot(limit, direct=True):
                stats["queue_ms"] += elapsed(start)
                if reuse:
                    payload["options"]["num_ctx"] = await resident_context(client, payload["model"])
                stats["num_ctx"] = payload["options"]["num_ctx"]
                async with asyncio.timeout(timeout + CONNECT):
                    response = await client.post(HOST + "/api/chat", json=payload,
                        timeout=httpx.Timeout(timeout, connect=CONNECT))
                    response.raise_for_status()
                    if isinstance(response, httpx.Response) and not response.content:
                        raise ValueError("empty")
                    data = response.json()
                    if not isinstance(data, dict):
                        raise ValueError("invalid response")
                    stats["load_ms"] = round((data.get("load_duration") or 0) / 1e6)
                    return data
        except (httpx.HTTPError, TimeoutError) as exc:
            code, _, transient = diagnose(exc)
            log.warning("Ollama diplomacy model=%s attempt=%s code=%s elapsed_ms=%d error=%r",
                        payload["model"], attempt, code, elapsed(start), exc)
            if not transient or attempt == 2:
                raise
            await asyncio.sleep(0.35)
    raise RuntimeError("Missing Ollama request attempt")
