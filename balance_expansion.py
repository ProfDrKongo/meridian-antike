"""Paired AI expansion trials. Run in the repository with python balance_expansion.py."""
import argparse
import importlib.util
import json
import subprocess
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from unittest.mock import patch

from engine import game

from balance_audit import remap_realms_by_start_position
from engine.game import new_hex, owned
from engine.strategy import apply_plan, expand

BASE = "fe8788d"


def trial(args):
    size, seed, order, baseline = args
    choose = expand
    if baseline:
        spec = importlib.util.spec_from_file_location("baseline_strategy", baseline)
        if not spec or not spec.loader:
            raise ImportError(baseline)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        choose = module.expand

    w = new_hex(seed, map_size=size, difficulty="knight", human_player=None,
                culture=True, disease=True)
    w = remap_realms_by_start_position(w, order)
    w["active"] = "A"  # Fixed turn order, rotate only the starting locations.
    stats: dict[str, dict] = {c: dict(first_order=None, first_city=None, deficit=0) for c in w["civs"]}
    while not w["winner"]:
        c, turn = w["active"], w["round"]
        plan = dict(mode="EXPAND", target=None, expires_turn=turn + 1)
        actions = choose(w, c, plan)
        row = stats[c]
        for a in actions:
            if a["type"] == "PRODUCE" and a["item"] == "Siedler":
                row["first_order"] = row["first_order"] or turn
            if a["type"] == "FOUND_CITY":
                row["first_city"] = row["first_city"] or turn
        w = apply_plan(w, c, plan, actions)
        row["deficit"] += int(w["civs"][c]["gold"] < 0)
    for c, row in stats.items():
        row.update(cities=len(owned(w, c, "cities")), gold=w["civs"][c]["gold"],
                   techs=len(w["civs"][c]["tech"]))
    return dict(size=size, seed=seed, order=order, version="before" if baseline else "after",
                winner=w["winner"], turn=w["round"], realms=stats)


def equal_cost_control():
    """Only for the nine standard-position games. Leave all other rules intact."""
    original = game.costs

    def neutral(c, k):
        result = original(c, k)
        if k == "Siedler":
            result[0] = 14
        return result

    with patch.object(game, "costs", neutral):
        for size in ("small", "medium", "large"):
            for seed in (7, 19, 42):
                row = trial((size, seed, "ABCD", None))
                print(size, seed, row["winner"], row["turn"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--equal-costs", action="store_true", help=equal_cost_control.__doc__)
    if parser.parse_args().equal_costs:
        equal_cost_control()
        raise SystemExit(0)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "baseline_strategy.py"
        path.write_bytes(subprocess.check_output(["git", "show", BASE + ":engine/strategy.py"]))
        jobs = [(size, seed, order, old) for size in ("small", "medium", "large")
                for seed in (7, 19, 42) for order in ("ABCD", "BCDA", "CDAB", "DABC")
                for old in (str(path), None)]
        with ProcessPoolExecutor(max_workers=3) as pool:
            rows = list(pool.map(trial, jobs))
    path = Path("reports/expansion-pairs.json")
    games = ",\n".join(json.dumps(row, allow_nan=False) for row in rows)
    path.write_bytes(('{"baseline":"' + BASE + '","games":[\n' + games + '\n]}\n').encode())
    print(path, len(rows), "games")
