"""One scripted opening per permutation. No live AI or writes to game saves."""
import unittest
from collections import Counter, defaultdict
from itertools import permutations

from balance_audit import assert_world_invariants, remap_realms_by_start_position
from engine.game import ActionValidator, new_hex
from rules.catalog import END


class CulturalRotation(unittest.TestCase):
    def test_equal_early_cultural_access_across_all_start_positions(self):
        base = new_hex(19, culture=True, human_player=None)
        counts = defaultdict(Counter)
        for order in permutations(base["civs"]):
            w = remap_realms_by_start_position(base, order)
            keys = {t["c"]: k for k, t in w["cities"].items()}
            for i in range(32):
                actor = w["active"]
                orders = []
                if i < 4:
                    orders = [dict(type="PRODUCE", city=keys[actor], item="Heiligtum"),
                              dict(type="QUEUE", city=keys[actor], item="Brunnen")]
                w = ActionValidator.run(w, actor, orders + [END])
            assert_world_invariants(w)
            for actor, key in keys.items():
                town = w["cities"][key]
                self.assertEqual(town["buildings"], ["Heiligtum", "Brunnen"])
                self.assertGreaterEqual(town["culture"], 20)
                self.assertEqual(len(town["domain"]), 1)
                counts[actor][key] += 1
        self.assertEqual(len(counts), 4)
        for seats in counts.values():
            self.assertEqual(sorted(seats.values()), [6, 6, 6, 6])
