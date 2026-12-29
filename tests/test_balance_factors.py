import unittest

import balance_seuchen
from engine import game, strategy


class BalanceTests(unittest.TestCase):
    def test_lead_requires_sight_and_war_changes_defense(self):
        w = game.new_hex(19)
        w["civs"]["A"]["tech"] = ["Archiv", "Maurer", "Gilde"]
        game.city(w, "B", 36)
        self.assertIsNone(strategy._visible_leader(w, "A"))
        game.city(w, "B", 38)
        self.assertEqual(strategy._visible_leader(w, "A"), "B")

        def choice():
            options = [a for a in game.legal(w, "A") if a["type"] == "PRODUCE"]
            order = strategy._production(w, "A", "DEFEND", options)
            if order is None:
                self.fail("Kein Bauauftrag")
            return order["item"]

        self.assertEqual(choice(), "Wache")
        w["wars"] = ["AB"]
        self.assertEqual(choice(), "Stadtmauer")
        w["civs"]["A"]["gold"] = -1
        self.assertEqual(choice(), "Markt")

    def test_forest_and_fortification_reduce_damage_independently(self):
        for terrain, fortified, expected in (("Aue", False, 4), ("Aue", True, 3),
                                              ("Forst", False, 3), ("Forst", True, 2)):
            with self.subTest(terrain=terrain, fortified=fortified):
                w = game.new_hex(19)
                w["units"]["B1"].update(p=36, fortified=fortified)
                w["tiles"][36] = terrain
                w["wars"] = ["AB"]
                action = dict(type="ATTACK", unit="A1", target="units:B1")
                result = game.ActionValidator.run(w, "A", [action], False)
                self.assertEqual(w["units"]["B1"]["hp"] - result["units"]["B1"]["hp"], expected)

    def test_loss_totals_accumulate_across_seeds(self):
        single = balance_seuchen.search([19], "base", "passiv")
        double = balance_seuchen.search([19, 19], "base", "passiv")
        self.assertTrue(sum(single["loss"].values()))
        for key in ("deduction", "loss"):
            self.assertEqual(double[key], {k: 2 * v for k, v in single[key].items()})
