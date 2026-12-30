"""Maya starts, map previews and recorded turns without model calls."""
import tempfile
import unittest
from itertools import combinations
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from engine import game, mapgen


class MayaMaps(unittest.TestCase):
    def test_preview_and_start_rings(self):
        for size in mapgen.ALL_MAP_SIZES:
            for kind in mapgen.MAP_TYPES:
                with self.subTest(size=size, kind=kind):
                    cfg = dict(size=size, map_type=kind, seed=31, water="high")
                    preview = mapgen.preview_map(cfg, player="E")
                    world = game.new_hex(31, map_config=cfg, human_player="E")
                    self.assertEqual(preview["tiles"], world["tiles"])
                    starts = {t["c"]: t["p"] for t in world["cities"].values()}
                    self.assertEqual(starts, {t["civ"]: t["p"] for t in preview["starts"]})
                    self.assertEqual(set(starts), set("BE" if size == "tiny" else "ABCDE"))
                    self.assertIn(world["active"], starts)
                    distance = mapgen.MIN_START_DISTANCE[size]
                    if preview["resolved_map_type"] == "world_map":
                        self.assertEqual(starts["E"], 8 * 25 + 5)
                        distance = 6
                    for a, b in combinations(starts.values(), 2):
                        self.assertGreaterEqual(game.distance_on(world, a, b), distance)
                    for p in starts.values():
                        ring = [p, *game.neighbors(world, p)]
                        for k in (0, 1):
                            self.assertGreaterEqual(sum(game.tile_yields(world, q)[k] for q in ring), 6)
                    units = world["units"].values()
                    self.assertEqual(len({u["p"] for u in units}), 3 * len(starts))
                    for u in units:
                        self.assertTrue(game.unit_can_enter(world, u["c"], u["k"], u["p"]))

    def test_world_opening_pays_for_basic_garrison(self):
        for seed in (19, 43):
            world = game.new_hex(seed, human_player="E", network=True, culture=True,
                                 disease=True, map_config=dict(map_type="world_map", size="large"))
            town = world["cities"][str(8 * 25 + 5)]
            self.assertEqual(town["c"], "E")
            self.assertGreaterEqual(game.income(world, town)[2], 4)
            self.assertGreaterEqual(game.economy_summary(world, "E")["net_per_turn"], 0)

    def test_river_bend_has_sufficient_work(self):
        for seed, water in ((46, "normal"), (9, "low")):
            cfg = dict(size="small", seed=seed, map_type="continents", water=water)
            world = game.new_hex(seed, map_config=cfg, human_player="E")
            p = next(iter(game.owned(world, "E", "cities").values()))["p"]
            self.assertGreaterEqual(sum(game.tile_yields(world, q)[1] for q in [p, *game.neighbors(world, p)]), 6)

    def test_opt_in_and_classic(self):
        for size in ("small", "medium", "large"):
            self.assertEqual(set(game.new_hex(19, map_size=size)["civs"]), set("ABCD"))
            w = game.new_hex(19, map_size=size, human_player=None, include_maya=True)
            self.assertEqual(set(w["civs"]), set("ABCDE"))
            self.assertEqual(w, game.new_hex(19, map_size=size, human_player=None, include_maya=True))

    def test_api_round_trip(self):
        async def idle(w, model_name):
            actions = [{"type": "END_TURN"}]
            return game.ActionValidator.run(w, w["active"], actions), dict(actions=actions, source="test")

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "maya.db"), patch.object(app, "decide", idle):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                for mode, size in (("human", "tiny"), ("arena", "large")):
                    cfg = dict(size=size, map_type="continents", seed=17)
                    data = dict(map_config=cfg, player="E")
                    preview = client.post("/api/map/preview", json=data).json()
                    response = client.post(f"/new?mode={mode}&player=E", json=data)
                    self.assertEqual(response.status_code, 200, response.text)
                    gid = response.json()["game"]
                    world = app.load(gid)[2]
                    self.assertEqual(world["tiles"], preview["tiles"])
                    self.assertIn("E", world["civs"])
                    n = len(world["civs"])
                    for i in range(n):
                        step = client.post(f"/step?game={gid}&n={i}", json=[])
                        self.assertEqual(step.status_code, 200, step.text)
                    self.assertEqual(verify(gid), n)
                    saved = client.get(f"/api/save/export?game={gid}").json()
                    imported = client.post("/api/save/import", json=saved)
                    self.assertEqual(imported.status_code, 200, imported.text)
                    self.assertEqual(app.load(imported.json()["game"])[2], app.load(gid)[2])
