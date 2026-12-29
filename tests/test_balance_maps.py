import json
import unittest

from balance_maps import run_trial
from engine.game import borders, legal, neighbors, new_hex, passable, spawn
from engine.strategy import _settlement_distances, expand


class MapBalance(unittest.TestCase):
    def test_expansion_uses_only_visible_empty_sites(self):
        w = new_hex(19)
        land = borders(w)
        p = next(p for p in neighbors(w, 37) if any(
            q not in land and passable(w, q) for q in neighbors(w, p)))
        site = next(q for q in neighbors(w, p) if q not in land and passable(w, q))
        self.assertEqual(_settlement_distances(w, "A", {37, p}, land), {})
        visible = {37, p, site}
        self.assertEqual(_settlement_distances(w, "A", visible, land)[37], 2)
        spawn(w, "A", site, "Wache")
        self.assertEqual(_settlement_distances(w, "A", visible, land), {})

    def test_expand_prefers_reachable_land_over_coastal_dead_end(self):
        w = new_hex(19)
        spawn(w, "A", 37, "Siedler")
        land = borders(w)
        for p in range(len(w["tiles"])):
            if p not in land:
                w["tiles"][p] = "Meer"
        site = 39
        w["tiles"][site] = "Aue"
        steps = [a for a in legal(w, "A") if a.get("unit") == "A4" and a["type"] == "MOVE"]
        self.assertGreater(len(steps), 1)
        plan = dict(mode="EXPAND", target=None, expires_turn=6)
        action = next(a for a in expand(w, "A", plan) if a["type"] == "MOVE")
        self.assertIn(action, steps)
        self.assertIn(site, neighbors(w, action["to"]))

    def test_medium_19_reaches_third_city_without_settler_loop(self):
        result = run_trial("medium", 19, False)
        self.assertEqual(result["rounds"], 60)
        self.assertEqual(result["winner"], "Remis")
        self.assertEqual(result, json.loads(json.dumps(result)))
        realms = result["realms"]
        if not isinstance(realms, dict):
            self.fail("Expected per-realm results")
        for row in realms.values():
            self.assertEqual(row["at_40"]["cities"], 3)
            self.assertEqual(row["revisits"], 0)
            self.assertEqual(len(row["founded"]), 2)
            self.assertLessEqual(row["crisis_turns"], row["city_turns"])
            self.assertLessEqual(row["at_40"]["science"], row["science"])
