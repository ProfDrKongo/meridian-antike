"""Local Ollama smoke game. All frames live in a temporary audit database."""
import asyncio
import json
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

import httpx

import app
from ai.ollama import client as ai
from audit import verify
from engine.game import new_hex, register_diplomacy_contacts


async def run():
    world = new_hex(19, map_size="small", difficulty="knight", human_player=None, culture=True)
    for side in sorted(world["civs"]):
        register_diplomacy_contacts(world, side)
    with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "game.db"):
        app.save("live", 0, "arena", world, {})
        async with httpx.AsyncClient(trust_env=False, timeout=None) as session:
            turns = []
            while not world["winner"] and world["round"] <= 10:
                actor, turn = world["active"], world["round"]
                started = time.monotonic()
                world, event = await ai.decide(world, session)
                elapsed = round(1000 * (time.monotonic() - started))
                ai.check(dict(reason=event["reason"], actions=event["actions"]))
                event.update(actor=actor, round=turn)
                app.save("live", len(turns) + 1, "arena", world, event)
                attempts = []
                for item in event["attempts"]:
                    try:
                        ai.STRATEGY_GUARD.validate(json.loads(item.get("response", "")))
                        valid = True
                    except (ValueError, ai.ValidationError):
                        valid = False if "response" in item else None
                    attempts.append(dict(ms=item["ms"], schema=valid, error=item.get("error")))
                row = dict(round=turn, actor=actor, source=event["source"], ms=elapsed,
                           attempts=attempts, plan=event.get("strategy"), actions=event["actions"],
                           contacts=world["civs"][actor]["known"])
                turns.append(row)
                print(turn, actor, event["source"], elapsed, attempts, flush=True)
        return dict(model=ai.MODEL, audit=verify("live"), turns=turns)


def write_report(result):
    rows = ",\n".join("    " + json.dumps(row, ensure_ascii=False) for row in result["turns"])
    header = json.dumps(dict(model=result["model"], audit=result["audit"]))
    content = header[:-1] + ', "turns": [\n' + rows + '\n]}\n'
    Path("reports/ai-live-check.json").write_bytes(content.encode())


if __name__ == "__main__":
    result = asyncio.run(run())
    write_report(result)
