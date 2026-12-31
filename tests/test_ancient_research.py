import tempfile
import unittest
from graphlib import TopologicalSorter
from pathlib import Path
from unittest.mock import patch

import app
from engine import culture, resources
from engine.game import ActionValidator, city, distance_on, income, legal, new_hex, plan_research_path
from rules.antike import CIV_IDS, tech_catalog


class AncientResearch(unittest.TestCase):
    def test_graph_for_every_realm(self):
        required = {
            "bronzeverarbeitung": [],
            "steinmetzkunst": [],
            "alphabet": [],
            "keramik": [],
            "rad": [],
            "ehrenkodex": [],
            "feierliche_bestattung": [],
            "eisenverarbeitung": ["bronzeverarbeitung"],
            "mathematik": ["steinmetzkunst"],
            "bauwesen": ["eisenverarbeitung","mathematik"],
            "waehrung": ["mathematik"],
            "schrift": ["alphabet"],
            "philosophie": ["schrift"],
            "gesetzgebung": ["schrift"],
            "literatur": ["schrift"],
            "kartenanfertigung": ["schrift","keramik"],
            "mystik": ["feierliche_bestattung"],
            "polytheismus": ["mystik"],
            "republik": ["philosophie","gesetzgebung"],
            "monarchie": ["ehrenkodex","polytheismus"],
            "Reiterei": ["rad"],
        }
        for civ in CIV_IDS:
            tree = tech_catalog(civ)
            graph = {key: deps for key, (_, deps) in tree.items()}
            self.assertEqual(set(TopologicalSorter(graph).static_order()), set(tree))
            for key, deps in required.items():
                self.assertEqual(graph[key], deps)
            for target in ("Signal", "republik", "monarchie", "bauwesen"):
                known = set()
                for key in plan_research_path(civ, [], None, target):
                    self.assertTrue(set(graph[key]) <= known)
                    known.add(key)
                self.assertIn(target, known)
            self.assertEqual("Kalenderkunde" in tree, civ == "E")

    def test_discovery_only_reveals_visible_tiles(self):
        w = new_hex(19)
        w["resources"].update({"54": "Eisen", "55": "Pferde", "56": "Eisen"})
        def seen():
            return resources.view(w, "A", {54, 55})["resources"]
        self.assertEqual(seen(), {})
        w["civs"]["A"]["tech"] = ["bronzeverarbeitung", "eisenverarbeitung"]
        self.assertEqual(seen(), {54: "Eisen"})
        w["civs"]["A"]["tech"].append("rad")
        self.assertEqual(seen(), {54: "Eisen", 55: "Pferde"})

    def test_food_harbor_and_blockade(self):
        w = new_hex(19)
        town = next(t for t in w["cities"].values() if t["c"] == "A")
        town["buildings"] = ["Kornspeicher", "Hafen"]
        before = income(w, town)
        w["civs"]["A"]["tech"] = ["keramik", "schrift", "kartenanfertigung"]
        after = income(w, town)
        self.assertEqual(after[0], before[0] + 1)
        self.assertEqual(after[2], before[2] + 1)
        town["harbor_pillaged"] = True
        damaged = income(w, town)
        w["civs"]["A"]["tech"].remove("kartenanfertigung")
        self.assertEqual(income(w, town), damaged)

    def test_distant_upkeep(self):
        w = new_hex(19)
        core = next(t for t in w["cities"].values() if t["c"] == "A")
        p = next(p for p in range(len(w["tiles"])) if str(p) not in w["cities"]
                 and distance_on(w, core["p"], p) >= 6)
        city(w, "A", p)
        remote = w["cities"][str(p)]
        for t in (core, remote):
            t["buildings"] = ["Kornspeicher"]
        self.assertEqual(culture.upkeep(w, remote), 1)
        w["civs"]["A"]["tech"].append("gesetzgebung")
        self.assertEqual(culture.upkeep(w, remote), 0)
        self.assertEqual(culture.upkeep(w, core), 1)
        remote["buildings"] = []
        self.assertEqual(culture.upkeep(w, remote), 0)

    def test_legacy_replay_and_new_queue(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"test.db"):
            w = new_hex(19)
            queued = ActionValidator.run(w, "A", [dict(type="RESEARCH_TARGET", tech="bauwesen")], complete=False)
            app.save("new", 0, "human", queued, {})
            loaded = app.load("new")[2]["civs"]["A"]
            self.assertEqual([loaded["goal"], *loaded["research_queue"]],
                             plan_research_path("A", [], None, "bauwesen"))
            w.pop("research_version")
            w["civs"]["A"].update(tech=["Bogen"], goal="missing", research_queue=["missing"])
            app.save("old", 0, "human", w, {})
            old = app.load("old")[2]
            self.assertNotIn("rad", tech_catalog("A", old))
            ride = dict(type="RESEARCH", tech="Reiterei")
            self.assertIn(ride, legal(old, "A"))
            self.assertEqual(ActionValidator.run(old, "A", [ride], complete=False)["civs"]["A"]["goal"], "Reiterei")
