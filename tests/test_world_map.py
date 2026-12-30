"""Geographic regressions for the large odd-r world map."""
import tempfile
import unittest
from itertools import combinations
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from engine import game, mapgen


def config(seed=19, **overrides):
    return {"map_type": "world_map", "size": "large", "seed": seed, **overrides}


def mainland(w, p):
    reached = {p}
    pending = [p]
    while pending:
        for q in game.neighbors(w, pending.pop()):
            if q not in reached and w["tiles"][q] != "Meer":
                reached.add(q)
                pending.append(q)
    return reached


class WorldMap(unittest.TestCase):
    def test_continents_ridges_and_ocean_gaps(self):
        for water in mapgen.WATER_LEVELS:
            with self.subTest(water=water):
                w = game.new_hex(19, map_config=config(water=water))
                self.assertEqual((w["grid"]["width"], w["grid"]["height"]), (25, 19))

                def tile(x, y):
                    return w["tiles"][25*y + x]

                america = mainland(w, 4*25 + 4)
                east = mainland(w, 4*25 + 12)
                australia = mainland(w, 14*25 + 20)
                self.assertTrue({8*25+4, 13*25+6, 16*25+6} <= america)
                self.assertTrue({9*25+13, 14*25+13, 4*25+21, 9*25+20, 9*25+17} <= east)
                self.assertTrue(america.isdisjoint(east))
                self.assertTrue(australia.isdisjoint(america | east))
                self.assertGreaterEqual(len(australia), 16)
                antarctica = mainland(w, 18*25 + 14)
                self.assertTrue(antarctica.isdisjoint(america | east | australia))
                self.assertGreaterEqual(len(antarctica), 10)
                self.assertEqual(tile(24, 12), "Forst")
                self.assertEqual(tile(20, 15), "Wüste")
                self.assertEqual(tile(12, 7), "Meer")
                self.assertEqual(tile(2, 4), "Gebirge")
                self.assertTrue(all(tile(5, y) == "Gebirge" for y in range(11, 15)))
                self.assertTrue(all(tile(x, 11) == "Fluss" for x in range(6, 9)))
                self.assertTrue(all(tile(x, 7) == "Gebirge" for x in range(18, 22)))
                self.assertTrue(all(tile(x, 8) == "Wüste" for x in range(11, 14)))
                self.assertTrue(all(tile(14, y) == "Fluss" for y in range(8, 12)))
                self.assertIn("Meer", [w["tiles"][q] for q in game.neighbors(w, w["delta"][0])])

    def test_seed_variation_and_starts_across_slider_extremes(self):
        first = game.new_hex(19, map_config=config())
        self.assertEqual(first, game.new_hex(19, map_config=config()))
        other = game.new_hex(20, map_config=config(20))
        self.assertNotEqual(first["resources"], other["resources"])
        for terrain in ("Meer", "Fluss"):
            self.assertNotEqual([p for p,t in enumerate(first["tiles"]) if t == terrain],
                                [p for p,t in enumerate(other["tiles"]) if t == terrain])
        for seed in range(24):
            i = seed % 3
            w = game.new_hex(seed, disease=True, culture=True, map_config=config(
                seed, age=mapgen.AGE_LEVELS[i], climate=mapgen.CLIMATE_LEVELS[i],
                water=mapgen.WATER_LEVELS[i], resources=mapgen.RESOURCE_LEVELS[i]))
            starts = [town["p"] for town in w["cities"].values()]
            self.assertEqual(len(starts), 4)
            self.assertGreaterEqual(min(game.distance_on(w, a, b) for a,b in combinations(starts, 2)), 9)
            for p in starts:
                self.assertTrue(game.passable(w, p))
                ring = [p, *game.neighbors(w, p)]
                for k in (0, 1):
                    self.assertGreaterEqual(sum(game.tile_yields(w, q)[k] for q in ring), 6)
            self.assertEqual(len({u["p"] for u in w["units"].values()}), 12)
            for u in w["units"].values():
                self.assertTrue(game.unit_can_enter(w, u["c"], u["k"], u["p"]))

    def test_preview_and_start_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "world.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                preview = client.get("/api/map/preview", params=config()).json()
                self.assertEqual(preview["resolved_map_type"], "world_map")
                body = {"map_config": preview["map_config"]}
                self.assertEqual(client.post("/api/map/preview", json=body).json(), preview)
                frame = client.post("/new?mode=human&player=C", json=body).json()
                self.assertEqual(frame["mapConfig"], body["map_config"])
                world = app.load(frame["game"])[2]
                self.assertEqual(world["tiles"], preview["tiles"])
                self.assertEqual({s["civ"]: s["p"] for s in preview["starts"]},
                                 {t["c"]: t["p"] for t in world["cities"].values()})
                fallback = client.get("/api/map/preview", params=config(size="small")).json()
                self.assertEqual(fallback["resolved_map_type"], "continents")
                self.assertIn("Groß", fallback["map_config"]["notice"])
