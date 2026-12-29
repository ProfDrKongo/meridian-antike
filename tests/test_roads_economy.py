"""Tests for the road trade network, R keyboard shortcut, and economy ledger."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine.game import (
    ActionValidator, economy_summary, new_hex, neighbors, passable, road_trade_routes,
)
from rules.catalog import END


class RoadsAndEconomyTests(unittest.TestCase):
    def test_no_auto_roads_on_new_game(self):
        world = new_hex(19)
        self.assertEqual(world.get("improvements", {}), {})
        self.assertEqual(road_trade_routes(world, "A"), [])
        self.assertEqual(economy_summary(world, "A")["road_trade_income"], 0)

    def test_road_chain_connects_two_cities_and_breaks_when_interrupted(self):
        world = new_hex(19)
        city_a_id, city_a = next((cid, c) for cid, c in world["cities"].items() if c["c"] == "A")
        city_b_id, city_b = next((cid, c) for cid, c in world["cities"].items() if c["c"] == "B")

        # Build a short deterministic BFS road path of passable tiles between city A and city B
        queue = [[city_a["p"]]]
        visited = {city_a["p"]}
        path = None
        while queue:
            cur = queue.pop(0)
            if cur[-1] == city_b["p"]:
                path = cur
                break
            for nxt in neighbors(world, cur[-1]):
                if nxt not in visited and (passable(world, nxt) or nxt == city_b["p"]):
                    visited.add(nxt)
                    queue.append(cur + [nxt])
        if path is None:
            self.fail("No passable route between starting cities")

        world["improvements"] = {
            p: {"kind": "ROAD", "built_round": 1} for p in path
        }
        routes = road_trade_routes(world, "A")
        self.assertEqual(len(routes), 1)
        self.assertEqual(sorted([routes[0]["from"], routes[0]["to"]]), sorted([city_a_id, city_b_id]))
        self.assertGreater(routes[0]["gold"], 0)
        summary = economy_summary(world, "A")
        self.assertEqual(summary["road_trade_income"], routes[0]["gold"])
        self.assertEqual(
            sum(summary["income"][k] for k in ("tiles", "buildings", "trade", "wonders", "loot")),
            summary["income"]["total"],
        )

        # Breaking a middle road tile pauses the route immediately
        mid = path[len(path) // 2]
        world["improvements"][mid] = {"kind": "FARM", "built_round": 2}
        self.assertEqual(road_trade_routes(world, "A"), [])
        self.assertEqual(economy_summary(world, "A")["road_trade_income"], 0)

    def test_road_network_json_roundtrip_and_audit(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/roads.db"
        ):
            world = new_hex(19)
            app.save("roads-audit", 0, "arena", world, {})
            stepped = ActionValidator.run(world, "A", [END])
            self.assertEqual(json.loads(json.dumps(stepped)), stepped)
            app.save("roads-audit", 1, "arena", stepped, dict(actor="A", actions=[END]))
            self.assertEqual(verify("roads-audit"), 1)

    def test_r_keyboard_shortcut_and_finance_ui_wired(self):
        root = Path(__file__).resolve().parents[1]
        js = (root / "ui" / "game.js").read_text(encoding="utf-8")
        css = (root / "ui" / "style.css").read_text(encoding="utf-8")
        self.assertIn("r: 'ROAD'", js)
        self.assertIn("item.type !== 'BUILD' || item.improvement !== imp", js)
        self.assertIn("R Straße", js)
        self.assertIn("Straßen-Handelsrouten", js)
        self.assertIn(".treasury-button.is-low", css)


if __name__ == "__main__":
    unittest.main()
