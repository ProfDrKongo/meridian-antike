"""Tests for expanded worker improvements, terrain road costs, pillaging/repair, and mnemonic hotkeys."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine.game import (
    ActionValidator, borders, legal, new_hex, neighbors, road_at, road_trade_routes, tile_yields,
)
from rules.catalog import END, road_build_cost


class WorkerImprovementsAndHotkeysTests(unittest.TestCase):
    def test_road_build_cost_scales_with_terrain(self):
        self.assertEqual(road_build_cost("Aue"), 1)
        self.assertEqual(road_build_cost("Wüste"), 1)
        self.assertEqual(road_build_cost("Forst"), 2)
        self.assertEqual(road_build_cost("Salzpfanne"), 2)
        self.assertEqual(road_build_cost("Gebirge"), 3)

    def test_irrigation_lumber_quarry_clear_repair_and_trading_post(self):
        world = new_hex(19)
        city_id, city = next((cid, c) for cid, c in world["cities"].items() if c["c"] == "A")
        world["civs"]["A"]["tech"].append("Maurer")
        adj = next(q for q in neighbors(world, city["p"]) if borders(world).get(q, (None, None))[1] == "A")
        worker_id = "A99"
        world["units"][worker_id] = dict(c="A", p=adj, k="Bauarbeiter", hp=6, used=False, fortified=False)

        # LUMBER_CAMP only legal on Forst and grants +2 Arbeit
        world["tiles"][adj] = "Forst"
        base_forst = tile_yields(world, adj)
        opts = legal(world, "A")
        self.assertIn(dict(type="BUILD", unit=worker_id, improvement="LUMBER_CAMP"), opts)
        self.assertIn(dict(type="BUILD", unit=worker_id, improvement="CLEAR_FOREST"), opts)
        built = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="LUMBER_CAMP")], complete=False)
        self.assertEqual(tile_yields(built, adj)[1], base_forst[1] + 2)

        # CLEAR_FOREST turns Forst into Aue and adds +6 work to nearest building city
        city["build"] = "Wache"
        city["work"] = 0
        cleared = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="CLEAR_FOREST")], complete=False)
        self.assertEqual(cleared["tiles"][adj], "Aue")
        self.assertEqual(cleared["cities"][city_id]["work"], 6)

        # QUARRY legal on Salzpfanne and grants +1 Arbeit, +1 Gold
        world["tiles"][adj] = "Salzpfanne"
        base_salt = tile_yields(world, adj)
        quarried = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="QUARRY")], complete=False)
        self.assertEqual(tile_yields(quarried, adj)[1], base_salt[1] + 1)
        self.assertEqual(tile_yields(quarried, adj)[2], base_salt[2] + 1)

        # DRAIN_MARSH turns Salzpfanne into Aue
        drained = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="DRAIN_MARSH")], complete=False)
        self.assertEqual(drained["tiles"][adj], "Aue")

        # TRADING_POST gives +2 Gold
        world["tiles"][adj] = "Aue"
        base_aue = tile_yields(world, adj)
        posted = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="TRADING_POST")], complete=False)
        self.assertEqual(tile_yields(posted, adj)[2], base_aue[2] + 2)

        # IRRIGATION adjacent to Fluss gives +2 Nahrung
        river_adj = next(q for q in neighbors(world, adj) if q != city["p"])
        world["tiles"][river_adj] = "Fluss"
        irrigated = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="IRRIGATION")], complete=False)
        self.assertEqual(tile_yields(irrigated, adj)[0], base_aue[0] + 2)

        # REPAIR restores pillaged improvement/road
        world["improvements"][adj] = dict(kind="ROAD", built_round=1, pillaged=True)
        world["roads"] = {str(adj): dict(civ="A", built_round=1, pillaged=True)}
        self.assertFalse(road_at(world, adj))
        self.assertIn(dict(type="BUILD", unit=worker_id, improvement="REPAIR"), legal(world, "A"))
        repaired = ActionValidator.run(world, "A", [dict(type="BUILD", unit=worker_id, improvement="REPAIR")], complete=False)
        self.assertTrue(road_at(repaired, adj))

    def test_mnemonic_hotkeys_and_no_wasd_conflicts(self):
        root = Path(__file__).resolve().parents[1]
        js = (root / "ui" / "game.js").read_text(encoding="utf-8")
        self.assertIn("WORKER_HOTKEYS", js)
        for key, imp in (
            ("r", "ROAD"), ("h", "FARM"), ("m", "MINE"), ("i", "IRRIGATION"),
            ("q", "QUARRY"), ("l", "LUMBER_CAMP"), ("p", "TRADING_POST"),
            ("t", "DRAIN_MARSH"), ("c", "CLEAR_FOREST"), ("x", "REPAIR"),
        ):
            self.assertIn(f"{key}: '{imp}'", js)
        # Ensure W, A, S, D are NOT bound inside WORKER_HOTKEYS (reserved for camera)
        block = js.split("const WORKER_HOTKEYS = {", 1)[1].split("}", 1)[0]
        for reserved in ("w:", "a:", "s:", "d:"):
            self.assertNotIn(reserved, block)

    def test_road_layer_json_roundtrip_and_audit(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/improvements.db"
        ):
            world = new_hex(19)
            app.save("imp-audit", 0, "arena", world, {})
            stepped = ActionValidator.run(world, "A", [END])
            self.assertEqual(json.loads(json.dumps(stepped)), stepped)
            app.save("imp-audit", 1, "arena", stepped, dict(actor="A", actions=[END]))
            self.assertEqual(verify("imp-audit"), 1)


if __name__ == "__main__":
    unittest.main()
