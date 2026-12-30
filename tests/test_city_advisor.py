from copy import deepcopy
from math import ceil
import unittest
from unittest.mock import patch

import app
from engine import game
from engine.city_advisor import recommendations


class CityAdvisor(unittest.TestCase):
    def setUp(self):
        self.w = game.new_hex(19, culture=True, network=True, disease=True)
        self.w["player"] = "A"
        self.town = self.w["cities"]["37"]

    def cards(self, only=None):
        options = game.legal_admin(self.w, "A")
        if only:
            options = [a for a in options if a.get("item") in only]
        result = recommendations(self.w, "A", options)
        self.assertEqual(result, recommendations(self.w, "A", reversed(options)))
        return result.get("37", [])

    def test_defense_growth_and_project_specific_timing(self):
        self.w["units"]["A1"]["p"] = 36
        before = deepcopy(self.w)
        cards = self.cards()
        self.assertEqual({a["kind"] for a in cards}, {"unit", "building"})
        self.assertEqual({a["id"] for a in cards}, {"Wache", "Kornspeicher"})
        for card in cards:
            item = card["id"]
            self.assertEqual(item, card["label"])
            rate = game.income(self.w, dict(self.town, build=item))[1]
            self.assertEqual(card["eta_rounds"], ceil(game.build_cost(self.w, "A", item) / rate))
            self.assertLessEqual(len(card["reason"]), 70)
        self.assertEqual(before, self.w)

    def test_slow_growth_prioritizes_food_over_culture(self):
        self.w = game.new_hex(19, culture=True, culture_victory=True, disease=False)
        self.town = self.w["cities"]["37"]
        self.town["buildings"].append("Kornspeicher")
        self.assertIn("Heiligtum", [a["id"] for a in self.cards()])
        self.town["pop"] = 15
        self.assertIn("Lagerhaus", [a["id"] for a in self.cards()])

    def test_defended_city_can_expand_until_threatened(self):
        self.assertIn("Siedler", [a["id"] for a in self.cards()])
        game.spawn(self.w, "B", 38, "Wache")
        self.assertIn("Wache", [a["id"] for a in self.cards()])

    def test_health_overrides_growth_and_respects_prerequisites(self):
        for risk, item in (("pest", "Speicherhof"), ("malaria", "Entwässerung"), ("cholera", "Brunnen")):
            with self.subTest(risk=risk):
                self.town["disease"]["risk"][risk] = 65
                self.assertEqual(self.cards()[0]["id"], item)
                self.town["disease"]["risk"][risk] = 0
        self.town["buildings"].append("Brunnen")
        self.town["disease"]["risk"]["cholera"] = 80
        self.assertEqual(self.cards()[0]["id"], "Abwasserkanal")

    def test_single_category_never_invents_or_duplicates_an_order(self):
        for choices in ({"Wache", "Bauarbeiter", "Bote"}, {"Kornspeicher", "Kaserne"}, {"Wache"}):
            ids = [card["id"] for card in self.cards(choices)]
            self.assertEqual(len(set(ids)), min(2, len(choices)))
            self.assertTrue(set(ids) <= choices)

    def test_last_completion_exposes_only_own_open_city_in_foreign_turn(self):
        self.town.update(build="Kaserne", work=100, queue=[], queueWork=[])
        self.assertEqual(self.cards(), [])
        game.finish(self.w, "A")
        with patch.object(app, "last_reason", return_value=None):
            view = app.view("advisor", 1, "human", self.w, {})["v"]
        self.assertEqual(set(view["buildRecommendations"]), {"37"})
        cards = view["buildRecommendations"]["37"]
        self.assertEqual(len(cards), 2)
        for card in cards:
            self.assertIn(dict(type="PRODUCE", city="37", item=card["id"]), view["adminOptions"])
        self.town["queue"] = ["Wache"]
        self.assertEqual(self.cards(), [])

    def test_classic_square_map(self):
        w = game.new(19)
        cards = recommendations(w, "A", game.legal_admin(w, "A"))
        self.assertEqual(len(next(iter(cards.values()))), 2)
