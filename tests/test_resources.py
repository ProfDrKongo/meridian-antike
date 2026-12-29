import tempfile
import unittest
from copy import deepcopy
from itertools import permutations
from pathlib import Path
from unittest.mock import patch

import app
from ai.state import StateSerializer
from audit import verify
from balance_audit import remap_realms_by_start_position
from engine import resources as res
from engine.game import (ActionValidator, buildable, income, legal, neighbors, new,
                         new_hex, road_at, tile_yields)
from rules.catalog import END


def worker():
    w = new_hex(19)
    w["units"]["A3"]["p"] = 54
    return w


def build(kind):
    return dict(type="BUILD", unit="A3", improvement=kind)


class Resources(unittest.TestCase):
    def test_seed_distribution_and_access(self):
        for seed in range(32):
            w = new_hex(seed)
            with self.subTest(seed=seed):
                self.assertEqual(w["resources"], new_hex(seed)["resources"])
                self.assertEqual(set(w["resources"].values()), set(res.CATALOG))
                for key, name in w["resources"].items():
                    p = int(key)
                    self.assertIn(name, res.HABITAT[w["tiles"][p]])
                    self.assertTrue(set(res.CATALOG[name]).intersection(buildable(w, p)), (name, p))
        self.assertNotEqual(new_hex(31)["resources"], new_hex(0)["resources"])

    def test_all_start_permutations(self):
        base = new_hex(19)
        for order in permutations("ABCD"):
            w = remap_realms_by_start_position(base, order)
            for town in w["cities"].values():
                ring = [res.resource(w, p) for p in neighbors(w, town["p"])]
                self.assertEqual(sum(name in res.FOOD for name in ring), 1)
                self.assertEqual([name for name in ring if name in res.STRATEGIC], ["Holz"])
                self.assertEqual([name for name in ring if name in res.LUXURY], ["Salz"])
                self.assertEqual(res.domestic(w, town["c"]), {})

    def test_roads_and_production_both_orders_preview_and_replay(self):
        for kind, terrain, good in (("FARM", "Aue", "Weizen"), ("MINE", "Hügel", "Eisen")):
            for first, second in permutations((kind, "ROAD")):
                w = worker()
                w["tiles"][54] = terrain
                w["resources"]["54"] = good
                with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"test.db"):
                    app.save("build", 0, "arena", w, {})
                    for i, action in enumerate((first, None, None, None, second), 1):
                        actor = w["active"]
                        commands = [build(action), END] if action else [END]
                        expected = None
                        if action:
                            initial = deepcopy(w)
                            expected = StateSerializer.snapshot(w, actor)["buildPreview"]["A3"][action]
                            self.assertEqual(w, initial)
                        w = ActionValidator.run(w, actor, commands)
                        if action:
                            self.assertEqual(tile_yields(w, 54), expected)
                        app.save("build", i, "arena", w, dict(actor=actor, actions=commands))
                    self.assertEqual(verify("build"), 5)
                    self.assertEqual(res.domestic(w, "A"), {good: 1})
                    self.assertTrue(road_at(w, 54))
                    self.assertEqual(w["improvements"][54]["kind"], kind)
                    self.assertNotIn("ROAD", buildable(w, 54))

    def test_farm_mine_prerequisites_and_pillaging(self):
        w = worker()
        self.assertNotIn(build("MINE"), legal(w, "A"))
        w["tiles"][54] = "Wüste"
        self.assertNotIn(build("FARM"), legal(w, "A"))
        w["resources"]["54"] = "Gold"
        w["improvements"][54] = dict(kind="MINE", pillaged=True)
        self.assertEqual(res.domestic(w, "A"), {})
        repaired = ActionValidator.run(w, "A", [build("REPAIR"), END])
        self.assertEqual(res.luxury(repaired, "A"), 1)

    def test_strategic_access_and_local_supply(self):
        w = worker()
        t = w["cities"]["37"]
        self.assertTrue(any(a.get("item") == "Wache" for a in legal(w, "A")))
        w["resources"]["54"] = "Pferde"
        w["improvements"][54] = dict(kind="PASTURE")
        t["build"] = "Reiter"
        self.assertEqual(res.bonus(w, t)[1], 1)
        t["build"] = "Wache"
        self.assertEqual(res.bonus(w, t)[1], 0)
        w["resources"]["54"] = "Schafe"
        report = res.city_supply(w, t)
        self.assertEqual(report["health"], 1)
        self.assertEqual(report["food"], income(w, t)[0])
        terrain, bonus = report["terrain"], report["bonus"]
        if not isinstance(terrain, dict) or not isinstance(bonus, list):
            self.fail("Expected terrain counts and a yield bonus list")
        self.assertEqual(sum(terrain.values()), 7)
        self.assertEqual(bonus[0], 1)

    def test_regional_bonuses(self):
        for c, kind, good, field in (("A", "IRRIGATION", "Weizen", 0),
                                     ("B", "PASTURE", "Pferde", 2),
                                     ("C", "WORKS", "Seide", 1),
                                     ("D", "ORCHARD", "Datteln", 0)):
            w = new_hex(19)
            t = next(city for city in w["cities"].values() if city["c"] == c)
            p = t["p"]
            w["resources"][str(p)] = good
            w["improvements"][p] = dict(kind=kind)
            w["roads"][str(p)] = dict(pillaged=False)
            self.assertEqual(res.bonus(w, t)[field], 1 + int(good in res.FOOD))

    def test_road_preserves_farm(self):
        w = new_hex(19)
        p = w["units"]["A3"]["p"]
        w["civs"]["A"]["tech"].append("Maurer")
        w["improvements"][p] = dict(kind="FARM")
        after = ActionValidator.run(w, "A", [build("ROAD"), END])
        self.assertEqual(after["improvements"][p]["kind"], "FARM")
        self.assertEqual(after["roads"][str(p)]["civ"], "A")

    def test_serf_start_gold_balance_and_scout_overseas_upkeep(self):
        """Diagnostic invariance test for Round 1-5 start gold on Knecht (serf)."""
        from engine.game import borders, economy_advisor, economy_summary, owned
        for dis in (False, True):
            for player in ("A", "B", "C", "D"):
                with self.subTest(player=player, disease=dis):
                    w = new_hex(19, difficulty="serf", human_player=player, culture=True, disease=dis)
                    for _rnd in range(1, 6):
                        while w["active"] != player:
                            w = ActionValidator.run(w, w["active"], [END])
                        summary = economy_summary(w, player)
                        advisor = economy_advisor(w, player)
                        city_id, city = next(iter(owned(w, player, "cities").items()))
                        snap = StateSerializer.snapshot(w, player)
                        # UI/API values match engine calculation exactly.
                        self.assertEqual(snap["economySummary"], summary)
                        self.assertEqual(snap["cities"][city_id]["income"][2], income(w, city)[2])
                        rows = advisor["cities"]
                        if not isinstance(rows, list):
                            self.fail("Expected advisor city rows")
                        self.assertEqual(rows[0]["gold_income"], income(w, city)[2])
                        # Baseline: 2 gold income vs 1 upkeep (Wache 1, Bote/Bauarbeiter 0) => net +1.
                        self.assertEqual(summary["income"]["total"], 2)
                        self.assertEqual(summary["upkeep"]["units_military"], 1)
                        self.assertEqual(summary["upkeep"]["units_civil"], 0)
                        self.assertEqual(summary["upkeep"]["buildings"], 0)
                        self.assertEqual(summary["upkeep"]["total"], 1)
                        self.assertEqual(summary["net_per_turn"], 1)
                        self.assertEqual(summary["treasury"], 10 + (_rnd - 1))
                        w = ActionValidator.run(w, player, [END])
        # Moving civilian units (Bote, Siedler) outside borders pays NO overseas upkeep.
        w_a = new_hex(19, difficulty="serf", human_player="A", culture=True, disease=False)
        land = borders(w_a)
        scout_out = next(
            a for a in legal(w_a, "A")
            if a["type"] == "MOVE" and a["unit"] == "A2" and land.get(a["to"], (None, None))[1] != "A"
        )
        moved = ActionValidator.run(w_a, "A", [scout_out], complete=False)
        after = economy_summary(moved, "A")
        self.assertEqual(after["upkeep"]["units_overseas"], 0)
        self.assertEqual(after["net_per_turn"], 1)

    def test_tiered_deficit_locks_escalation_disband_priority_reset_and_audit(self):
        from engine.game import borders, distance_on, economy_summary
        w = new_hex(19, difficulty="knight", human_player="A", culture=True, disease=True)
        w["cities"]["37"]["build"] = "Kaserne"
        w["cities"]["37"]["work"] = 0
        w["cities"]["37"]["buildings"].append("Markt")
        # Force negative gold and verify gold-spending locks vs. free relief.
        w["civs"]["A"]["gold"] = -10
        opts = legal(w, "A")
        self.assertFalse(any(a["type"] in ("RUSH_BUY", "GIFT", "SPY") for a in opts))
        self.assertTrue(any(a["type"] == "DISBAND" and a["unit"] == "A1" for a in opts))
        self.assertTrue(economy_summary(w, "A")["gold_locked"])

        # Add a far overseas military unit (A99, dist > 2) so Stage 3 has a clear disband priority.
        land = borders(w)
        city_pos = w["cities"]["37"]["p"]
        out_cell = next(
            p for p in range(len(w["tiles"]))
            if p not in land and w["tiles"][p] == "Aue" and distance_on(w, p, city_pos) > 2
        )
        w["units"]["A99"] = dict(c="A", p=out_cell, k="Wache", hp=8, used=False, fortified=False)

        # Turn 1 in deficit -> Stage 1 (-25 % science)
        base_sci = w["civs"]["A"]["science"]
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "bankruptcy.db"):
            app.save("bankrupt-audit", 0, "human", w, {})
            w1 = ActionValidator.run(w, "A", [END])
            app.save("bankrupt-audit", 1, "human", w1, {"actor": "A", "actions": [END]})
            self.assertEqual(verify("bankrupt-audit"), 1)
        f1 = w1["civs"]["A"]
        self.assertEqual((f1["deficit_rounds"], f1["bankruptcy_level"]), (1, 1))
        self.assertLess(f1["science"] - base_sci, 3)

        # Turn 2 in deficit -> Stage 2 (-50 % science, building & overseas upkeep suspended)
        while w1["active"] != "A":
            w1 = ActionValidator.run(w1, w1["active"], [END])
        w2 = ActionValidator.run(w1, "A", [END])
        f2 = w2["civs"]["A"]
        self.assertEqual((f2["deficit_rounds"], f2["bankruptcy_level"]), (2, 2))
        self.assertEqual(economy_summary(w2, "A")["upkeep"]["buildings"], 0)
        self.assertEqual(economy_summary(w2, "A")["upkeep"]["units_overseas"], 0)

        # Turn 3 in deficit -> still Stage 2
        while w2["active"] != "A":
            w2 = ActionValidator.run(w2, w2["active"], [END])
        w3 = ActionValidator.run(w2, "A", [END])
        self.assertEqual((w3["civs"]["A"]["deficit_rounds"], w3["civs"]["A"]["bankruptcy_level"]), (3, 2))

        # Turn 4 in deficit -> Stage 3 auto-disbands overseas military A99 before home garrison A1
        while w3["active"] != "A":
            w3 = ActionValidator.run(w3, w3["active"], [END])
        w4 = ActionValidator.run(w3, "A", [END])
        self.assertEqual((w4["civs"]["A"]["deficit_rounds"], w4["civs"]["A"]["bankruptcy_level"]), (4, 3))
        self.assertNotIn("A99", w4["units"])
        self.assertIn("A1", w4["units"])
        self.assertIn("A99", w4["civs"]["A"]["last_bankruptcy_action"])

        # Returning to gold >= 0 resets deficit_rounds, bankruptcy_level and notice cleanly.
        while w4["active"] != "A":
            w4 = ActionValidator.run(w4, w4["active"], [END])
        w4["civs"]["A"]["gold"] = 50
        w5 = ActionValidator.run(w4, "A", [END])
        f5 = w5["civs"]["A"]
        self.assertEqual((f5["deficit_rounds"], f5["bankruptcy_level"], f5["last_bankruptcy_action"]), (0, 0, ""))
