"""Settlers must use legal moves, avoid visible threats and ignore hidden wealth."""
from copy import deepcopy
import unittest

from engine.ai_sites import settler_action
from engine.game import ActionValidator, distance_on, legal, new_hex, sight, spawn


class SettlerSites(unittest.TestCase):
    def setUp(self):
        w = new_hex(19, culture=True)
        self.w = w
        w["tiles"] = ["Wüste"] * len(w["tiles"])
        w["ruins"] = []
        w["delta"] = []
        w["resources"] = {}
        # The capital is at 37. The settler on the frontier has two
        # equidistant candidate sites, 55 to the south and 21 to the north.
        w["units"] = {}
        spawn(w, "A", 38, "Siedler")
        self.uid = next(iter(w["units"]))
        self.sites = (55, 21)
        self.moves = [a for a in legal(w, "A") if a["type"] == "MOVE" and a["to"] in self.sites]
        self.assertEqual(len(self.moves), 2)

    def test_prefers_fertile_river_and_strategic_resource(self):
        w = self.w
        for terrain, deposit in (("Aue", None), ("Fluss", None), ("Hügel", "Eisen")):
            with self.subTest(terrain=terrain):
                w["tiles"][55] = terrain
                if deposit:
                    w["resources"]["55"] = deposit
                move = settler_action(w, "A", self.moves)
                self.assertEqual(move, dict(type="MOVE", unit=self.uid, to=55))
                ActionValidator.run(w, "A", [move], False)

    def test_rejects_exposed_deposit_and_avoids_enemy_fire(self):
        w = self.w
        w["resources"]["55"] = "Eisen"
        spawn(w, "B", 73, "Wache")
        w["wars"] = ["AB"]
        move = settler_action(w, "A", self.moves)
        self.assertEqual(move, dict(type="MOVE", unit=self.uid, to=21))
        self.assertIsNone(settler_action(w, "A", [a for a in self.moves if a["to"] == 55]))

    def test_escort_allows_buffer_cell_but_not_direct_enemy_range(self):
        w = self.w
        spawn(w, "B", 40, "Wache")
        w["wars"] = ["AB"]
        self.assertIsNone(settler_action(w, "A", self.moves))
        spawn(w, "A", 38, "Wache")
        self.assertIn(settler_action(w, "A", self.moves), self.moves)
        exposed = dict(type="MOVE", unit=self.uid, to=39)
        self.assertIsNone(settler_action(w, "A", [exposed]))

    def test_founding_is_legal_and_does_not_consume_adjacent_city_yields(self):
        w = self.w
        w["units"][self.uid]["p"] = 39
        w["tiles"][40] = "Fluss"
        w["resources"]["40"] = "Eisen"
        move = settler_action(w, "A", legal(w, "A"))
        self.assertEqual(move, dict(type="MOVE", unit=self.uid, to=40))
        w["units"][self.uid]["p"] = 40
        self.assertEqual(distance_on(w, 37, 40), 3)
        found = settler_action(w, "A", legal(w, "A"))
        self.assertEqual(found, dict(type="FOUND_CITY", unit=self.uid))
        after = ActionValidator.run(w, "A", [found], False)
        self.assertEqual(after["cities"]["40"]["c"], "A")

    def test_order_and_hidden_resources_do_not_affect_decision(self):
        w = self.w
        baseline = deepcopy(w)
        action = settler_action(w, "A", legal(w, "A"))
        self.assertEqual(baseline, w)
        hidden = set(range(len(w["tiles"]))) - sight(w, "A")
        for p in hidden:
            w["tiles"][p] = "Fluss"
            w["resources"][str(p)] = "Kupfer"
        self.assertEqual(settler_action(w, "A", list(reversed(legal(w, "A")))), action)
