import tempfile
import unittest
from copy import deepcopy
from itertools import permutations
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine import culture
from engine.game import (ActionValidator, borders, city, finish, income, legal, new, new_hex,
                         production_cost, work_breakdown, city_max_hp)
from rules.catalog import END, TECH
from rules.antike import WONDERS


def play(w, *actions):
    return ActionValidator.run(w, w["active"], list(actions), complete=False)


def order(kind, **fields):
    return dict(type=kind, city="37", **fields)


class Cities(unittest.TestCase):
    def setUp(self):
        self.w = new_hex(19, culture=True)
        self.t = self.w["cities"]["37"]

    def test_replay_checks_bankruptcy_level(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "current.db"):
            w = new_hex(19, difficulty="serf", culture=True)
            after = ActionValidator.run(w, "A", [END])
            for name in ("current", "altered"):
                app.save(name, 0, "human", w, {})
                if name == "altered":
                    after["civs"]["A"]["bankruptcy_level"] = 2
                app.save(name, 1, "human", after, dict(actor="A", actions=[END]))
            self.assertEqual(verify("current"), 1)
            with self.assertRaises(ValueError):
                verify("altered")

    def test_susa_round_three_growth_and_replay(self):
        for disease in (False, True):
            with self.subTest(disease=disease), tempfile.TemporaryDirectory() as tmp, patch.object(
                    app, "DB", Path(tmp) / "susa.db"):
                w = new_hex(19, difficulty="serf", human_player="B", culture=True, disease=disease)
                w["player"] = "B"
                app.save("susa", 0, "human", w, {})
                for n in range(1, 10):
                    actor = w["active"]
                    w = ActionValidator.run(w, actor, [END])
                    app.save("susa", n, "human", w, dict(actor=actor, actions=[END]))
                self.assertEqual(verify("susa"), 9)
                frame = app.view("susa", *app.load("susa"))
                self.assertEqual((frame["round"], frame["active"]), (3, "B"))
                city = frame["v"]["cities"]["47"]
                town = frame["v"]["culture"]["towns"]["47"]
                self.assertEqual((city["name"], city["pop"], city["food"]), ("Susa", 2, 6))
                self.assertEqual((city["income"][0], town["growth"], town["threshold"]), (9, 9, 24))
                self.assertNotIn("snapshotCity", city)

    def test_six_stages_and_growth(self):
        self.assertEqual([culture.stage(dict(pop=p)) for p in (1, 2, 3, 5, 7, 9)], list(culture.STAGES))
        self.t["pop"] = 7
        first = culture.view(self.w, "A")["towns"]["37"]
        self.t["buildings"] = ["Kornspeicher", "Brunnen", "Heilhaus", "Stadtmauer"]
        second = culture.view(self.w, "A")["towns"]["37"]
        for key in ("health", "growth", "defense", "capacity", "stability"):
            self.assertGreater(second[key], first[key])
        self.assertEqual(sum(second["causes"].values()), second["happiness"])

    def test_queue_preserves_work_no_refund_and_unique(self):
        self.w["civs"]["A"]["gold"] = 0
        self.t.update(build="Wache", work=5)
        w = play(self.w, order("QUEUE", item="Brunnen"), order("PRIORITY", index=1))
        self.assertEqual(w["cities"]["37"]["queueWork"], [5])
        self.assertNotIn(order("QUEUE", item="Brunnen"), legal(w,"A"))
        w = play(w, order("CANCEL", index=0))
        self.assertEqual(w["cities"]["37"]["work"], 5)
        self.assertEqual(w["civs"]["A"]["gold"], 0)
        w = play(w, order("QUEUE", item="Lagerhaus"))
        finish(w, "A")
        self.assertEqual(w["cities"]["37"]["build"], "Lagerhaus")
        self.assertEqual(w["cities"]["37"]["work"], 0)

    def test_catalog_and_civic_effects(self):
        self.w["civs"]["A"]["tech"] = list(TECH)
        self.t["culture"] = 100
        self.w["tiles"][38] = "Fluss"
        for name, (work, _, upkeep, good, effect) in culture.PROJECTS.items():
            w = deepcopy(self.w)
            t = w["cities"]["37"]
            if name in culture.REQUIRES:
                t["buildings"].append(culture.REQUIRES[name])
            self.assertIn(order("PRODUCE", item=name), legal(w, "A"))
            self.assertEqual(production_cost("A", name), [work, 0])
            cost = culture.upkeep(w, t)
            t.update(build=name, work=work)
            finish(w, "A")
            self.assertIn(name, t["buildings"])
            self.assertEqual(culture.upkeep(w, t), cost + upkeep)
            self.assertTrue(effect)
            self.assertEqual(work_breakdown(w, t)["total"], income(w, t)[1])
            self.assertGreaterEqual(city_max_hp(w,t), t["hp"])

    def test_invalid_and_overflow_orders(self):
        self.t["build"] = "Wache"
        w = play(self.w, *[order("QUEUE", item="Wache") for _ in range(4)])
        for a in (order("QUEUE",item="Wache"), order("CANCEL",index=True),
                  order("PRIORITY",index=0), order("QUEUE",item="Palast"),
                  order("CANCEL",index=-1), order("CANCEL",index=1.0)):
            with self.assertRaises(ValueError):
                play(w, a)

    def test_replay_with_and_without_culture(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"cities.db"):
            for name, w in (("hex", new_hex(19)), ("modern",self.w)):
                actions = [END]
                if name == "modern":
                    actions = [order("PRODUCE",item="Brunnen"),order("QUEUE",item="Wache"), END]
                else:
                    self.assertFalse(any(a["type"] in culture.ACTIONS for a in legal(w,"A")))
                app.save(name,0,"arena",w,{})
                for n in range(1,10):
                    actor = w["active"]
                    w = ActionValidator.run(w, actor, actions)
                    app.save(name,n,"arena",w,dict(actor=actor, actions=actions))
                    actions = [END]
                self.assertEqual(verify(name),9)
                self.assertEqual(culture.enabled(app.load(name)[2]), name=="modern")

    def test_domain_growth_preserves_core_and_prior_claims(self):
        w = self.w
        original = borders(w)
        self.t["culture"] = culture.THRESHOLDS[0] - 1
        cell = culture.expansion(w, self.t)
        self.assertNotIn(cell, original)
        finish(w, "A")
        self.assertEqual(self.t["domain"], [cell])
        self.assertEqual(borders(w)[cell], (37, "A"))
        for p, claim in original.items():
            self.assertEqual(borders(w)[p], claim)
        self.assertTrue(all(borders(w)[t["p"]] == (t["p"], t["c"]) for t in w["cities"].values()))

    def test_festival_and_peaceful_prestige(self):
        w = self.w
        self.t.update(buildings=["Heiligtum", "Tempel"], culture=49)
        w["civs"]["A"]["known"] = ["B"]
        a = order("FESTIVAL")
        active = play(w, a)
        self.assertNotIn(a, legal(active, "A"))
        self.assertEqual(active["civs"]["A"]["gold"], 5)
        self.assertGreater(active["diplomacy"]["A|B"]["relation"], 0)
        before = culture.view(w, "A")["towns"]
        after = culture.view(active, "A")["towns"]
        if not isinstance(before, dict) or not isinstance(after, dict):
            self.fail("Expected culture reports by town")
        before_town, after_town = before["37"], after["37"]
        if not isinstance(before_town, dict) or not isinstance(after_town, dict):
            self.fail("Expected town culture report for city 37")
        self.assertGreater(after_town["rate"], before_town["rate"])
        finish(active,"A")
        self.assertGreater(active["civs"]["A"]["prestige"], 0)
        self.assertEqual(len(set(culture.TRADITIONS.values())), 4)

    def test_monument_race_and_queue_cleanup(self):
        for name in culture.WONDERS:
            w = deepcopy(self.w)
            t = w["cities"]["37"]
            t.update(culture=25, buildings=[culture.REQUIRES[name]])
            w["civs"]["A"]["tech"] = ["Maurer","Gilde","Archiv","Optik"]
            self.assertIn(order("PRODUCE", item=name), legal(w, "A"))
            t.update(build=name, work=culture.WONDERS[name][0] - 1)
            w["cities"]["47"].update(build=name, work=23, queue=["Wache"], queueWork=[4])
            w["cities"]["190"].update(build="Bote", queue=[name], queueWork=[0])
            finish(w, "A")
            self.assertEqual(w["wonders_built"][name]["civ"], "A")
            self.assertEqual(w["cities"]["47"]["build"], "Wache")
            self.assertEqual(w["cities"]["47"]["work"], 4)
            self.assertFalse(w["cities"]["190"]["queue"])
            self.assertTrue(any(name in text for _, text in w["culture_events"]))
            self.assertFalse(any(a.get("item")==name for a in legal(w,"B")))

    def test_governments_and_specialist_limits(self):
        self.t["pop"] = 3
        base = income(self.w, self.t)
        for role in culture.ROLES:
            a = order("SPECIALIST", role=role, delta=1)
            w = play(self.w, a)
            t = w["cities"]["37"]
            self.assertEqual(income(w,t)[0], base[0]-1)
            self.assertNotIn(a, legal(w,"A"))
            self.assertEqual(income(w,t)[1], work_breakdown(w,t)["total"])
            restored = play(w, dict(a,delta=-1))
            self.assertEqual(income(restored,restored["cities"]["37"]), base)
        for name in list(culture.GOVERNMENTS)[1:]:
            w = play(self.w, dict(type="GOVERNMENT",name=name))
            for turn in (1, 8, 9):
                w["round"] = turn
                self.assertEqual(any(a["type"]=="GOVERNMENT" for a in legal(w,"A")), turn == 9)

    def test_war_and_unrest_are_bounded(self):
        w = self.w
        self.t.update(pop=10, specialists=["Gelehrter"]*5)
        w["civs"]["A"].update(war_turns=12, economy_policy="MERCANTILISM")
        w["wars"] = ["AB"]
        w["round"] = 12
        stats = culture.view(w,"A")["towns"]["37"]
        self.assertLess(stats["stability"], 0)
        self.assertEqual(stats["growth"], 0)
        self.assertGreater(stats["lostWork"], 0)
        self.assertGreaterEqual(income(w,self.t)[1], stats["lostWork"])

    def test_golden_age_exactly_six_turns_and_not_repeatable(self):
        w = self.w
        self.t["culture"] = 100
        w["civs"]["A"].update(gold=30, tech=["Bogen","Archiv","Gilde","Maurer"])
        base = income(w, self.t)
        for r in range(1,20):
            w["round"] = r
            culture.end_turn(w,"A")
            active = 2 <= r <= 7
            self.assertEqual(bool(culture.golden(w,"A")), active)
            self.assertEqual(income(w,self.t)[1], base[1]+2*active)
            self.assertEqual(income(w,self.t)[2], base[2]+active)
        self.assertEqual(w["civs"]["A"]["golden_until"], 8)

    def test_optional_multidimensional_victory(self):
        w = self.w
        self.t.update(pop=6, culture=500)
        w["civs"]["A"]["tech"] = ["Bogen","Archiv","Gilde","Optik","Maurer"]
        city(w, "A", 72)
        w["cities"]["72"]["pop"] = 5
        w["culture_victory"] = True
        culture.end_turn(w,"A")
        self.assertFalse(w["winner"])
        w["wonders_built"] = {name:dict(civ="A",city="37") for name in list(WONDERS)[:2]}
        w["culture_victory"] = False
        culture.end_turn(w,"A")
        self.assertFalse(w["winner"])
        w["culture_victory"] = True
        finish(w,"A")
        self.assertEqual((w["winner"],w["victory_reason"]), ("A","Kultur"))

    def test_council_reports_only_own_health_and_visible_culture(self):
        w = new_hex(19, culture=True, disease=True)
        town = w["cities"]["37"]
        town["buildings"].append("Brunnen")
        town["culture"] = 17
        other = next(t for t in w["cities"].values() if t["c"] == "B")
        other["culture"] = 91
        before = deepcopy(w)
        tiles = [[37, "Aue", "A"]]
        snapshot = dict(tiles=tiles, neighbors=["B"])
        data = app.council_data(w, "A", snapshot)
        self.assertEqual(data["visibleCulture"], {"A": 17})
        health = data["health"]
        if not isinstance(health, dict):
            self.fail("Expected health reports by town")
        self.assertEqual(set(health), {"37"})
        self.assertEqual(health["37"]["buildings"], ["Brunnen"])
        self.assertEqual(health["37"]["hygiene"], app.disease.hygiene(town))
        tiles.append([other["p"], "Aue", "B"])
        self.assertEqual(app.council_data(w, "A", snapshot)["visibleCulture"], {"A": 17, "B": 91})
        self.assertEqual(w, before)

    def test_api_forecast_and_health_use_the_same_rules(self):
        w = self.w
        w["civs"]["A"]["tech"] = ["Maurer"]
        self.t["buildings"].append("Brunnen")
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"preview.db"):
            before = deepcopy(w)
            v = app.view("test", 0, "human", w, {})["v"]
            self.assertEqual(v["council"]["health"], {})
            self.assertEqual(v["projectForecast"]["37"]["Werkstatt"], [0,3,0,0])
            self.assertEqual(v["citySupply"]["37"]["health"], 1)
            self.assertEqual(v["culture"]["towns"]["37"]["health"], 1)
            self.assertEqual(w, before)

    def test_api_opt_in_and_verified_civic_plan(self):
        from fastapi.testclient import TestClient
        with tempfile.TemporaryDirectory() as d, patch.object(app,"DB",Path(d)/"post.db"):
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                game = client.post("/new?culture_victory=true").json()
                self.assertTrue(game["v"]["culture"]["victory"]["enabled"])
                actions = [order("PRODUCE",item="Heiligtum"),order("QUEUE",item="Brunnen"),
                           order("PRIORITY",index=1),dict(type="GOVERNMENT",name="Ratsverfassung")]
                url = "/step?game=" + game["game"] + "&n=0"
                preview = client.post(url+"&preview=true",json=actions).json()
                self.assertEqual(preview["v"]["cities"]["37"]["queue"], ["Heiligtum"])
                self.assertEqual(app.load(game["game"])[0], 0)
                self.assertEqual(client.post(url,json=actions).status_code,200)
                self.assertEqual(verify(game["game"]),1)

    def test_research_target_topological_queue_auto_advance_and_audit(self):
        from fastapi.testclient import TestClient
        from engine.game import plan_research_path
        self.assertEqual(plan_research_path("A", [], None, "Optik"), ["Archiv", "Bogen", "Optik"])
        self.assertEqual(plan_research_path("A", ["Bogen"], None, "Optik"), ["Archiv", "Optik"])
        self.assertEqual(plan_research_path("A", [], "Bogen", "Optik"), ["Bogen", "Archiv", "Optik"])

        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "research_queue.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                game = client.post("/new?player=A&seed=19").json()
                gid = game["game"]
                res = client.post(
                    f"/step?game={gid}&n=0",
                    json=[{"type": "RESEARCH_TARGET", "tech": "Optik"}],
                )
                self.assertEqual(res.status_code, 200)
                self.assertEqual(verify(gid), 1)

            # Direct engine verification of automatic advancement Archiv -> Bogen -> Optik
            _, _, world, _ = app.load(gid)
            civ = world["civs"]["A"]
            self.assertEqual(civ["goal"], "Archiv")
            self.assertEqual(civ["research_queue"], ["Bogen", "Optik"])
            self.assertEqual(civ["research_target"], "Optik")

            # Complete Archiv -> Bogen starts automatically
            civ["science"] = 16
            finish(world, "A")
            self.assertIn("Archiv", civ["tech"])
            self.assertEqual(civ["goal"], "Bogen")
            self.assertEqual(civ["research_queue"], ["Optik"])

            # Complete Bogen -> Optik starts automatically
            world["active"] = "A"
            civ["science"] = 12
            finish(world, "A")
            self.assertIn("Bogen", civ["tech"])
            self.assertEqual(civ["goal"], "Optik")
            self.assertNotIn("research_queue", civ)

            # Complete Optik -> target & queue cleanly cleared
            world["active"] = "A"
            civ["science"] = 26
            finish(world, "A")
            self.assertIn("Optik", civ["tech"])
            self.assertIsNone(civ["goal"])
            self.assertNotIn("research_target", civ)

            # Switching & clearing queue via ActionValidator
            world["active"] = "A"
            switched = ActionValidator.run(
                world, "A", [{"type": "RESEARCH_TARGET", "tech": "Belagerung"}], complete=False
            )
            self.assertEqual(switched["civs"]["A"]["goal"], "Maurer")
            self.assertEqual(switched["civs"]["A"]["research_queue"], ["Belagerung"])
            cleared = ActionValidator.run(
                switched, "A", [{"type": "RESEARCH_TARGET", "tech": None}], complete=False
            )
            self.assertEqual(cleared["civs"]["A"]["goal"], "Maurer")
            self.assertNotIn("research_queue", cleared["civs"]["A"])
            self.assertNotIn("research_target", cleared["civs"]["A"])
