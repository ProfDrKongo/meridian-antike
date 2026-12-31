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
    def test_extraction_choice_supply_and_preview(self):
        for good in ("Stein", "Marmor", "Eisen", "Kupfer", "Zinn", "Gold", "Edelsteine"):
            with self.subTest(good=good):
                w = worker()
                w["tiles"][54] = "Hügel"
                w["resources"]["54"] = good
                stone = good in ("Stein", "Marmor")
                kind, wrong = ("QUARRY", "MINE") if stone else ("MINE", "QUARRY")
                preview = StateSerializer.snapshot(w, "A")["buildPreview"]["A3"]
                self.assertEqual(set(preview) & {"MINE", "QUARRY"}, {kind})
                with self.assertRaisesRegex(ValueError, "Steinbruch" if stone else "Bergwerk"):
                    ActionValidator.run(w, "A", [build(wrong)], complete=False)
                before = tile_yields(w, 54)
                built = ActionValidator.run(w, "A", [build(kind)], complete=False)
                self.assertEqual(tile_yields(built, 54), preview[kind])
                delta = [a-b for a,b in zip(preview[kind], before)]
                self.assertEqual(delta, [0,2,0,0] if stone else [0,1,1,0])
                self.assertEqual(res.domestic(built, "A")[good], 1)
                town = built["cities"]["37"]
                town["build"] = "Stadtmauer"
                self.assertEqual(res.bonus(built, town)[1], int(stone))
                town["build"] = "Wache"
                self.assertEqual(res.bonus(built, town)[1], int(good in ("Eisen","Zinn","Kupfer")))
                self.assertFalse({"MINE","QUARRY"}.intersection(buildable(built,54)))
                built["improvements"][54]["pillaged"] = True
                self.assertIn("REPAIR", buildable(built,54))
                self.assertNotIn(kind, buildable(built,54))
                self.assertNotIn(good, res.domestic(built,"A"))

    def test_legacy_mine_on_marble_can_be_replaced_without_losing_road(self):
        w = worker()
        w["tiles"][54] = "Wüste"
        w["resources"]["54"] = "Marmor"
        w["improvements"][54] = dict(kind="MINE", built_round=1)
        w.setdefault("roads", {})["54"] = dict(civ="A", built_round=1)
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"worker.db"):
            app.save("marble", 0, "human", w, {})
            old = app.load("marble")[2]
            self.assertEqual(old["improvements"][54]["kind"], "MINE")
            self.assertNotIn("Marmor", res.domestic(old, "A"))
            built = ActionValidator.run(old, "A", [build("QUARRY"), END])
            app.save("marble", 1, "human", built, dict(actor="A", actions=[build("QUARRY"), END]))
            restored = app.load("marble")[2]
            self.assertTrue(road_at(restored, 54))
            self.assertEqual(res.domestic(restored,"A")["Marmor"], 1)
            verify("marble")

    def test_bare_terrain_has_at_most_one_extraction_method(self):
        for w, p in ((new(1), 1), (worker(), 54)):
            w.get("resources", {}).pop(str(p), None)
            for terrain in ("Salzpfanne", "Wüste", "Hügel", "Ruinen"):
                w["tiles"][p] = terrain
                choices = set(buildable(w, p))
                self.assertEqual(len(choices & {"QUARRY","MINE"}), 1)

    def test_equivalent_generic_options_yield_to_deposit(self):
        for terrain, good, preferred, redundant in (
                ("Hügel","Schafe","PASTURE","FARM"), ("Fluss","Fische","FISHERY","IRRIGATION"),
                ("Wüste","Weihrauch","WORKS","MINE"), ("Salzpfanne","Salz","QUARRY","MINE")):
            w = worker()
            w["tiles"][54] = terrain
            w["resources"]["54"] = good
            self.assertIn(preferred, buildable(w,54))
            self.assertNotIn(redundant, buildable(w,54))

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

    def test_city_tile_resources_auto_developed_and_transfer_on_capture(self):
        from engine import contracts, culture
        from engine.game import spawn, terrain_yields, work_breakdown
        for good, terrain, bonus_idx, expected_delta in (
            ("Weizen", "Aue", 0, (1, 1, 0, 0)),
            ("Eisen", "Hügel", 1, (0, 1, 1, 0)),
            ("Gold", "Hügel", 2, (0, 1, 1, 0)),
        ):
            with self.subTest(good=good):
                w = new_hex(19, culture=True)
                self.assertEqual(w["improvements"], {})
                city_p = 37
                town = w["cities"][str(city_p)]
                w["tiles"][city_p] = terrain
                base_tile = list(terrain_yields(w, city_p))
                base_income = income(w, town)
                base_work = work_breakdown(w, town)
                w["resources"][str(city_p)] = good
                if good == "Eisen":
                    town["build"] = "Wache"
                # Yield, domestic supply, contract tradeability, luxury/health and city income update immediately.
                self.assertEqual(tile_yields(w, city_p),
                                 [a + b for a, b in zip(base_tile, expected_delta)])
                self.assertEqual(res.domestic(w, "A"), {good: 1})
                self.assertEqual(contracts.supply(w, "A"), {good: 1})
                w["civs"]["A"]["known"] = ["B"]
                w["civs"]["B"]["known"] = ["A"]
                self.assertTrue(any(a["type"] == "DEAL" and a.get("give") == good
                                    for a in contracts.options(w, "A")))
                if good == "Gold":
                    self.assertEqual(res.luxury(w, "A"), 1)
                if good == "Weizen":
                    self.assertEqual(culture.view(w, "A")["towns"][str(city_p)]["health"],
                                     culture.view(new_hex(19, culture=True), "A")["towns"][str(city_p)]["health"] + 1)
                if good == "Eisen":
                    self.assertEqual(res.bonus(w, town)[bonus_idx], 1)
                    self.assertEqual(work_breakdown(w, town)["supply"], 1)
                    self.assertEqual(work_breakdown(w, town)["total"],
                                     base_work["total"] + expected_delta[1] + 1)
                else:
                    self.assertGreaterEqual(income(w, town)[bonus_idx], base_income[bonus_idx] + expected_delta[bonus_idx])

        # Capture transfers city-tile resource automatically to the conqueror.
        w = new_hex(19)
        city_p = 37
        w["units"].pop("A1", None)
        w["resources"][str(city_p)] = "Eisen"
        w["cities"][str(city_p)]["hp"] = 1
        w["wars"] = ["AB"]
        w["active"] = "B"
        attacker = next(q for q in neighbors(w, city_p))
        spawn(w, "B", attacker, "Wache")
        uid = f"B{w['civs']['B']['serial']}"
        after = ActionValidator.run(w, "B", [dict(type="ATTACK", unit=uid, target=f"cities:{city_p}"), END])
        self.assertEqual(after["cities"][str(city_p)]["c"], "B")
        self.assertEqual(res.domestic(after, "A"), {})
        self.assertEqual(res.domestic(after, "B"), {"Eisen": 1})

        # Founding a city on an improved deposit clears the stale improvement cleanly.
        fw = new_hex(19)
        site = 93
        fw["tiles"][site] = "Aue"
        fw["resources"][str(site)] = "Weizen"
        fw["improvements"][site] = dict(kind="FARM", built_round=1)
        spawn(fw, "A", site, "Siedler")
        sid = f"A{fw['civs']['A']['serial']}"
        founded = ActionValidator.run(fw, "A", [dict(type="FOUND_CITY", unit=sid), END])
        self.assertNotIn(site, founded["improvements"])
        self.assertNotIn(str(site), founded["improvements"])
        self.assertEqual(res.domestic(founded, "A"), {"Weizen": 1})

    def test_worker_build_blocked_on_city_tile_and_no_ghost_workshop(self):
        w = new_hex(19)
        city_p = 37
        for good in (None, "Gold"):
            with self.subTest(good=good):
                ww = deepcopy(w)
                if good:
                    ww["resources"][str(city_p)] = good
                ww["units"]["A3"]["p"] = city_p
                self.assertEqual(buildable(ww, city_p), [])
                self.assertFalse(any(a["type"] == "BUILD" and a["unit"] == "A3"
                                     for a in legal(ww, "A")))
                with self.assertRaisesRegex(ValueError, "Stadtfeld"):
                    ActionValidator.run(ww, "A", [build("FARM"), END])
        # Moving a worker onto an own city tile must not leave workshop == "BUILD" with used == False.
        wm = new_hex(19)
        wm["units"]["A3"]["p"] = next(q for q in neighbors(wm, city_p))
        moved = ActionValidator.run(wm, "A", [dict(type="MOVE", unit="A3", to=city_p)], complete=False)
        self.assertTrue(moved["units"]["A3"]["used"])
        self.assertIsNone(moved["units"]["A3"].get("workshop"))

    def test_ai_never_targets_city_tile_and_values_resource_founding_spot(self):
        import asyncio
        import json
        import httpx
        from ai.ollama import client as ai
        from engine.strategy import _move, worker_order, worker_sites

        w = new_hex(19)
        city_p = 37
        w["resources"][str(city_p)] = "Weizen"
        self.assertNotIn(city_p, worker_sites(w, "A"))
        for kind in ("FARM", "MINE", "ROAD", "WORKS"):
            self.assertIsNone(worker_order(w, "A", f"{kind}:{city_p}"))
        report = ai.strategy_report(w, "A")
        all_sites = {p for ps in report["cities_summary"]["sites"].values() for p in ps}
        self.assertNotIn(city_p, all_sites)
        w["units"]["A3"]["p"] = city_p
        report_on_city = ai.strategy_report(w, "A")
        self.assertNotIn("A3", report_on_city["economy"].get("build", {}))

        def bad_reply(request):
            payload = dict(reason="Stadtfeld", mode="EXPAND", target=f"FARM:{city_p}")
            return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(payload))))

        async def run_decide():
            async with httpx.AsyncClient(transport=httpx.MockTransport(bad_reply)) as client:
                return await ai.decide(w, client)

        _, event = asyncio.run(run_decide())
        self.assertEqual(event["source"], "Fallback")
        self.assertFalse(any(a["type"] == "BUILD" for a in event["actions"]))

        # Settler prefers equal-distance founding tile that has a deposit directly on it.
        sw = new_hex(19)
        from engine.game import borders, spawn
        land = borders(sw)
        site_plain = 92
        site_rich = 93
        start = 75
        sw["tiles"][start] = "Aue"
        sw["tiles"][site_plain] = "Aue"
        sw["tiles"][site_rich] = "Aue"
        # Ensure both sites are vacant neutral founding cells adjacent to start.
        for s in (site_plain, site_rich):
            self.assertNotIn(s, land)
        sw["resources"].pop(str(site_plain), None)
        sw["resources"][str(site_rich)] = "Gold"
        spawn(sw, "A", start, "Siedler")
        sid = f"A{sw['civs']['A']['serial']}"
        moves = [dict(type="MOVE", unit=sid, to=site_plain), dict(type="MOVE", unit=sid, to=site_rich)]
        chosen = _move(sw, "A", "EXPAND", None, moves)
        self.assertIsNotNone(chosen)
        assert chosen is not None
        self.assertEqual(chosen["to"], site_rich)
