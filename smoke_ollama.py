"""Live strategy benchmark, always using a separate temporary replay database."""
import argparse
import asyncio
from collections import Counter
from pathlib import Path
from statistics import mean
from tempfile import TemporaryDirectory
from time import perf_counter
from unittest.mock import patch

import httpx

import app
from audit import verify
from ai.ollama.client import MODEL, decide, prewarm
from engine.game import new_hex


async def play(client, seed, index):
    w = new_hex(seed, human_player=None, culture=True)
    game = str(index)
    app.save(game, 0, "arena", w, {})
    sources = Counter()
    turns = calls = 0
    start = perf_counter()
    while not w["winner"]:
        actor, current = w["active"], w["round"]
        w, event = await decide(w, client)
        event.update(actor=actor, round=current)
        turns += 1
        app.save(game, turns, "arena", w, event)
        sources[event["source"]] += 1
        calls += len(event["attempts"])
        if event["attempts"]:
            print(seed, turns, actor, event["source"], event.get("strategy", {}).get("mode"),
                  [(a["ms"], a.get("error", "OK")) for a in event["attempts"]], flush=True)
        if event["source"] == "Fallback":
            raise RuntimeError("Live-Test fehlgeschlagen: Fallback")
    duration = perf_counter()-start
    checked = verify(game)
    print(f"seed={seed} turns={turns} calls={calls} sources={dict(sources)} "
          f"winner={w['winner']} seconds={duration:.2f} verified={checked}", flush=True)
    return calls, turns


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seeds", type=int, nargs="+", default=[19, 20])
    parser.add_argument("--prewarm", action="store_true")
    args = parser.parse_args()
    with TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"smoke.db"):
        async with httpx.AsyncClient(timeout=None, trust_env=False) as client:
            if args.prewarm:
                await prewarm(client)
            results = [await play(client, seed, i) for i, seed in enumerate(args.seeds)]
    calls, turns = zip(*results)
    print(f"model={MODEL} games={len(results)} mean_calls={mean(calls):.2f} "
          f"mean_turns={mean(turns):.2f} reduction={1-sum(calls)/sum(turns):.1%}")


if __name__ == "__main__":
    asyncio.run(main())
