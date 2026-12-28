import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from ai.state import StateSerializer
from audit import verify
from engine.game import ActionValidator, city, finish, legal, neighbors, new, new_hex, passable
from rules.catalog import END


class GarrisonTests(unittest.TestCase):
    def test_unit_can_move_onto_an_unoccupied_own_city(self):
        world = new_hex(19)
        unit = world["units"]["A1"]
        occupied = {other["p"] for unit_id, other in world["units"].items() if unit_id != "A1"}
        destination = next(
            cell for cell in neighbors(world, unit["p"])
            if passable(world, cell)
            and cell not in occupied
            and str(cell) not in world["cities"]
        )
        city(world, "A", destination)
        move = {"type": "MOVE", "unit": "A1", "to": destination}

        self.assertIn(move, legal(world, "A"))
        moved = ActionValidator.run(world, "A", [move], complete=False)
        self.assertEqual(moved["units"]["A1"]["p"], destination)

    def test_fortify_requires_own_city_and_uses_the_unit_action(self):
        world = new_hex(19)
        fortify = {"type": "FORTIFY", "unit": "A1"}
        self.assertIn(fortify, legal(world, "A"))
        # Befestigen ist sowohl in eigenen Städten als auch im freien Feld legal.
        self.assertIn({"type": "FORTIFY", "unit": "A2"}, legal(world, "A"))

        fortified = ActionValidator.run(world, "A", [fortify], complete=False)
        self.assertTrue(fortified["units"]["A1"]["fortified"])
        self.assertTrue(fortified["units"]["A1"]["used"])
        self.assertIn({"type": "UNFORTIFY", "unit": "A1"}, legal(fortified, "A"))

        released = ActionValidator.run(
            fortified, "A", [{"type": "UNFORTIFY", "unit": "A1"}], complete=False
        )
        self.assertFalse(released["units"]["A1"]["fortified"])
        self.assertTrue(released["units"]["A1"]["used"])

    def test_moving_after_fortifying_clears_the_flag(self):
        world = new_hex(19)
        fortified = ActionValidator.run(
            world, "A", [{"type": "FORTIFY", "unit": "A1"}], complete=False
        )
        finish(fortified, "A")
        fortified["active"] = "A"
        unit = fortified["units"]["A1"]
        occupied = {other["p"] for unit_id, other in fortified["units"].items() if unit_id != "A1"}
        destination = next(
            cell for cell in neighbors(fortified, unit["p"])
            if passable(fortified, cell) and cell not in occupied
        )
        move = {"type": "MOVE", "unit": "A1", "to": destination}

        moved = ActionValidator.run(fortified, "A", [move], complete=False)
        self.assertFalse(moved["units"]["A1"]["fortified"])

    def test_fortified_garrison_reduces_damage_to_unit_and_city(self):
        world = new(1)
        world["wars"] = ["AB"]
        world["units"]["B1"]["p"] = 9
        city(world, "B", 9)
        world["active"] = "B"
        fortified = ActionValidator.run(
            world, "B", [{"type": "FORTIFY", "unit": "B1"}], complete=False
        )
        fortified["active"] = "A"

        unit_attack = {"type": "ATTACK", "unit": "A1", "target": "units:B1"}
        city_attack = {"type": "ATTACK", "unit": "A1", "target": "cities:9"}
        self.assertIn(city_attack, legal(fortified, "A"))
        after_unit_attack = ActionValidator.run(fortified, "A", [unit_attack], complete=False)
        after_city_attack = ActionValidator.run(fortified, "A", [city_attack], complete=False)

        self.assertEqual(after_unit_attack["units"]["B1"]["hp"], 6)
        self.assertEqual(after_city_attack["cities"]["9"]["hp"], fortified["cities"]["9"]["hp"] - 2)

    def test_fortification_survives_json_and_replay(self):
        world = new_hex(19)
        fortify = {"type": "FORTIFY", "unit": "A1"}
        preview = ActionValidator.run(world, "A", [fortify], complete=False)
        restored = json.loads(json.dumps(preview))
        self.assertEqual(restored, preview)
        self.assertTrue(StateSerializer.snapshot(restored, "A")["units"]["A1"]["fortified"])
        self.assertEqual(
            ActionValidator.run(restored, "A", [END]),
            ActionValidator.run(preview, "A", [END]),
        )

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "game.db"):
            app.save("garrison", 0, "arena", world, {})
            result = ActionValidator.run(world, "A", [fortify, END])
            app.save(
                "garrison", 1, "arena", result,
                {"actor": "A", "actions": [fortify, END]},
            )
            self.assertEqual(verify("garrison"), 1)

    def test_legacy_frames_replay_with_unfortified_defaults(self):
        world = new_hex(19)
        for unit in world["units"].values():
            unit.pop("fortified")
        move = next(action for action in legal(world, "A")
                    if action.get("unit") == "A1" and action["type"] == "MOVE")
        result = ActionValidator.run(world, "A", [move, END])

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "legacy.db"):
            app.save("legacy", 0, "arena", world, {})
            app.save(
                "legacy", 1, "arena", result,
                {"actor": "A", "actions": [move, END]},
            )
            self.assertEqual(app.load("legacy", 0)[2]["units"]["A1"]["fortified"], False)
            self.assertEqual(verify("legacy"), 1)


if __name__ == "__main__":
    unittest.main()
