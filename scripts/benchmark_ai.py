"""Run with python -m scripts.benchmark_ai. One deterministic JSON row per side."""
import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from contextlib import ExitStack
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import sys
from unittest.mock import patch

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ai.ollama.client import disease_routine
from difficulty import LEVEL_NAMES
from engine import disease, game, strategy
from rules.disease import KEYS


def mandate(w, c):
    """Fixed strategy schedule shared by both versions, without an LLM or hidden targets."""
    turn = w["round"]
    rivals = sorted(set(game.contacts(w, c)) & (w["civs"].keys() - {c}))
    target = None
    if turn <= 10 or turn % 7 == 0:
        mode = "EXPAND"
    elif rivals and turn >= 16 and turn % 5:
        mode, target = "ATTACK", rivals[0]
    elif turn % 5 == 0:
        mode = "DIPLOMACY"
    else:
        mode = "RESEARCH" if turn % 2 else "DEFEND"
    return dict(mode=mode, target=target, expires_turn=turn + 1)


def observe(before, after, c, actions, stats):
    row = stats[c]
    row["turns"] += 1
    acted = {a.get("unit") for a in actions}
    ordered = {a["city"] for a in actions if a["type"] == "PRODUCE"}
    options = game.legal(before, c)
    # Count only opportunities visible at turn start. Exclude defensive waiting.
    idle_city = any(a["type"] == "PRODUCE" and a["city"] not in ordered
                    and not before["cities"][a["city"]]["build"] for a in options)
    idle_unit = any(a["type"] in ("BUILD", "FOUND_CITY") and a["unit"] not in acted
                    for a in options)
    row["idle_city"] += int(idle_city)
    row["idle_unit"] += int(idle_unit)
    row["passive"] += int(idle_city or idle_unit)
    for a in actions:
        if a["type"] == "BUILD":
            kind = a["improvement"]
            row[{"ROAD": "roads", "REPAIR": "repairs"}.get(kind, "improvements")] += 1
        elif a["type"] == "MEASURE":
            row["measures"] += 1
        elif a["type"] == "ATTACK":
            row["attacks"] += 1
        elif a["type"] == "FOUND_CITY":
            row["founded"] += 1
    for key, town in game.owned(after, c, "cities").items():
        old = before["cities"].get(key)
        if old and old["c"] != c:
            row["captured"] += 1
            stats[old["c"]]["lost"] += 1
        health = disease.state(town)
        if health["phase"] == "crisis":
            row[health["focus"]] += 1
    row["debt"] += int(after["civs"][c]["gold"] < 0)


def simulate(job):
    seed, size, level, horizon = job
    w = game.new_hex(seed, map_size=size, difficulty=level, human_player=None,
                     culture=True, culture_victory=not horizon, disease=True)
    stats = {c: Counter() for c in sorted(w["civs"])}
    digest = sha256()
    with ExitStack() as stack:
        if horizon:
            stack.enter_context(patch.object(game, "ROUND_LIMIT", horizon))
            stack.enter_context(patch.object(game, "_signal_victory", lambda faction: False))
        while not w["winner"]:
            c = w["active"]
            plan = mandate(w, c)
            actions = disease_routine(w, c, strategy.expand(w, c, plan))
            after = strategy.apply_plan(w, c, plan, actions)
            digest.update(json.dumps([c, plan, actions], sort_keys=True).encode())
            observe(w, after, c, actions, stats)
            w = after
    rows = []
    for c, counts in stats.items():
        cities = game.owned(w, c, "cities").values()
        civ = w["civs"].get(c, {})
        units = game.owned(w, c, "units").values()
        metrics = {k: counts[k] for k in (
            "turns", "founded", "roads", "improvements", "repairs", "attacks", "captured",
            "lost", "measures", *KEYS, "idle_city", "idle_unit", "passive", "debt")}
        rows.append(dict(seed=seed, size=size, level=level, civ=c, horizon=horizon,
                         winner=w["winner"], alive=int(c in w["civs"]), cities=len(cities),
                         mean_pop=round(sum(t["pop"] for t in cities) / max(1, len(cities)), 2),
                         routes=sum(r["civs"] == [c, c] for r in game.road_trade_routes(w, c)) if cities else 0,
                         tech=len(civ.get("tech", [])), culture=sum(t.get("culture", 0) for t in cities),
                         strength=sum(game.catalog(c)[u["k"]][2] * u["hp"] for u in units
                                      if u["k"] not in game.CIVILIAN_UNITS),
                         index=round(100 * counts["passive"] / max(1, counts["turns"]), 2),
                         trace=digest.hexdigest(), **metrics))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=40, choices=range(61),
                        metavar="0..60", help="0 uses normal victory rules")
    parser.add_argument("--seeds", type=int, nargs="+", default=[19, 43])
    parser.add_argument("--levels", nargs="+", choices=LEVEL_NAMES, default=LEVEL_NAMES)
    parser.add_argument("--sizes", nargs="+", choices=["small", "medium", "large"], default=["medium", "large"])
    parser.add_argument("--workers", type=int, default=4, help="independent games in parallel")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    jobs = product(args.seeds, args.sizes, args.levels, [args.rounds])
    with ProcessPoolExecutor(args.workers) as pool, args.output.open("x", encoding="utf8") as out:
        for rows in pool.map(simulate, jobs):
            for row in rows:
                print(json.dumps(row, sort_keys=True), file=out)
            out.flush()
            print(*(rows[0][key] for key in ("seed", "size", "level", "winner")), flush=True)


if __name__ == "__main__":
    main()
