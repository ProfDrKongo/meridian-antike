"""Paired map-size trials with a deterministic, peaceful scripted opponent."""
import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import TypedDict

from engine.game import ActionValidator, legal, new_hex, owned
from engine.strategy import _move
from rules.antike import SPECIAL
from rules.catalog import END, TECH
from rules.maps import MAP_SIZES

SEEDS = (7, 19, 42)


def orders(w, race):
    """Same policy for every realm. One settler at a time, no hidden map peeking."""
    c = w["active"]
    opts = legal(w, c)
    towns = owned(w, c, "cities")
    units = owned(w, c, "units")
    actions = []
    research = [a for a in opts if a["type"] == "RESEARCH"
                and (race or a["tech"] != "Signal")]
    if research:
        # All unique technologies occupy the same priority slot in the catalog.
        actions.append(next((a for a in research if a["tech"] != "Signal"), research[0]))
    settlers = [i for i, u in units.items() if u["k"] == "Siedler"]
    for uid in settlers:
        found = dict(type="FOUND_CITY", unit=uid)
        moves = [a for a in opts if a["type"] == "MOVE" and a["unit"] == uid]
        if found in opts:
            actions.append(found)
        elif moves:
            actions.append(_move(w, c, "EXPAND", None, moves))
    target = 1 + (w["round"] >= 8) + (w["round"] >= 22)
    guards = sum(u["k"] == "Wache" for u in units.values())
    capital = next(iter(towns))
    for key, town in towns.items():
        if town["build"]:
            continue
        choices = []
        if key == capital and len(towns) < target and not settlers:
            choices.append("Siedler")
        if guards < len(towns) and key == capital:
            choices.append("Wache")
        choices.extend(("Brunnen", "Markt", SPECIAL[c]["building"]))
        for item in choices:
            action = dict(type="PRODUCE", city=key, item=item)
            if action in opts:
                actions.append(action)
                break
    return actions + [END]


class Trial(TypedDict):
    size: str
    seed: int
    mode: str
    rounds: int
    winner: str
    realms: dict[str, dict]


def run_trial(size, seed, race, max_rounds: int | None = 60) -> Trial:
    visits = Counter()
    w = new_hex(seed, map_size=size, difficulty="knight", human_player=None,
                culture=True, disease=True, max_rounds=max_rounds)
    stats = {c: dict(min_gold=f["gold"], deficit_turns=0, bankrupt_turns=0,
                     crisis_turns=0, city_turns=0, revisits=0, founded=[])
             for c, f in w["civs"].items()}
    while not w["winner"]:
        c, turn = w["active"], w["round"]
        actions = orders(w, race)
        for action in actions:
            if action["type"] == "MOVE":
                uid = action["unit"]
                visits[uid, w["units"][uid]["p"]] += 1
                stats[c]["revisits"] += visits[uid, action["to"]] > 0
        w = ActionValidator.run(w, c, actions)
        row = stats[c]
        f = w["civs"][c]
        towns = list(owned(w, c, "cities").values())
        row["min_gold"] = min(row["min_gold"], f["gold"])
        row["deficit_turns"] += f["gold"] < 0
        row["bankrupt_turns"] += f["bankruptcy_level"] >= 3
        row["city_turns"] += len(towns)
        row["crisis_turns"] += sum(t["disease"]["phase"] == "crisis" for t in towns)
        if any(a["type"] == "FOUND_CITY" for a in actions):
            row["founded"].append(turn)
        row.update(gold=f["gold"], pop=sum(t["pop"] for t in towns),
                   cities=len(towns), techs=len(f["tech"]),
                   science=f["science"] + sum(TECH[k][0] for k in f["tech"]),
                   crises=sum(t["disease"]["crises"] for t in towns))
        if turn == 40:
            row["at_40"] = {k: row[k] for k in ("gold", "pop", "cities", "techs", "science",
                                                 "deficit_turns", "crises", "crisis_turns", "city_turns")}
    return Trial(size=size, seed=seed, mode="race" if race else "economy",
                rounds=w["round"], winner=w["winner"], realms=stats)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs", type=int, default=3)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    with ProcessPoolExecutor(max_workers=args.jobs) as pool:
        trials = [pool.submit(run_trial, size, seed, race)
                  for size in MAP_SIZES for seed in SEEDS
                  for race in (True, False)]
        results = [job.result() for job in trials]
    lines = [json.dumps(row, ensure_ascii=False, sort_keys=True) for row in results]
    args.output.write_bytes(("[\n" + ",\n".join(lines) + "\n]\n").encode())
    for r in results:
        print(r["size"], r["seed"], r["mode"], r["rounds"], r["winner"],
              [row["cities"] for row in r["realms"].values()])


if __name__ == "__main__":
    main()
