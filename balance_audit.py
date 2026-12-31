#!/usr/bin/env python3
"""Reproducible balance sweep and random-legal-action engine stress audit."""
import argparse
import copy
import json
import math
import random
import sys
import time
from itertools import permutations
from pathlib import Path
from statistics import mean, median, pstdev

from balance import expansion_benchmark, measure
from engine.game import (
    DIPLOMACY_ACTION_TYPES,
    ActionValidator,
    diplomacy_pair_key,
    unit_can_enter,
    legal,
    new,
    new_hex,
)
from rules.catalog import END, IMPASSABLE, N


def remap_realms_by_start_position(world, position_order):
    order = tuple(position_order)
    remapped = copy.deepcopy(world)
    starting_cities = sorted(remapped["cities"].values(), key=lambda city: city["p"])
    old_order = [city["c"] for city in starting_cities]
    if (len(order) != len(old_order) or set(order) != set(old_order)
            or set(order) != set(remapped["civs"])):
        raise ValueError("position_order must be a permutation of the active civilizations")
    mapping = dict(zip(old_order, order))

    from rules.antike import CITY_NAMES, city_hp
    old_civs = remapped["civs"]
    remapped["civs"] = {mapping[realm]: faction for realm, faction in old_civs.items()}
    for city in remapped["cities"].values():
        old_owner = city["c"]
        new_owner = mapping[old_owner]
        if city["hp"] == city_hp(old_owner):
            city["hp"] = city_hp(new_owner)
        city["c"] = new_owner
        if "name" in city:
            city["name"] = CITY_NAMES[new_owner][0]

    units = {}
    for unit_id, unit in remapped["units"].items():
        owner = unit["c"]
        if not unit_id.startswith(owner):
            raise ValueError(f"Unit id does not match its owner: {unit_id}")
        new_owner = mapping.get(owner, owner)
        unit["c"] = new_owner
        units[new_owner + unit_id[len(owner):]] = unit
    remapped["units"] = units

    for faction in remapped["civs"].values():
        faction["known"] = [mapping.get(realm, realm) for realm in faction.get("known", [])]
    remapped["wars"] = [
        "".join(sorted(mapping.get(realm, realm) for realm in war))
        for war in remapped["wars"]
    ]
    remapped["offers"] = [
        [mapping[offer[0]], mapping[offer[1]], offer[2]]
        for offer in remapped["offers"]
    ]
    if "trades" in remapped:
        remapped["trades"] = {
            "".join(sorted(mapping[realm] for realm in pair)): until
            for pair, until in remapped["trades"].items()
        }
    if "war_peace" in remapped:
        remapped["war_peace"] = {
            "".join(sorted(mapping.get(realm, realm) for realm in link)): round
            for link, round in remapped["war_peace"].items()
        }
    for field in ("civ_models", "civ_rules", "economy_events"):
        if field in remapped:
            remapped[field] = {
                mapping.get(realm, realm): value
                for realm, value in remapped[field].items()
            }
    snapshot = remapped.get("difficulty_snapshot")
    if isinstance(snapshot, dict) and "civ_rules" in snapshot:
        snapshot["civ_rules"] = {
            mapping.get(realm, realm): profile
            for realm, profile in snapshot["civ_rules"].items()
        }
    if "diplomacy" in remapped:
        remapped["diplomacy"] = {
            diplomacy_pair_key(*(mapping.get(realm, realm) for realm in link.split("|"))): record
            for link, record in remapped["diplomacy"].items()
        }
    for event in remapped.get("diplomacy_queue", ()):
        for field in ("recipient", "other_civ"):
            if event.get(field) in mapping:
                event[field] = mapping[event[field]]
    for wonder in remapped.get("wonders_built", {}).values():
        if wonder.get("civ") in mapping:
            wonder["civ"] = mapping[wonder["civ"]]
    if "turn_order" in remapped:
        remapped["turn_order"] = [mapping.get(side, side) for side in remapped["turn_order"]]
    for field in ("active", "player", "winner"):
        if remapped.get(field) in mapping:
            remapped[field] = mapping[remapped[field]]
    return remapped


def assert_world_invariants(world):
    grid = world.get("grid")
    cell_count = grid["width"] * grid["height"] if grid else N * N
    if len(world["tiles"]) != cell_count:
        raise AssertionError(f"Expected {cell_count} tiles, got {len(world['tiles'])}")
    if world["civs"] and world["active"] not in world["civs"]:
        raise AssertionError(f"Active civilization is missing: {world['active']}")

    winner = world["winner"]
    if winner not in (None, "Remis") and winner not in world["civs"]:
        raise AssertionError(f"Winner is missing from the world: {winner}")

    for city_id, city in world["cities"].items():
        position = city["p"]
        if city_id != str(position) or not 0 <= position < cell_count:
            raise AssertionError(f"Invalid city position or key: {city_id}")
        if city["c"] not in world["civs"] or city["hp"] <= 0:
            raise AssertionError(f"Invalid city owner or health: {city_id}")
        if grid and world["tiles"][position] in IMPASSABLE:
            raise AssertionError(f"City on impassable terrain: {city_id}")

    occupied = {}
    for unit_id, unit in world["units"].items():
        position = unit["p"]
        if ((unit["c"] not in world["civs"] and unit["c"] != "X")
                or not unit_id.startswith(unit["c"])):
            raise AssertionError(f"Invalid unit owner or id: {unit_id}")
        if not 0 <= position < cell_count or unit["hp"] <= 0:
            raise AssertionError(f"Invalid unit position or health: {unit_id}")
        if position in occupied and occupied[position] != unit["c"]:
            raise AssertionError(f"Opposing units occupy field {position}")
        if unit.get("loaded_in"):
            ship = world["units"].get(unit["loaded_in"], {})
            if (unit_id not in ship.get("cargo_ids", ()) or ship.get("p") != position
                    or ship.get("c") != unit["c"]):
                raise AssertionError(f"Invalid passenger: {unit_id}")
        elif grid and not unit_can_enter(world, unit["c"], unit["k"], position):
            raise AssertionError(f"Unit on impassable terrain: {unit_id}")
        occupied[position] = unit["c"]

    allowed_war_participants = set(world["civs"]) | {"X"}
    for war in world["wars"]:
        if (len(war) != 2 or war[0] == war[1]
                or any(realm not in allowed_war_participants for realm in war)):
            raise AssertionError(f"Invalid war pair: {war}")
    for offer in world["offers"]:
        if len(offer) != 3 or offer[0] not in world["civs"] or offer[1] not in world["civs"]:
            raise AssertionError(f"Invalid diplomatic offer: {offer}")


def randomized_stress_game(seed, max_turns=180):
    rng = random.Random(seed)
    initial = new_hex(seed)
    world = initial
    events = []
    assert_world_invariants(world)

    while not world["winner"] and len(events) < max_turns:
        actor = world["active"]
        current = world
        actions = []
        contacted = set()

        for _ in range(8):
            if rng.random() < 0.25:
                break
            candidates = [
                action for action in legal(current, actor)
                if action != END and
                (action["type"] not in DIPLOMACY_ACTION_TYPES
                 or action["other"] not in contacted)
            ]
            if not candidates:
                break
            action = rng.choice(candidates)
            current = ActionValidator.run(current, actor, [action], complete=False)
            actions.append(action)
            if action["type"] in DIPLOMACY_ACTION_TYPES:
                contacted.add(action["other"])
            assert_world_invariants(current)

        if not current["winner"]:
            actions.append(END)
        world = ActionValidator.run(
            world, actor, actions, complete=actions[-1] == END
        )
        events.append((actor, actions))
        assert_world_invariants(world)

    replay = initial
    for actor, actions in events:
        replay = ActionValidator.run(replay, actor, actions, complete=actions[-1] == END)
        assert_world_invariants(replay)
    if replay != world:
        raise AssertionError(f"Replay diverged for stress seed {seed}")

    return {
        "seed": seed,
        "turns": len(events),
        "rounds": world["round"],
        "winner": world["winner"],
        "replay_verified": True,
    }


def percentile(values, fraction):
    if not values:
        return None
    ordered = sorted(values)
    return ordered[max(0, math.ceil(fraction * len(ordered)) - 1)]


def describe(values):
    if not values:
        return None
    return {
        "n": len(values),
        "mean": round(mean(values), 3),
        "median": median(values),
        "p10": percentile(values, 0.10),
        "p90": percentile(values, 0.90),
        "p95": percentile(values, 0.95),
        "min": min(values),
        "max": max(values),
        "population_stddev": round(pstdev(values), 3),
    }


def summarize_family(records, metric_fields, realms=None):
    if realms is None:
        realms = sorted({record["realm"] for record in records})
    result = {}
    for realm in realms:
        faction_records = [record for record in records if record["realm"] == realm]
        if not faction_records:
            result[realm] = {"scenarios": 0, "metrics": {}}
            continue
        has_winner_results = any("winner" in record for record in faction_records)
        winners = [record["winner"] for record in faction_records if "winner" in record]
        realm_result = {
            "scenarios": len(faction_records),
            "metrics": {
                field: describe([
                    record[field] for record in faction_records
                    if isinstance(record.get(field), (int, float))
                ])
                for field in metric_fields
            },
            "by_start_position": {},
        }
        if has_winner_results:
            realm_result["wins"] = sum(winner == realm for winner in winners)
            realm_result["win_rate"] = round(
                sum(winner == realm for winner in winners) / len(winners), 4
            ) if winners else None
        for position in sorted({record["position"] for record in faction_records}):
            position_records = [
                record for record in faction_records if record["position"] == position
            ]
            has_position_winner_results = any(
                "winner" in record for record in position_records
            )
            position_winners = [
                record["winner"] for record in position_records if "winner" in record
            ]
            position_result = {
                "scenarios": len(position_records),
                "metrics": {
                    field: describe([
                        record[field] for record in position_records
                        if isinstance(record.get(field), (int, float))
                    ])
                    for field in metric_fields
                },
            }
            if has_position_winner_results:
                position_result["wins"] = sum(
                    winner == realm for winner in position_winners
                )
                position_result["win_rate"] = round(
                    sum(winner == realm for winner in position_winners) /
                    len(position_winners), 4
                ) if position_winners else None
            realm_result["by_start_position"][str(position)] = position_result
        result[realm] = realm_result
    return result


def run_audit(seed_start, seeds, stress_games, max_seconds, progress=True):
    if seeds < 1 or stress_games < 0 or not math.isfinite(max_seconds) or max_seconds <= 0:
        raise ValueError("seeds must be positive, stress_games non-negative, and max_seconds finite and positive")

    started = time.monotonic()
    hex_records = []
    legacy_records = []
    stress_records = []
    processed_seeds = 0
    first_hex = new_hex(seed_start)
    legacy_starts = (10, 16, 67)
    hex_realms = tuple(sorted(first_hex["civs"]))
    legacy_realms = tuple(sorted(new(seed_start, legacy_starts)["civs"]))
    hex_cases_per_seed = math.factorial(len(hex_realms)) * len(hex_realms)
    legacy_cases_per_seed = math.factorial(len(legacy_starts)) * len(legacy_realms)
    cases_per_seed = hex_cases_per_seed + legacy_cases_per_seed
    expected_balance_cases = seeds * cases_per_seed

    def expired():
        return time.monotonic() - started >= max_seconds

    for offset in range(seeds):
        if expired():
            break
        seed = seed_start + offset
        base = first_hex if offset == 0 else new_hex(seed)
        for order in permutations(hex_realms):
            if expired():
                break
            world = remap_realms_by_start_position(base, order)
            positions = {city["c"]: city["p"] for city in world["cities"].values()}
            for realm in hex_realms:
                if expired():
                    break
                result = expansion_benchmark(realm, seed=seed, world=world)
                hex_records.append({
                    "seed": seed,
                    "realm": realm,
                    "position": positions[realm],
                    "position_order": "".join(order),
                    "tech_round": result.get("tech"),
                    "building_round": result.get("building"),
                    "unit_round": result.get("unit"),
                    "signal_round": result.get("round"),
                    "winner": result.get("winner"),
                })

        for starts in permutations(legacy_starts):
            if expired():
                break
            positions = dict(zip(legacy_realms, starts))
            for realm in legacy_realms:
                if expired():
                    break
                start_income, build_rounds, population, signal_round = measure(
                    new(seed, starts), realm)
                legacy_records.append({
                    "seed": seed,
                    "realm": realm,
                    "position": positions[realm],
                    "start_food": start_income[0],
                    "start_work": start_income[1],
                    "start_gold": start_income[2],
                    "start_science": start_income[3],
                    "settler_round": build_rounds[0] if len(build_rounds) > 0 else None,
                    "schutze_round": build_rounds[1] if len(build_rounds) > 1 else None,
                    "population_round_12": population,
                    "signal_round": signal_round,
                })
        if len(hex_records) + len(legacy_records) < (offset + 1) * cases_per_seed:
            break
        processed_seeds += 1
        if progress and processed_seeds % 10 == 0:
            print(
                f"Balance-Sweep: {processed_seeds}/{seeds} Seeds, "
                f"{len(hex_records) + len(legacy_records)}/{expected_balance_cases} Szenarien",
                file=sys.stderr,
                flush=True,
            )

    for offset in range(stress_games):
        if expired():
            break
        stress_records.append(randomized_stress_game(seed_start + seeds + offset))
        if progress and (offset + 1) % 10 == 0:
            print(f"Stresstest: {offset + 1}/{stress_games} Partien", file=sys.stderr, flush=True)

    elapsed = time.monotonic() - started
    balance_cases = len(hex_records) + len(legacy_records)
    complete = balance_cases == expected_balance_cases and len(stress_records) == stress_games
    stress_winners = {
        winner: sum(game["winner"] == winner for game in stress_records)
        for winner in (*hex_realms, "Remis")
    }
    return {
        "metadata": {
            "seed_start": seed_start,
            "seeds_requested": seeds,
            "seeds_processed": processed_seeds,
            "stress_games_requested": stress_games,
            "stress_games_processed": len(stress_records),
            "expected_balance_scenarios": expected_balance_cases,
            "balance_scenarios_processed": balance_cases,
            "scenarios_processed": balance_cases + len(stress_records),
            "max_seconds": max_seconds,
            "elapsed_seconds": round(elapsed, 3),
            "complete": complete,
            "method": "fixed economy sequence plus test-only randomized legal actions; no Ollama calls",
        },
        "hex": summarize_family(
            hex_records, ("tech_round", "building_round", "unit_round", "signal_round"),
            realms=hex_realms),
        "legacy_square": summarize_family(
            legacy_records, (
                "start_food", "start_work", "start_gold", "start_science",
                "settler_round", "schutze_round", "population_round_12", "signal_round"),
            realms=legacy_realms),
        "stress": {
            "games": len(stress_records),
            "turns_total": sum(game["turns"] for game in stress_records),
            "replay_verified_games": sum(game["replay_verified"] for game in stress_records),
            "winner_counts": stress_winners,
        },
    }


def write_report(path, report, force=False):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w" if force else "x", encoding="utf-8") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Run deterministic balance and engine-stability audits without Ollama.")
    parser.add_argument("--seed-start", type=int, default=1)
    parser.add_argument("--seeds", type=int, default=300,
                        help="Seeds for hex and legacy balance sweeps.")
    parser.add_argument("--stress-games", type=int, default=50,
                        help="Random-legal-action games with invariant and replay checks.")
    parser.add_argument("--max-seconds", type=float, default=3300,
                        help="Bound total runtime; partial reports are marked incomplete.")
    parser.add_argument("--out", help="Optional JSON report path; defaults to stdout.")
    parser.add_argument("--force", action="store_true", help="Allow overwriting an existing report.")
    parser.add_argument("--quiet", action="store_true", help="Suppress progress output.")
    args = parser.parse_args(argv)

    if args.seeds < 1:
        parser.error("--seeds must be at least 1")
    if args.stress_games < 0:
        parser.error("--stress-games cannot be negative")
    if not math.isfinite(args.max_seconds) or args.max_seconds <= 0:
        parser.error("--max-seconds must be finite and greater than 0")
    if args.out and Path(args.out).exists() and not args.force:
        parser.error(f"{args.out} already exists; choose another path or pass --force")

    report = run_audit(
        args.seed_start, args.seeds, args.stress_games, args.max_seconds,
        progress=not args.quiet,
    )
    if args.out:
        write_report(args.out, report, force=args.force)
        if not args.quiet:
            print(f"Bericht gespeichert: {args.out}", file=sys.stderr)
    else:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    if not args.quiet:
        metadata = report["metadata"]
        print(
            f"Abgeschlossen={metadata['complete']} · Szenarien={metadata['scenarios_processed']} · "
            f"Dauer={metadata['elapsed_seconds']}s",
            file=sys.stderr,
        )
    return 0 if report["metadata"]["complete"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
