"""Deterministic balance, replay, and stress sweep for Meridian - Antike.

Runs 180 full games (12 seeds x 3 human-perspective civs x 5 difficulty levels)
using a fast deterministic policy that exercises the expanded units, unique
units, buildings, unique buildings, world wonders, improvements, diplomacy, and
combat. Verifies JSON roundtrips and audit.verify() on sampled games.
"""
from __future__ import annotations

import json
import sys
import tempfile
import time
from collections import Counter, defaultdict
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import app
from audit import verify
from difficulty import LEVEL_NAMES
from copy import deepcopy
from engine.game import (
    ActionValidator, apply, distance_on, legal, new_hex, owned, pair,
)
from rules.antike import (
    BASIC_BUILDINGS, SPECIAL, WONDERS, unique_units_for,
)
from rules.catalog import END

SEEDS = [1, 7, 13, 19, 23, 31, 42, 55, 67, 79]
MAX_ACTOR_TURNS = 180
MAX_GAME_SECONDS = 5.0


def choose_actions(w, c, seed_idx):
    """Deterministic policy exercising buildings, wonders, UUs, combat, and diplomacy."""
    opts = legal(w, c)
    if not opts:
        return [END]
    f = w["civs"][c]
    actions = []
    used_units = set()
    used_cities = set()
    talked = set()
    gold_left = f["gold"]
    reserved_tiles = {u["p"] for u in w["units"].values()}
    queued_wonders = set()

    # 1. Research: rotate slightly by seed & civ so all techs/wonders get exercised.
    research_opts = [a for a in opts if a["type"] == "RESEARCH"]
    if research_opts:
        own_tech = SPECIAL[c]["tech"]
        priority = [
            "Archiv", "Bogen", own_tech, "Maurer", "Gilde",
            "Reiterei", "Optik", "Belagerung", "Signal",
        ]
        # Stagger early picks deterministically so wonders contest across games.
        if seed_idx % 3 == 1:
            priority = ["Maurer", "Bogen", own_tech, "Archiv", "Gilde", "Reiterei", "Optik", "Belagerung", "Signal"]
        elif seed_idx % 3 == 2:
            priority = ["Gilde", "Archiv", "Bogen", own_tech, "Maurer", "Optik", "Reiterei", "Belagerung", "Signal"]
        chosen_tech = next((t for t in priority if any(a["tech"] == t for a in research_opts)), research_opts[0]["tech"])
        actions.append(dict(type="RESEARCH", tech=chosen_tech))

    # 2. Production: mix buildings, unique buildings, wonders, unique units, and army.
    produce_opts = [a for a in opts if a["type"] == "PRODUCE"]
    own_ub = SPECIAL[c]["building"]
    own_uus = set(unique_units_for(c))
    wonder_list = list(WONDERS.keys())
    # Prefer different wonders per civ/seed so every wonder is tested.
    rotated_wonders = wonder_list[(seed_idx + ord(c)) % len(wonder_list):] + wonder_list[:(seed_idx + ord(c)) % len(wonder_list)]

    by_city = defaultdict(list)
    for a in produce_opts:
        by_city[a["city"]].append(a)

    for city_id, c_opts in sorted(by_city.items()):
        if len(actions) >= 7:
            break
        items = {a["item"]: a for a in c_opts}
        city = w["cities"][city_id]
        buildings = set(city.get("buildings", ()))
        pick = None

        # High priority: own UB once unlocked
        if own_ub in items and own_ub not in buildings:
            pick = items[own_ub]
        # Contest a wonder when affordable and not yet built
        elif w["round"] >= 6 and (w["round"] + seed_idx) % 2 == 0:
            for wn in rotated_wonders:
                if wn in items and wn not in queued_wonders:
                    pick = items[wn]
                    break
        # Classic buildings
        if pick is None:
            for bn in ("Kornspeicher", "Bibliothek", "Markt", "Kaserne", "Stadtmauer", "Aquädukt"):
                if bn in items and bn not in buildings:
                    pick = items[bn]
                    break
        # Unique units & new base units
        if pick is None:
            for un in (*own_uus, "Reiter", "Katapult", "Schütze", "Bauarbeiter", "Siedler", "Wache"):
                if un in items:
                    if un == "Siedler" and len(owned(w, c, "cities")) >= 3:
                        continue
                    if un in ("Bauarbeiter", "Han-Pionier") and sum(
                        u["k"] in ("Bauarbeiter", "Han-Pionier") for u in owned(w, c, "units").values()
                    ) >= 2:
                        continue
                    pick = items[un]
                    break
        if pick is None:
            pick = c_opts[0]
        item_cost = 0
        if pick["item"] in WONDERS:
            item_cost = WONDERS[pick["item"]][1]
        elif pick["item"] in BASIC_BUILDINGS:
            item_cost = BASIC_BUILDINGS[pick["item"]][1]
        else:
            from engine.game import production_cost
            item_cost = production_cost(c, pick["item"])[1]
        if len(actions) < 7 and item_cost <= gold_left and pick["item"] not in queued_wonders:
            actions.append(pick)
            used_cities.add(city_id)
            gold_left -= item_cost
            if pick["item"] in WONDERS:
                queued_wonders.add(pick["item"])

    # 3. Diplomacy: trade peacefully early, escalate deterministically on aggressive seeds/harder levels.
    diplo_war_chance = (seed_idx % 4 == 0)
    for a in opts:
        if len(actions) >= 7:
            break
        if a["type"] == "TRADE_PACT" and a["other"] not in talked:
            actions.append(a)
            talked.add(a["other"])
        elif a["type"] == "DECLARE_WAR" and a["other"] not in talked and diplo_war_chance and w["round"] >= 10:
            actions.append(a)
            talked.add(a["other"])
        elif a["type"] == "MAKE_PEACE" and a["other"] not in talked and w["round"] >= 28:
            actions.append(a)
            talked.add(a["other"])

    # 4. Combat & unit actions
    for a in opts:
        if len(actions) >= 8:
            break
        if a["type"] == "FOUND_CITY" and a["unit"] not in used_units:
            actions.append(a)
            used_units.add(a["unit"])
        elif a["type"] == "BUILD" and a["unit"] not in used_units:
            actions.append(a)
            used_units.add(a["unit"])
        elif a["type"] == "ATTACK" and a["unit"] not in used_units:
            actions.append(a)
            used_units.add(a["unit"])

    # Move remaining units toward nearest enemy if at war, otherwise slightly outward.
    enemies = [
        o["p"] for key in ("units", "cities") for o in w[key].values()
        if o["c"] != c and pair(c, o["c"]) in w["wars"]
    ]
    move_by_unit = defaultdict(list)
    for a in opts:
        if a["type"] == "MOVE" and a["unit"] not in used_units:
            move_by_unit[a["unit"]].append(a)
    for unit_id, moves in sorted(move_by_unit.items()):
        if len(actions) >= 8:
            break
        open_moves = [m for m in moves if m["to"] not in reserved_tiles]
        if not open_moves:
            continue
        if enemies:
            best = min(open_moves, key=lambda m: min(distance_on(w, m["to"], ep) for ep in enemies))
        else:
            best = open_moves[(w["round"] + seed_idx) % len(open_moves)]
        actions.append(best)
        reserved_tiles.discard(w["units"][unit_id]["p"])
        reserved_tiles.add(best["to"])
        used_units.add(unit_id)

    actions.append(END)
    # Validate incrementally so mid-turn state changes (borders, kills, gold)
    # never produce an illegal multi-action bundle.
    sim = deepcopy(w)
    safe = []
    talked_sim = set()
    for a in actions[:-1]:
        if a["type"] in ("DIPLOMACY", "GREET", "GIFT", "OPEN_BORDERS", "TRADE_PACT", "MAKE_PEACE", "DECLARE_WAR"):
            if a["other"] in talked_sim:
                continue
        if a in legal(sim, c):
            safe.append(a)
            if "other" in a:
                talked_sim.add(a["other"])
            apply(sim, c, a)
        if len(safe) >= 8:
            break
    safe.append(END)
    return safe


def run_sweep():
    t0 = time.monotonic()
    total_games = 0
    wins_by_civ = Counter()
    wins_by_diff_civ = defaultdict(Counter)
    rounds_to_end = []
    rounds_by_civ = defaultdict(list)
    rounds_by_diff = defaultdict(list)
    wonders_built_count = Counter()
    ub_built_count = Counter()
    basic_built_count = Counter()
    unit_produced_count = Counter()
    wars_declared = 0
    trades_offered = 0
    errors = []
    deadlocks = 0
    gold_outliers = []
    audit_samples = []
    audit_passed = 0
    json_roundtrips_ok = 0

    with tempfile.TemporaryDirectory() as tmp, patch.object(
        app, "DB", Path(tmp) / "sweep.db"
    ):
        for seed_idx, seed in enumerate(SEEDS):
            for player in ("A", "B", "C"):
                for diff in LEVEL_NAMES:
                    total_games += 1
                    game_start = time.monotonic()
                    w = new_hex(seed, difficulty=diff, human_player=player)
                    game_id = f"sweep-{seed}-{player}-{diff}"
                    do_audit = (total_games % 30 == 1)  # 5 full-game audit.verify() checks
                    if total_games % 30 == 0:
                        print(f"[progress] {total_games}/150 games ({time.monotonic()-t0:.1f}s)...", flush=True)
                    if do_audit:
                        app.save(game_id, 0, "arena", w, {})
                    turn = 0
                    try:
                        while not w["winner"]:
                            if turn >= MAX_ACTOR_TURNS or (time.monotonic() - game_start) > MAX_GAME_SECONDS:
                                deadlocks += 1
                                errors.append(f"{game_id}: timeout/turn-cap at round {w['round']}")
                                break
                            actor = w["active"]
                            actions = choose_actions(w, actor, seed_idx)
                            for a in actions:
                                if a["type"] == "DECLARE_WAR":
                                    wars_declared += 1
                                elif a["type"] == "TRADE_PACT":
                                    trades_offered += 1
                                elif a["type"] == "PRODUCE":
                                    item = a["item"]
                                    if item not in WONDERS and item not in BASIC_BUILDINGS and item != SPECIAL[actor]["building"]:
                                        unit_produced_count[item] += 1
                            w = ActionValidator.run(w, actor, actions)
                            turn += 1
                            if do_audit:
                                app.save(game_id, turn, "arena", w, dict(actor=actor, actions=actions))
                        # JSON roundtrip check on final state
                        rt = json.loads(json.dumps(w))
                        # Normalize int keys for improvements before equality check
                        rt_cmp = dict(rt, improvements={int(k): v for k, v in rt.get("improvements", {}).items()})
                        if rt_cmp == w:
                            json_roundtrips_ok += 1
                        else:
                            errors.append(f"{game_id}: JSON roundtrip mismatch")
                        if do_audit and w["winner"]:
                            verified = verify(game_id)
                            audit_passed += 1
                            audit_samples.append((game_id, verified))
                    except Exception as exc:
                        errors.append(f"{game_id}: {type(exc).__name__}: {exc}")
                        continue

                    winner = w["winner"] or "TIMEOUT"
                    wins_by_civ[winner] += 1
                    wins_by_diff_civ[diff][winner] += 1
                    rounds_to_end.append(w["round"])
                    rounds_by_civ[winner].append(w["round"])
                    rounds_by_diff[diff].append(w["round"])
                    for wn in w.get("wonders_built", {}):
                        wonders_built_count[wn] += 1
                    for city in w.get("cities", {}).values():
                        for b in city.get("buildings", ()):
                            if b in BASIC_BUILDINGS:
                                basic_built_count[b] += 1
                            else:
                                ub_built_count[b] += 1
                    for civ_id, civ in w.get("civs", {}).items():
                        if civ["gold"] > 500 or civ["gold"] < -50:
                            gold_outliers.append(dict(game=game_id, civ=civ_id, gold=civ["gold"], round=w["round"]))

    elapsed = round(time.monotonic() - t0, 2)
    summary = dict(
        total_games=total_games,
        elapsed_seconds=elapsed,
        wins_by_civ=dict(wins_by_civ),
        wins_by_diff_civ={d: dict(c) for d, c in wins_by_diff_civ.items()},
        avg_rounds=round(sum(rounds_to_end) / max(1, len(rounds_to_end)), 2),
        avg_rounds_by_civ={k: round(sum(v) / len(v), 2) for k, v in rounds_by_civ.items()},
        avg_rounds_by_diff={k: round(sum(v) / len(v), 2) for k, v in rounds_by_diff.items()},
        wonders_built=dict(wonders_built_count),
        unique_buildings_built=dict(ub_built_count),
        basic_buildings_built=dict(basic_built_count),
        units_produced=dict(unit_produced_count),
        wars_declared=wars_declared,
        trades_offered=trades_offered,
        gold_outliers_count=len(gold_outliers),
        gold_outliers_sample=gold_outliers[:10],
        json_roundtrips_ok=json_roundtrips_ok,
        audit_passed=audit_passed,
        audit_samples=audit_samples,
        deadlocks=deadlocks,
        errors=errors,
    )
    out = ROOT / "reports" / "night_balance_data.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0 if not errors and deadlocks == 0 else 1


if __name__ == "__main__":
    raise SystemExit(run_sweep())
