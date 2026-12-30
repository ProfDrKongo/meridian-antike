"""Tests for map_config validation, all 6 topologies, start invariants, and /api/map/preview."""
import json
import tempfile
import unittest
from itertools import combinations
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from engine.game import distance_on, neighbors, new_hex, passable, tile_yields, unit_can_enter
from engine.mapgen import (
    AGE_LEVELS,
    CLIMATE_LEVELS,
    CONCRETE_MAP_TYPES,
    MAP_TYPES,
    MIN_START_DISTANCE,
    RESOURCE_LEVELS,
    WATER_LEVELS,
    generate_configured_map,
    normalize_map_config,
    preview_map,
)
from rules.maps import ALL_MAP_SIZES


class MapGenTests(unittest.TestCase):
    def test_determinism_and_random_resolution(self):
        cfg = {
            "map_type": "continents",
            "size": "medium",
            "water": "normal",
            "climate": "temperate",
            "age": "normal",
            "resources": "balanced",
            "seed": 42,
        }
        w1 = new_hex(42, map_config=cfg, disease=True, culture=True)
        w2 = new_hex(42, map_config=cfg, disease=True, culture=True)
        self.assertEqual(w1, w2)
        self.assertEqual(w1["map_config"]["map_type"], "continents")
        self.assertEqual(preview_map(cfg)["tiles"], new_hex(42, map_config=cfg)["tiles"])

        r1 = normalize_map_config({"map_type": "random", "seed": 77})
        r2 = normalize_map_config({"map_type": "random", "seed": 77})
        self.assertEqual(r1, r2)
        self.assertIn(r1["resolved_map_type"], CONCRETE_MAP_TYPES)

    def test_all_six_types_and_sizes_satisfy_start_invariants(self):
        for map_type in MAP_TYPES:
            for size in ("tiny", "small", "medium", "large"):
                with self.subTest(map_type=map_type, size=size):
                    cfg = normalize_map_config({"map_type": map_type, "size": size, "seed": 19})
                    w = new_hex(19, map_config=cfg, disease=True, culture=True)
                    tiles = w["tiles"]
                    expected_civs = 2 if size == "tiny" else 4
                    self.assertEqual(len(w["civs"]), expected_civs)
                    self.assertEqual(len(tiles), ALL_MAP_SIZES[size].width * ALL_MAP_SIZES[size].height)

                    starts = [c["p"] for c in w["cities"].values()]
                    self.assertEqual(len(starts), expected_civs)
                    if len(starts) >= 2:
                        self.assertGreaterEqual(
                            min(distance_on(w, a, b) for a, b in combinations(starts, 2)),
                            MIN_START_DISTANCE[size],
                        )
                    kind = cfg["resolved_map_type"]
                    for s in starts:
                        ring = [s, *neighbors(w, s)]
                        self.assertTrue(passable(w, s))
                        self.assertNotEqual(tiles[s], "Sumpf")
                        food = sum(tile_yields(w, p)[0] for p in ring)
                        work = sum(tile_yields(w, p)[1] for p in ring)
                        self.assertGreaterEqual(food, 6)
                        self.assertGreaterEqual(work, 6)
                        nbr_terrains = [tiles[p] for p in neighbors(w, s)]
                        if kind in ("inland_sea", "archipelago"):
                            self.assertIn("Meer", nbr_terrains)
                        if kind == "river_valley":
                            self.assertIn("Fluss", nbr_terrains)

                    # Every spawned unit must sit on a legally enterable tile for its domain.
                    for uid, u in w["units"].items():
                        self.assertTrue(unit_can_enter(w, u["c"], u["k"], u["p"]), (uid, u))

    def test_world_sliders_alter_terrain_and_resources(self):
        arid = generate_configured_map({"map_type": "pangaea", "size": "medium", "climate": "arid", "seed": 21})
        wet = generate_configured_map({"map_type": "pangaea", "size": "medium", "climate": "wet", "seed": 21})
        self.assertGreater(arid["stats"]["deserts"], wet["stats"]["deserts"])

        young = generate_configured_map({"map_type": "pangaea", "size": "medium", "age": "young", "seed": 21})
        old = generate_configured_map({"map_type": "pangaea", "size": "medium", "age": "old", "seed": 21})
        self.assertGreater(young["stats"]["mountains"], old["stats"]["mountains"])

        low_w = generate_configured_map({"map_type": "archipelago", "size": "medium", "water": "low", "seed": 21})
        high_w = generate_configured_map({"map_type": "archipelago", "size": "medium", "water": "high", "seed": 21})
        self.assertGreater(high_w["stats"]["water_pct"], low_w["stats"]["water_pct"])

        sparse = new_hex(21, map_config={"map_type": "pangaea", "size": "medium", "resources": "sparse"})
        abundant = new_hex(21, map_config={"map_type": "pangaea", "size": "medium", "resources": "abundant"})
        self.assertGreater(len(abundant["resources"]), len(sparse["resources"]))

    def test_invalid_config_rejected(self):
        for bad in (
            {"map_type": "mars"},
            {"size": "colossal"},
            {"water": "flood"},
            {"climate": "arctic"},
            {"age": "fossil"},
            {"resources": "infinite"},
            {"seed": "abc"},
        ):
            with self.assertRaises(ValueError):
                normalize_map_config(bad)

    def test_api_preview_and_new_roundtrip_backward_compatible(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "mapcfg.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                g = client.get("/api/map/preview?map_type=archipelago&size=small&water=high&climate=wet&age=normal&resources=abundant&seed=31")
                self.assertEqual(g.status_code, 200, g.text)
                g_data = g.json()
                self.assertEqual(g_data["resolved_map_type"], "archipelago")
                self.assertEqual(len(g_data["starts"]), 4)

                p = client.post("/api/map/preview", json={"map_config": g_data["map_config"], "player": "A"})
                self.assertEqual(p.status_code, 200, p.text)
                self.assertEqual(p.json()["tiles"], g_data["tiles"])

                bad = client.post("/api/map/preview", json={"map_config": {"map_type": "invalid"}})
                self.assertEqual(bad.status_code, 400)

                # New game WITH map_config persists in frame, save export/import, and audit.verify()
                created = client.post("/new?mode=human&player=A&difficulty=serf", json={"map_config": g_data["map_config"]})
                self.assertEqual(created.status_code, 200, created.text)
                frame = created.json()
                self.assertEqual(frame["mapConfig"]["map_type"], "archipelago")
                self.assertEqual(frame["map_size"], "small")
                step = client.post(f"/step?game={frame['game']}&n=0", json=[])
                self.assertEqual(step.status_code, 200, step.text)
                self.assertEqual(step.json()["mapConfig"]["map_type"], "archipelago")
                self.assertEqual(verify(frame["game"]), 1)

                exported = client.get(f"/api/save/export?game={frame['game']}").json()
                imported = client.post("/api/save/import", json=exported).json()
                self.assertEqual(imported["mapConfig"]["map_type"], "archipelago")

                # Backward-compatible legacy call WITHOUT map_config
                legacy = client.post("/new?mode=human&seed=19&map_size=medium")
                self.assertEqual(legacy.status_code, 200, legacy.text)
                self.assertIsNone(legacy.json()["mapConfig"])
                self.assertEqual(legacy.json()["grid"]["width"], 17)
