import copy
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from ai.state import StateSerializer
from ai.ollama.client import check
from audit import verify
from balance_audit import assert_world_invariants, remap_realms_by_start_position
from engine.game import (
    ActionValidator,
    BASE_HEAL,
    DEFAULT_RULES,
    MAX_HP,
    UPKEEP,
    borders,
    city,
    finish,
    income,
    legal,
    new,
    new_hex,
    neighbors,
    passable,
    spawn,
    spawn_barbarian,
)
from rules.catalog import END, YIELDS


class MechanicsTests(unittest.TestCase):
    def test_default_rules_preserve_pre_mechanics_turns(self):
        for seed in range(3):
            with self.subTest(seed=seed):
                legacy = new(seed)
                for key in ("rules", "barb_serial", "war_peace"):
                    del legacy[key]
                current = new(seed)

                for _ in range(180):
                    actor = legacy["active"]
                    self.assertEqual(actor, current["active"])
                    legacy = ActionValidator.run(legacy, actor, [END])
                    current = ActionValidator.run(current, actor, [END])
                    projected = {
                        key: value for key, value in current.items()
                        if key not in ("rules", "barb_serial", "war_peace")
                    }
                    self.assertEqual(projected, legacy)
                    if legacy["winner"]:
                        break
                self.assertEqual(legacy["winner"], "Remis")

    def test_default_rules_are_independent_and_cover_both_map_types(self):
        square = new(1)
        hex_world = new_hex(1)

        self.assertEqual(square["rules"], DEFAULT_RULES)
        self.assertEqual(hex_world["rules"], DEFAULT_RULES)
        square["rules"]["barb_rate"] = 1.0
        self.assertEqual(new(1)["rules"], DEFAULT_RULES)
        json.dumps(hex_world)

    def test_terrain_renames_keep_legacy_saves_replayable(self):
        self.assertNotIn("Ruinen", YIELDS)
        self.assertEqual(YIELDS["Salzpfanne"], [1, 1, 2, 0])
        self.assertNotIn("Glas", YIELDS)
        self.assertNotIn("Salz", YIELDS)
        for world in (new(19), new_hex(19)):
            self.assertNotIn("Glas", world["tiles"])
            self.assertNotIn("Salz", world["tiles"])
            self.assertNotIn("Ruinen", world["tiles"])
            self.assertIn("Salzpfanne", world["tiles"])

        legacy = new_hex(19)
        legacy.pop("delta")
        legacy.pop("ruins")
        legacy["tiles"][37] = "Ruinen"
        modern = copy.deepcopy(legacy)
        for position, terrain in enumerate(legacy["tiles"]):
            if terrain == "Ruinen":
                legacy["tiles"][position] = "Glas"
            elif terrain == "Salzpfanne":
                legacy["tiles"][position] = "Salz"

        town_key = next(key for key, town in legacy["cities"].items() if town["c"] == "A")
        self.assertEqual(income(legacy, legacy["cities"][town_key]),
                         income(modern, modern["cities"][town_key]))
        snapshot = StateSerializer.snapshot(legacy, "A")
        shown_terrains = [tile[1] for tile in snapshot["tiles"] + snapshot["exploredTiles"]]
        self.assertNotIn("Ruinen", shown_terrains)
        self.assertIn(37, snapshot["ruins"])
        self.assertEqual(snapshot["tileYields"][37], [1, 1, 0, 2])
        self.assertIn("Salzpfanne", shown_terrains)
        self.assertNotIn("Glas", shown_terrains)
        self.assertNotIn("Salz", shown_terrains)
        arena_view = app.view("legacy-terrains", 0, "arena", legacy, {})
        self.assertNotIn("Glas", [tile[1] for tile in arena_view["v"]["tiles"]])
        self.assertNotIn("Salz", [tile[1] for tile in arena_view["v"]["tiles"]])

        actions = [END]
        result = ActionValidator.run(legacy, "A", actions)
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/legacy-terrains.db"
        ):
            app.save("legacy-terrains", 0, "arena", legacy, {})
            app.save("legacy-terrains", 1, "arena", result,
                     dict(actor="A", actions=actions))
            self.assertEqual(verify("legacy-terrains"), 1)

    def test_upkeep_is_charged_once_per_turn_and_can_create_debt(self):
        baseline = new(1)
        taxed = new(1)
        for world in (baseline, taxed):
            city(world, "A", 30)
        baseline["rules"]["upkeep_enabled"] = False
        taxed["rules"]["upkeep_mult"] = 1.0
        taxed["rules"]["upkeep_enabled"] = True

        finish(baseline, "A")
        finish(taxed, "A")

        self.assertEqual(
            taxed["civs"]["A"]["gold"],
            baseline["civs"]["A"]["gold"] - 1,  # Nur die Wache kostet Unterhalt
        )
        self.assertEqual(UPKEEP.get("unknown", 0), 0)

        indebted = new(1)
        indebted["civs"]["A"]["gold"] = 0
        indebted["rules"]["upkeep_mult"] = 100.0
        indebted["rules"]["upkeep_enabled"] = True
        finish(indebted, "A")
        self.assertLess(indebted["civs"]["A"]["gold"], 0)

    def test_happiness_changes_work_gold_and_science_but_not_food(self):
        for offset, multiplier in ((-4, 0.5), (-1, 0.75), (0, 1.0), (5, 1.25)):
            with self.subTest(offset=offset):
                world = new(1)
                town = world["cities"]["10"]
                baseline = income(world, town)
                world["rules"]["happiness_offset"] = offset

                adjusted = income(world, town)

                self.assertEqual(adjusted[0], baseline[0])
                self.assertEqual(
                    adjusted[1:],
                    [int(value * multiplier) for value in baseline[1:]],
                )

    def test_bonus_healing_is_additive_and_capped(self):
        baseline = new(1)
        baseline["units"]["A1"].update(hp=4, used=True)
        finish(baseline, "A")
        self.assertEqual(baseline["units"]["A1"]["hp"], 4)

        world = new(1)
        world["units"]["A1"].update(hp=4, used=True)
        world["rules"]["heal_mult"] = 1.0
        world["rules"]["bonus_heal_enabled"] = True
        finish(world, "A")
        self.assertEqual(world["units"]["A1"]["hp"], 4 + int(round(BASE_HEAL)))

        capped = new(1)
        capped["units"]["A1"].update(hp=MAX_HP - 1, used=True)
        capped["rules"]["heal_mult"] = 1.5
        capped["rules"]["bonus_heal_enabled"] = True
        finish(capped, "A")
        self.assertEqual(capped["units"]["A1"]["hp"], MAX_HP)

    def test_barbarians_spawn_deterministically_and_replay(self):
        def play():
            state = new_hex(7)
            state["rules"]["barb_rate"] = 1.0
            initial = copy.deepcopy(state)
            events = []
            for _ in range(12):
                actor = state["active"]
                actions = [END]
                state = ActionValidator.run(state, actor, actions)
                events.append((actor, actions))
            return initial, state, events

        initial, state, events = play()
        self.assertEqual((initial, state, events), play())
        barbarians = [unit for unit in state["units"].values() if unit["c"] == "X"]
        self.assertEqual(len(barbarians), 3)
        self.assertEqual(set(state["civs"]), set("ABCD"))
        self.assertEqual(set(state["wars"]), {"AX", "BX", "CX", "DX"})
        self.assertTrue(all(passable(state, unit["p"]) for unit in barbarians))
        self.assertTrue(all(unit["p"] not in borders(state) for unit in barbarians))
        assert_world_invariants(state)
        state["war_peace"]["AB"] = 2
        remapped = remap_realms_by_start_position(state, ("B", "C", "D", "A"))
        self.assertEqual(remapped["war_peace"], {"BC": 2})
        self.assertTrue(any(unit["c"] == "X" for unit in remapped["units"].values()))
        assert_world_invariants(remapped)
        json.dumps(state)

        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/barbarians.db"
        ):
            app.save("barbarians", 0, "arena", initial, {})
            previous = initial
            for index, (actor, actions) in enumerate(events, start=1):
                frame = ActionValidator.run(previous, actor, actions)
                app.save("barbarians", index, "arena", frame,
                         dict(actor=actor, actions=actions))
                previous = frame
            self.assertEqual(verify("barbarians"), 12)

    def test_barbarian_can_be_attacked_for_loot(self):
        world = new(3)
        occupied = {unit["p"] for unit in world["units"].values()}
        occupied.update(city["p"] for city in world["cities"].values())
        target = next(
            position for position in neighbors(world, world["units"]["A1"]["p"])
            if position not in occupied and passable(world, position)
        )
        spawn_barbarian(world, target)
        world["units"]["X1"]["hp"] = 4
        world["wars"].append("AX")

        attack = next(
            action for action in legal(world, "A")
            if action.get("type") == "ATTACK" and action.get("target") == "units:X1"
        )
        result = ActionValidator.run(world, "A", [attack], complete=False)

        self.assertNotIn("X1", result["units"])
        self.assertEqual(result["civs"]["A"]["gold"], world["civs"]["A"]["gold"] + 3)
        self.assertIn("X1", world["units"])
        assert_world_invariants(result)

    def test_barbarians_do_not_pay_upkeep(self):
        ordinary = new(3)
        with_barbarian = copy.deepcopy(ordinary)
        for world in (ordinary, with_barbarian):
            world["rules"]["upkeep_mult"] = 1.0
            world["rules"]["upkeep_enabled"] = True
        occupied = {unit["p"] for unit in with_barbarian["units"].values()}
        occupied.update(city["p"] for city in with_barbarian["cities"].values())
        land = borders(with_barbarian)
        position = next(
            p for p in range(len(with_barbarian["tiles"]))
            if p not in occupied and p not in land and passable(with_barbarian, p)
        )
        spawn_barbarian(with_barbarian, position)

        finish(ordinary, "A")
        finish(with_barbarian, "A")

        self.assertEqual(
            ordinary["civs"]["A"]["gold"],
            with_barbarian["civs"]["A"]["gold"],
        )

    def test_settler_cannot_found_on_a_field_occupied_by_another_unit(self):
        world = new(1)
        spawn(world, "A", 29, "Siedler")
        world["units"]["A1"]["p"] = 29

        self.assertNotIn(
            dict(type="FOUND_CITY", unit="A4"),
            legal(world, "A"),
        )

    def test_peace_cooldown_and_trade_rejection(self):
        world = new(1)
        world["civs"]["A"]["known"].append("B")
        world["civs"]["B"]["known"].append("A")
        world["rules"]["war_cooldown"] = 3
        world["wars"].append("AB")
        world["offers"].append(["B", "A", "PEACE"])

        peace = dict(type="DIPLOMACY", other="B", mode="PEACE")
        peaceful = ActionValidator.run(world, "A", [peace], complete=False)
        self.assertNotIn("AB", peaceful["wars"])
        self.assertEqual(peaceful["war_peace"]["AB"], peaceful["round"])

        diplomacy = [action for action in legal(peaceful, "A")
                     if action.get("type") == "DIPLOMACY" and action.get("other") == "B"]
        self.assertNotIn(dict(type="DIPLOMACY", other="B", mode="WAR"), diplomacy)
        self.assertIn(dict(type="DIPLOMACY", other="B", mode="TRADE"), diplomacy)
        peaceful["round"] += 3
        self.assertIn(dict(type="DIPLOMACY", other="B", mode="WAR"), legal(peaceful, "A"))

        offered = new(1)
        offered["active"] = "B"
        offered["civs"]["B"]["known"].append("A")
        offered["offers"].append(["A", "B", "TRADE"])
        reject = dict(type="DIPLOMACY", other="A", mode="REJECT")
        self.assertIn(reject, legal(offered, "B"))
        check(dict(reason="Angebot ablehnen", actions=[reject]))

        rejected = ActionValidator.run(offered, "B", [reject], complete=False)
        self.assertNotIn(["A", "B", "TRADE"], rejected["offers"])

        peace_offer = new(1)
        peace_offer["active"] = "B"
        peace_offer["civs"]["B"]["known"].append("A")
        peace_offer["offers"].append(["A", "B", "PEACE"])
        self.assertNotIn(reject, legal(peace_offer, "B"))


if __name__ == "__main__":
    unittest.main()
