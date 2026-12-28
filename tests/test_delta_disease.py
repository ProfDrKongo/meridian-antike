import unittest

from engine import disease
from engine.game import new_hex
from rules import disease as rules


class DeltaDisease(unittest.TestCase):
    def setUp(self):
        self.w = new_hex(19, disease=True)
        self.town = next(iter(self.w["cities"].values()))
        self.town["disease"]["grace"] = 0
        self.cells = disease.local_tiles(self.w, self.town)
        for p in self.cells:
            self.w["tiles"][p] = "Fluss"
        self.w["delta"] = self.cells[:2]

    def test_once_per_city_even_in_rain_and_mitigated_by_either_building(self):
        self.w["round"] = rules.RAIN_START
        disease.tick(self.w, self.town)
        self.assertEqual(self.town["disease"]["risk"]["malaria"], 5)
        for buildings in ([rules.DRAIN], [rules.WELL, rules.SEWER]):
            self.town["buildings"] = buildings
            self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 0)
            self.assertEqual(disease.drain_food(self.w, self.town), 0)

    def test_swamp_replaces_delta_risk(self):
        self.w["tiles"][self.cells[2]] = rules.SUMP
        self.w["round"] = rules.RAIN_START
        self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 20)
        self.town["buildings"] = [rules.DRAIN]
        self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 10)

    def test_legacy_river_and_remote_delta_do_not_trigger(self):
        del self.w["delta"]
        self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 0)
        far = next(p for p in range(len(self.w["tiles"])) if p not in self.cells)
        self.w["tiles"][far] = "Fluss"
        self.w["delta"] = [far]
        self.assertEqual(disease.triggers(self.w, self.town)["malaria"], 0)
