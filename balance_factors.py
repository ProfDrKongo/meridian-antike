"""Paired medium-map trials. Interventions are local to the worker, never saved as rules."""
from concurrent.futures import ProcessPoolExecutor
from contextlib import ExitStack
from itertools import product
import json
from pathlib import Path
from unittest.mock import patch

from balance_matrix import ORDERS, REALMS, simulate, strategy
from engine import game
from engine import strategy as planner
from rules.catalog import TECH

ARMS = tuple("".join(bits) for bits in product("01", repeat=3)) + ("delay", "terrain", "cap")


def trial(job):
    seed, order, offset, arm = job
    first, later, scale = (flag == "1" for flag in arm[:3])
    cost, income, legal = game.build_cost, game.income, planner.legal
    snapshot = {}

    def price(w, c, k):
        if c == "B" and k == "Siedler":
            use_control = first if len(game.owned(w, c, "cities")) == 1 else later
            if use_control:
                return 14
        return cost(w, c, k)

    def research(w, town, *, base=False):
        values = list(income(w, town, base=base))
        if not base and town["p"] != next(iter(game.owned(w, town["c"], "cities").values()))["p"]:
            values[3] = max(0, values[3] - 1)
        return values

    def wait(w, c):
        options = legal(w, c)
        if c == "B" and w["round"] < 4:
            ready = {a["unit"] for a in options if a["type"] == "FOUND_CITY"}
            return [a for a in options if a["type"] != "FOUND_CITY" and
                    not (a["type"] == "MOVE" and a["unit"] in ready)]
        return options

    def policy(w, c, profile):
        if arm == "cap" and len(game.owned(w, c, "cities")) >= 2:
            return dict(mode="RESEARCH" if profile == "EXPAND" else profile,
                        target=None, expires_turn=w["round"] + 1)
        return strategy(w, c, profile)

    def observe(w, c, turn, actions):
        if turn == 10:
            f = w["civs"][c]
            cities = game.owned(w, c, "cities")
            snapshot[c] = [len(cities), sum(game.income(w, t)[3] for t in cities.values()),
                           f["science"] + sum(TECH[k][0] for k in f["tech"])]

    with ExitStack() as stack:
        # Freeze the original production policy across every cost intervention.
        stack.enter_context(patch.object(planner, "_production", planner._basic_production))
        stack.enter_context(patch.object(game, "build_cost", price))
        if scale:
            stack.enter_context(patch.object(game, "income", research))
        if arm == "delay":
            stack.enter_context(patch.object(planner, "legal", wait))
        if arm == "terrain":
            stack.enter_context(patch.object(game, "terrain_yields", lambda w, p: [1, 1, 0, 0]))
        row = simulate(("medium", seed, order, offset, False, 0), policy=policy, observe=observe)
    if set(snapshot) != set(REALMS):
        raise ValueError(job)
    return dict(seed=seed, order=order, offset=offset, arm=arm, winner=row["winner"],
                turn=row["turn"], reason=row["reason"], first=row["realms"]["B"]["founded"],
                attacks=row["events"].get("ATTACK", 0), at10=snapshot)


if __name__ == "__main__":
    jobs = product((7, 19), ORDERS, range(4), ARMS)
    with ProcessPoolExecutor(max_workers=6) as pool:
        lines = []
        for row in pool.map(trial, jobs):
            lines.append(json.dumps(row, allow_nan=False))
            if len(lines) % 44 == 0:
                print(len(lines), flush=True)
    Path("reports/balance-factors.jsonl").write_bytes(("\n".join(lines)+"\n").encode())
