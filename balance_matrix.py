"""Paired, deterministic mixed strategies and a separate endurance scenario."""
import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from contextlib import ExitStack
import json
from pathlib import Path
from typing import NotRequired, TypedDict
from unittest.mock import patch

from balance_audit import remap_realms_by_start_position
from engine import game
from engine.strategy import apply_plan, expand

REALMS = "ABCD"
MODES = ("EXPAND", "RESEARCH", "DEFEND", "DIPLOMACY")
SIZES = ("small", "medium", "large")
ORDERS = tuple(REALMS[i:] + REALMS[:i] for i in range(4))


class RealmStats(TypedDict):
    profile: str
    founded: int | None
    signal: int | None
    deficit: int
    bankruptcy: int
    cities: NotRequired[int]
    gold: NotRequired[int]
    crises: NotRequired[int]


def strategy(w, c, profile):
    towns = game.owned(w, c, "cities")
    settlers = any(u["k"] == "Siedler" for u in game.owned(w, c, "units").values())
    mode = profile
    # Keep founding parties moving. Each profile may establish a second city.
    if settlers or len(towns) < 2:
        mode = "EXPAND"
    elif profile == "EXPAND" and len(towns) >= 5:
        mode = "RESEARCH"
    elif profile == "DIPLOMACY" and w["round"] % 6 == 0 and len(towns) < 3:
        mode = "EXPAND"
    elif profile == "DEFEND" and w["round"] % 4 == 0 and len(towns) < 3:
        mode = "EXPAND"
    target = "Signal" if mode == "RESEARCH" and "Signal" not in w["civs"][c]["tech"] else None
    return dict(mode=mode, target=target, expires_turn=w["round"] + 1)


def simulate(job, *, policy=None, observe=None) -> dict:
    size, seed, order, offset, equal, horizon = job
    profiles = {c: MODES[(i + offset) % 4] for i, c in enumerate(REALMS)}
    w = game.new_hex(seed, map_size=size, human_player=None, difficulty="knight",
                     culture=True, culture_victory=not horizon, disease=True)
    w = remap_realms_by_start_position(w, order)
    w["active"] = "A"
    original = game.costs

    def equal_cost(c, item):
        result = original(c, item)
        if item == "Siedler":
            result[0] = 14
        return result

    events = Counter()
    modes = {c: Counter() for c in REALMS}
    stats = {c: RealmStats(profile=profiles[c], founded=None, signal=None, deficit=0,
                     bankruptcy=0) for c in REALMS}
    turn = 0
    checkpoints = []
    with ExitStack() as stack:
        if equal:
            stack.enter_context(patch.object(game, "costs", equal_cost))
        if horizon:
            stack.enter_context(patch.object(game, "ROUND_LIMIT", horizon))
            stack.enter_context(patch.object(game, "_signal_victory", lambda faction: False))
        while not w["winner"]:
            turn, c = w["round"], w["active"]
            plan = (policy or strategy)(w, c, profiles[c])
            actions = expand(w, c, plan)
            modes[c][plan["mode"]] += 1
            # EXPAND can found a city AND immediately order another settler.
            # Finish this expedition before deciding on the next one.
            if any(a["type"] == "FOUND_CITY" for a in actions):
                actions = [a for a in actions if not (
                    a["type"] == "PRODUCE" and a["item"] == "Siedler")]
            w = apply_plan(w, c, plan, actions)
            if observe:
                observe(w, c, turn, actions)
            events.update(a["type"] for a in actions)
            row = stats[c]
            f = w["civs"][c]
            if "Signal" in f["tech"] and not row["signal"]:
                row["signal"] = turn
            if len(game.owned(w, c, "cities")) > 1 and not row["founded"]:
                row["founded"] = turn
            row["deficit"] += int(f["gold"] < 0)
            row["bankruptcy"] += int(f["bankruptcy_level"] == 3)
            if horizon and c == "D" and turn in {50, 100, 150, 200, horizon}:
                checkpoints.append(dict(turn=turn, cities=len(w["cities"]),
                                        gold=[w["civs"][k]["gold"] for k in REALMS]))
                w = json.loads(json.dumps(w, allow_nan=False))
    for c, row in stats.items():
        cities = game.owned(w, c, "cities")
        row.update(cities=len(cities), gold=w["civs"][c]["gold"],
                   crises=sum(t["disease"]["crises"] for t in cities.values()))
    if policy is None and (not horizon or horizon >= 150) and any(
            not modes[c][profiles[c]] for c in REALMS):
        raise AssertionError((job, modes))
    winner = w["winner"]
    if horizon and (winner != "Remis" or turn != horizon or events["END_TURN"] != 4 * horizon):
        raise AssertionError(job)
    reason = "stress" if horizon else w.get("victory_reason") or (
        "limit" if winner == "Remis" else "Signal" if stats[winner]["signal"] else "conquest")
    return dict(size=size, seed=seed, order=order, offset=offset, equal=equal, horizon=horizon,
                turn=turn, winner=None if horizon else winner, reason=reason,
                events=dict(events), modes=modes, realms=stats, checkpoints=checkpoints)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=5)
    args = parser.parse_args()
    jobs = [(size, 19, ORDERS[i], i, False, 240) for i, size in enumerate(SIZES)]
    jobs += [(size, seed, order, offset, equal, 0) for size in SIZES for seed in (7, 19)
             for order in ORDERS for offset in range(4) for equal in (False, True)]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        results = []
        for result in pool.map(simulate, jobs):
            results.append(json.dumps(result, ensure_ascii=False, allow_nan=False))
            if len(results) % 16 == 0 or len(results) <= 3:
                print(len(results), result["size"], result["turn"], flush=True)
    Path("reports/mixed-matrix.jsonl").write_bytes(("\n".join(results) + "\n").encode())


if __name__ == "__main__":
    main()
