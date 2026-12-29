"""Paired first-settler trials using the active production policy."""
from concurrent.futures import ProcessPoolExecutor
from itertools import product
import json
from pathlib import Path
from unittest.mock import patch

from balance_matrix import ORDERS, SIZES, simulate, strategy
from engine import game


def trial(job: tuple[str, int, str, int, int]) -> dict:
    size, seed, order, offset, ap = job
    original = game.build_cost
    produced = None

    def price(w, c, k):
        if c == "B" and k == "Siedler" and produced is None:
            return ap
        return original(w, c, k)

    def observe(w, c, turn, actions):
        nonlocal produced
        if produced is None and any(u["k"] == "Siedler" for u in game.owned(w, "B", "units").values()):
            produced = turn

    with patch.object(game, "build_cost", price):
        row = simulate((size, seed, order, offset, False, 0), policy=strategy, observe=observe)
    realms = {
        r: dict(
            profile=v["profile"],
            founded=v["founded"],
            signal=v["signal"],
            cities=v.get("cities", 0),
            gold=v.get("gold", 0),
            deficit=v["deficit"],
            bankruptcy=v["bankruptcy"],
            crises=v.get("crises", 0),
        )
        for r, v in row["realms"].items()
    }
    return dict(size=size, seed=seed, order=order, offset=offset, ap=ap,
                produced=produced, founded=row["realms"]["B"]["founded"],
                winner=row["winner"], turn=row["turn"], reason=row["reason"],
                attacks=row["events"].get("ATTACK", 0), realms=realms)


if __name__ == "__main__":
    assert game.production_cost("B", "Siedler")[0] == 12
    jobs = [(size, seed, order, (i + j) % 4, ap)
            for size, (j, seed), (i, order), ap in
            product(SIZES, enumerate((31, 43, 59, 71)), enumerate(ORDERS), (8, 10, 12, 14))]
    with ProcessPoolExecutor(max_workers=8) as pool:
        lines = []
        for row in pool.map(trial, jobs):
            lines.append(json.dumps(row, allow_nan=False))
            if len(lines) % 12 == 0:
                print(len(lines), row["size"], flush=True)
    Path("reports/settlers.jsonl").write_bytes(("\n".join(lines) + "\n").encode())
