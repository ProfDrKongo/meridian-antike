"""Network-specific disease pressure and deterministic prevention."""
from copy import deepcopy
import unittest

from engine import disease, game, strategy
from rules import disease as rules


class HealthNetwork(unittest.TestCase):
    def setUp(self):
        self.w = game.new_hex(19, disease=True, culture=True)
        self.w["network_version"] = 1
        self.town = self.w["cities"]["37"]
        self.w["tiles"] = ["Aue"] * len(self.w["tiles"])
        self.w["delta"] = []
        self.s = self.town["disease"]
        self.s["grace"] = 0

    def test_rainy_floodplain_reaches_warning_once_per_city(self):
        self.w["round"] = rules.RAIN_START
        before = deepcopy(self.w)
        self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 15)
        self.assertEqual(before, self.w)
        self.s["risk"]["malaria"] = 30
        self.assertIn("Entwässerung", strategy._local_projects(self.w, self.town))
        self.s["risk"]["malaria"] = 0
        for turn in range(5, 9):
            self.w["round"] = turn
            disease.tick(self.w, self.town)
        self.assertEqual((self.s["phase"], self.s["risk"]["malaria"]), ("warning", 60))
        self.town["buildings"].append("Entwässerung")
        disease.tick(self.w, self.town)
        self.assertEqual(self.s["risk"]["malaria"], 50)
        self.town["buildings"].clear()
        self.w["round"] = 9
        self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 0)

    def test_trade_pest_requires_an_intact_endpoint(self):
        game.city(self.w, "A", 42)
        self.w["roads"] = {str(p): dict(civ="A", pillaged=False) for p in (38, 39, 40, 41)}
        self.s["risk"]["pest"] = 35
        self.assertEqual(disease.triggers(self.w, self.town)["pest"], 5)
        self.assertIn("Speicherhof", strategy._local_projects(self.w, self.town))
        self.assertEqual(disease.triggers(self.w, self.w["cities"]["42"])["pest"], 5)
        self.town["buildings"].append("Speicherhof")
        self.assertEqual(disease.triggers(self.w, self.town)["pest"], 0)
        self.town["buildings"].clear()
        self.w["roads"]["40"]["pillaged"] = True
        self.assertEqual(disease.triggers(self.w, self.town)["pest"], 0)

    def test_cholera_progress_and_recovery(self):
        self.town["pop"] = 4
        phases = []
        for _ in range(16):
            disease.tick(self.w, self.town)
            if not phases or phases[-1] != self.s["phase"]:
                phases.append(self.s["phase"])
        self.assertEqual(phases, ["calm", "signs", "warning", "crisis", "recovery", "calm"])
        self.assertEqual(self.s["crises"], 1)
        self.town["buildings"].append("Brunnen")
        self.assertEqual(disease.triggers(self.w, self.town)["cholera"], 0)

    def test_no_new_pressure_in_legacy_saves(self):
        del self.w["network_version"]
        self.w["round"] = rules.RAIN_START
        self.assertEqual(disease.triggers(self.w, self.town), dict(pest=0, malaria=0, cholera=0))
