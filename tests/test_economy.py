"""Deterministic treasury, upkeep, policy, and rush-buy tests."""
import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from ai.state import StateSerializer
from engine.game import (
    ActionValidator, borders, economy_summary, finish, income, legal, new_hex,
)
from rules.catalog import END


class EconomyTests(unittest.TestCase):
    def test_income_upkeep_and_net_breakdown_reconcile(self):
        world = new_hex(19)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        world["civs"]["A"].update(
            gold=27, economy_policy="MERCANTILISM",
        )
        town["buildings"] = ["Markt"]
        world["economy_events"]["A"] = dict(trade=3, loot=6)

        summary = economy_summary(world, "A")
        city_gold = sum(
            income(world, city)[2]
            for city in world["cities"].values() if city["c"] == "A"
        )
        self.assertEqual(summary["treasury"], 27)
        self.assertEqual(summary["income"]["total"], city_gold + 9)
        self.assertEqual(
            sum(summary["income"][key] for key in (
                "tiles", "buildings", "trade", "wonders", "loot"
            )),
            summary["income"]["total"],
        )
        self.assertEqual(
            sum(summary["upkeep"][key] for key in (
                "buildings", "units_civil", "units_military",
                "units_overseas", "diplomacy",
            )),
            summary["upkeep"]["total"],
        )
        self.assertEqual(
            summary["net_per_turn"],
            summary["income"]["total"] - summary["upkeep"]["total"],
        )
        self.assertEqual(summary["top_cost_cities"][0]["id"], city_id)
        self.assertEqual(StateSerializer.snapshot(world, "A")["economySummary"], summary)

    def test_overseas_supply_and_two_turn_deficit_cascade(self):
        world = new_hex(23)
        territory = borders(world)
        overseas = next(p for p in range(len(world["tiles"])) if p not in territory)
        baseline = economy_summary(world, "A")["upkeep"]["units_overseas"]
        world["units"]["A1"]["p"] = overseas
        self.assertEqual(
            economy_summary(world, "A")["upkeep"]["units_overseas"],
            baseline + 1,
        )

        world["civs"]["A"]["gold"] = 0
        world["rules"]["upkeep_enabled"] = True
        world["rules"]["upkeep_mult"] = 100
        world["units"]["A1"].update(hp=8, used=True)
        finish(world, "A")
        self.assertEqual(world["civs"]["A"]["deficit_streak"], 1)
        self.assertFalse(world["civs"]["A"]["economy_notice"])
        science_before = world["civs"]["A"]["science"]
        normal_science = sum(
            income(world, city)[3]
            for city in world["cities"].values() if city["c"] == "A"
        )
        finish(world, "A")
        self.assertEqual(world["civs"]["A"]["deficit_streak"], 2)
        self.assertEqual(
            world["civs"]["A"]["science"] - science_before,
            normal_science // 2,
        )
        self.assertLess(world["units"]["A1"]["hp"], 8)
        self.assertIn("Forschung halbiert", world["civs"]["A"]["economy_notice"])

    def test_rush_buy_and_policy_replay_after_json_roundtrip(self):
        world = new_hex(31)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        world["civs"]["A"]["gold"] = 100
        town.update(build="Kornspeicher", work=0)
        actions = [
            {"type": "ECONOMY_POLICY", "policy": "MERCANTILISM"},
            {"type": "RUSH_BUY", "city": city_id},
            END,
        ]
        self.assertIn(actions[0], legal(world, "A"))
        self.assertIn(actions[1], legal(world, "A"))
        after_policy = ActionValidator.run(world, "A", actions[:1], complete=False)
        self.assertFalse(any(
            action["type"] == "ECONOMY_POLICY" for action in legal(after_policy, "A")
        ))
        result = ActionValidator.run(json.loads(json.dumps(world)), "A", actions)
        self.assertEqual(result["civs"]["A"]["economy_policy"], "MERCANTILISM")
        balanced = deepcopy(result)
        balanced["civs"]["A"]["economy_policy"] = "BALANCED"
        self.assertEqual(
            income(result, result["cities"][city_id])[2],
            income(balanced, balanced["cities"][city_id])[2] + 1,
        )
        self.assertEqual(
            income(result, result["cities"][city_id])[0],
            max(0, income(balanced, balanced["cities"][city_id])[0] - 1),
        )
        self.assertIn("Kornspeicher", result["cities"][city_id]["buildings"])
        self.assertIsNone(result["cities"][city_id]["build"])

        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/economy.db"
        ):
            app.save("economy", 0, "arena", world, {})
            app.save("economy", 1, "arena", result, dict(actor="A", actions=actions))
            self.assertEqual(verify("economy"), 1)


if __name__ == "__main__":
    unittest.main()
