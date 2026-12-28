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
                         new_hex, road_at, spawn, tile_yields)
from rules.catalog import END


def worker():
    w = new_hex(19)
    w["civs"]["A"]["tech"].append("Maurer")
    spawn(w, "A", 54, "Bauarbeiter")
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
        self.assertNotEqual(w["resources"], new_hex(0)["resources"])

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
        self.assertEqual(sum(report["terrain"].values()), 7)
        self.assertEqual(report["bonus"][0], 1)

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

    def test_unversioned_saves_keep_original_road_replacement_rule(self):
        for w in (new(19), new_hex(19)):
            for key in ("economy_version", "resources", "contracts", "roads"):
                w.pop(key, None)
            p = next(iter(w["cities"].values()))["p"]
            w["civs"]["A"]["tech"].append("Maurer")
            spawn(w, "A", p, "Bauarbeiter")
            w["improvements"][p] = dict(kind="FARM")
            after = ActionValidator.run(w, "A", [build("ROAD"), END])
            self.assertEqual(after["improvements"][p]["kind"], "ROAD")
            self.assertNotIn("economy_version", after)
            self.assertNotIn("resources", StateSerializer.snapshot(after, "A"))
