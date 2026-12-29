"""Paired 180-round strategy stress with an isolated eight-round maintenance shock."""
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from contextlib import nullcontext
import json
from pathlib import Path
from unittest.mock import patch

from balance_matrix import ORDERS, SIZES, simulate, strategy
from engine import strategy as planner


def trial(job):
    index, adaptive, seed = job
    builds = Counter()
    activity = Counter()
    original_scale = None

    def policy(w, c, profile):
        nonlocal original_scale
        turn = w["round"]
        if turn == 60 and c == "A":
            original_scale = w["rules"]["upkeep_mult"]
            w["rules"]["upkeep_mult"] = 3
            for faction in w["civs"].values():
                faction["gold"] = 3
        if turn == 68 and c == "A":
            w["rules"]["upkeep_mult"] = original_scale
        if planner._visible_leader(w, c):
            activity["visible_lead"] += 1
        return strategy(w, c, profile)

    def observe(w, c, turn, actions):
        for a in actions:
            if a["type"] == "PRODUCE":
                builds[a["item"]] += 1
                if turn > 30:
                    activity["later_orders"] += 1
        if turn > 30:
            if w["civs"][c]["gold"] < 0:
                activity["shock_debt" if 60 <= turn < 68 else "other_debt"] += 1
            if len(actions) == 1:
                activity["pass"] += 1
            if any(a["type"] not in ("MOVE", "END_TURN") for a in actions):
                activity["non_move_turns"] += 1

    context = nullcontext() if adaptive else patch.object(planner, "_production", planner._basic_production)
    with context:
        row = simulate((SIZES[index], seed, ORDERS[index], index, False, 180),
                       policy=policy, observe=observe)
    return dict(adaptive=adaptive, builds=dict(builds), activity=dict(activity), **row)


if __name__ == "__main__":
    with ProcessPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(trial, [(i, active, 19) for i in range(3) for active in (False, True)]))
    Path("reports/long-tactics.json").write_bytes(
        (json.dumps(results, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode())
