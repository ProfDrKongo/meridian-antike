"""Reproducible, validator-backed tactical situations."""
from copy import deepcopy
import unittest

from engine.ai_tactics import tactical_action, threatened
from engine.game import ActionValidator, legal, new, spawn
from rules.catalog import END


class TacticalOrders(unittest.TestCase):
    def setUp(self):
        self.w = new(19)
        self.w["tiles"] = ["Aue"] * len(self.w["tiles"])
        self.w["wars"] = ["AB"]

    def choose(self, mode="ATTACK"):
        before = deepcopy(self.w)
        options = legal(self.w, "A")
        action = tactical_action(self.w, "A", mode, "B", options)
        self.assertEqual(action, tactical_action(self.w, "A", mode, "B", options[::-1]))
        self.assertEqual(before, self.w)
        if action:
            self.assertIn(action, options)
            ActionValidator.run(self.w, "A", [action, END])
        return action

    def test_return_to_threatened_city_and_fortify(self):
        self.w["units"]["A1"]["p"] = 19
        self.w["units"]["B1"]["p"] = 12
        self.assertEqual(self.choose("DEFEND"), dict(type="MOVE", unit="A1", to=10))
        self.w["units"]["A1"]["p"] = 10
        self.assertEqual(self.choose("DEFEND"), dict(type="FORTIFY", unit="A1"))
        self.w["units"]["B1"]["p"] = 11
        self.assertEqual(self.choose("DEFEND")["type"], "ATTACK")

    def test_wounded_unit_retires_then_rests_for_healing(self):
        self.w["units"]["A1"].update(p=11, hp=3)
        self.w["units"]["B1"]["p"] = 12
        self.assertEqual(self.choose(), dict(type="MOVE", unit="A1", to=10))
        self.w["units"]["A1"]["p"] = 10
        self.assertIsNone(self.choose())
        after = ActionValidator.run(self.w, "A", [END])
        self.assertGreater(after["units"]["A1"]["hp"], 3)

    def test_hold_lone_attacker_then_focus_fire(self):
        self.w["units"]["A1"]["p"] = 13
        self.w["units"]["B1"]["p"] = 14
        self.assertIsNone(self.choose())
        spawn(self.w, "A", 13, "Wache")
        spawn(self.w, "B", 22, "Wache")
        first = self.choose()
        self.assertEqual(first["target"], "units:B1")
        self.w = ActionValidator.run(self.w, "A", [first], complete=False)
        second = self.choose()
        self.assertNotEqual(first["unit"], second["unit"])
        self.assertEqual(second["target"], first["target"])
        after = ActionValidator.run(self.w, "A", [second, END])
        self.assertNotIn("B1", after["units"])

    def test_hidden_and_peaceful_units_do_not_trigger_danger(self):
        self.assertFalse(threatened(self.w, "A", 15))
        self.w["units"]["B1"]["p"] = 12
        self.assertTrue(threatened(self.w, "A", 11))
        self.w["wars"].clear()
        self.assertFalse(threatened(self.w, "A", 11))
        self.assertIsNone(self.choose())
