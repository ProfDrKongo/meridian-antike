import json
import tempfile
import unittest
from itertools import combinations
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from ai.ollama.client import check
from audit import verify
from engine import resources
from engine.game import distance_on, legal, neighbors, new_hex, passable, tile_yields
from rules.catalog import END, YIELDS
from rules.maps import MAP_SIZES
from tests.test_hex import connected_cells


class MapSizes(unittest.TestCase):
    def test_seed_and_default(self):
        self.assertEqual(new_hex(19), new_hex(19, map_size="medium"))
        with self.assertRaises(ValueError):
            new_hex(19, map_size="huge")
        for size in MAP_SIZES:
            w = new_hex(19, map_size=size, disease=True)
            self.assertEqual(w, new_hex(19, map_size=size, disease=True))
            self.assertEqual(w["resources"], new_hex(19, map_size=size)["resources"])
            other = new_hex(20, map_size=size, disease=True)
            self.assertNotEqual(w["resources"], other["resources"])
            self.assertGreater(sum(a != b for a, b in zip(w["tiles"], other["tiles"])), len(w["tiles"]) // 4)
            self.assertEqual(json.loads(json.dumps(w))["map_size"], size)

    def test_budgets_connected_biomes_and_fair_rings(self):
        for size, distance in (("small", 7), ("medium", 9), ("large", 15)):
            spec = MAP_SIZES[size]
            for seed in range(12):
                with self.subTest(size=size, seed=seed):
                    w = new_hex(seed, map_size=size, disease=True)
                    tiles = w["tiles"]
                    self.assertEqual(len(tiles), spec.width * spec.height)
                    self.assertEqual(set(tiles), set(YIELDS))
                    for kind in ("Meer", "Fluss"):
                        self.assertTrue(connected_cells(w, [i for i, t in enumerate(tiles) if t == kind]))
                    self.assertTrue(connected_cells(w, [i for i in range(len(tiles)) if passable(w, i)]))
                    self.assertIn("Meer", [tiles[p] for p in neighbors(w, w["delta"][0])])
                    self.assertEqual(tiles.count("Sumpf"), spec.swamps)
                    goods = w["resources"]
                    self.assertEqual(set(goods.values()), set(resources.CATALOG))
                    for category in (resources.FOOD, resources.STRATEGIC, resources.LUXURY):
                        self.assertEqual(sum(g in category for g in goods.values()), spec.deposits_per_category)
                    for key, good in goods.items():
                        self.assertIn(good, resources.HABITAT[tiles[int(key)]])
                    starts = [c["p"] for c in w["cities"].values()]
                    self.assertEqual(len(starts), 4)
                    self.assertEqual(min(distance_on(w, a, b) for a, b in combinations(starts, 2)), distance)
                    incomes = set()
                    for center in starts:
                        ring = [center, *neighbors(w, center)]
                        self.assertEqual(len(ring), 7)
                        self.assertTrue(all(passable(w, p) and tiles[p] != "Sumpf" for p in ring))
                        income = tuple(map(sum, zip(*(tile_yields(w, p) for p in ring))))
                        self.assertGreaterEqual(min(income[:2]), 6)
                        incomes.add(income)
                        self.assertCountEqual([g for p in ring if (g := goods.get(str(p))) and g not in resources.FOOD],
                                              ["Holz", "Salz"])
                    self.assertEqual(len(incomes), 1)

    def test_api_roundtrip_and_audit(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "maps.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                self.assertEqual(client.post("/new?map_size=unknown").status_code, 400)
                html = client.get("/").text
                for size, spec in MAP_SIZES.items():
                    self.assertIn(f"{spec.width} × {spec.height} · {3 * spec.deposits_per_category} Vorkommen", html)
                    frame = client.post("/new?map_size=" + size + "&disease=true").json()
                    self.assertEqual(frame["map_size"], size)
                    self.assertEqual(frame["grid"]["width"], spec.width)
                    game = frame["game"]
                    step = client.post(f"/step?game={game}&n=0", json=[])
                    self.assertEqual(step.json()["map_size"], size)
                    self.assertEqual(app.load(game)[2]["map_size"], size)
                    self.assertEqual(verify(game), 1)

    def test_large_southern_ai_destinations(self):
        w = new_hex(19, map_size="large")
        w["active"] = "D"
        move = next(a for a in legal(w, "D") if a["type"] == "MOVE" and a["to"] > 220)
        check(dict(reason="Test", actions=[move, END]))
