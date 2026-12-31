"""Frontline orders through the public HTTP, strategy and replay paths."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from ai.ollama.client import strategy_report
from engine import game, strategy
from engine.ai_naval import naval_action
from engine.ai_tactics import tactical_action
from rules.catalog import END


def recruit(w, side, p, kind):
    game.spawn(w, side, p, kind)
    return next(reversed(w["units"]))


class CombatAPI(unittest.TestCase):
    def setUp(self):
        self.w = game.new_hex(19, human_player="E", culture=True)
        self.w.update(active="E", player="E", units={}, wars=["BE"])

    def test_preview_error_details_damage_capture_and_audit(self):
        w = self.w
        unit = recruit(w, "E", 48, "Holkan")
        city = w["cities"]["31"]
        city.update(pop=5, hp=4, buildings=["Stadtmauer"])
        order = dict(type="ATTACK", unit=unit, target="cities:31")
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                url = "/step?game=front&n=0"
                preview = url + "&preview=true"
                w["wars"] = []
                app.save("front", 0, "human", w, {})
                for action, reason in [(order, "Krieg"), (dict(order, target="units:Z9"), "Angriffsziel")]:
                    response = client.post(preview, json=[action])
                    self.assertEqual(response.status_code, 422)
                    self.assertIn(reason, response.json()["detail"])
                self.assertEqual(app.load("front")[0], 0)
                w["wars"] = ["BE"]
                app.save("battle", 0, "human", w, {})
                url = "/step?game=battle&n=0"
                view = client.post(url + "&preview=true", json=[]).json()["v"]
                self.assertEqual(view["visibleCityStats"]["cities:31"]["pop"], 5)
                self.assertEqual(view["attackDamage"][unit]["cities:31"], game.attack_damage(w, "E", order))
                won = client.post(url, json=[order])
                self.assertEqual(won.status_code, 200, won.text[:180])
                self.assertEqual(won.json()["v"]["cities"]["31"]["pop"], 5)
                self.assertEqual(verify("battle"), 1)

    def test_boarded_attack_rejected_before_damage(self):
        w = self.w
        w["tiles"][47] = "Fluss"
        ship = recruit(w, "E", 47, "Flussbarke")
        unit = recruit(w, "E", 48, "Holkan")
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                app.save("cargo", 0, "human", w, {})
                bad = client.post("/step?game=cargo&n=0&preview=true", json=[
                    dict(type="EMBARK", unit=unit, ship=ship),
                    dict(type="ATTACK", unit=unit, target="cities:31")])
                self.assertEqual(bad.status_code, 422)
                self.assertIn("an Bord", bad.json()["detail"])
                self.assertEqual(app.load("cargo")[2]["units"][ship]["cargo_ids"], [])

    def test_war_mandate_reuse_and_siege_before_melee(self):
        w = self.w
        recruit(w, "E", 48, "Holkan")
        siege = recruit(w, "E", 47, "Katapult")
        order = tactical_action(w, "E", "ATTACK", "B", game.legal(w, "E"))
        self.assertEqual(order, dict(type="ATTACK", unit=siege, target="cities:31"))
        self.assertEqual(strategy_report(w, "E")["cities_summary"]["front"]["siege"], 1)
        plan = dict(mode="ATTACK", target="B", expires_turn=6)
        after = strategy.apply_plan(w, "E", plan, [END])
        self.assertFalse(strategy.needs_strategy(after, "E"))
        after["wars"].append("DE")
        self.assertTrue(strategy.needs_strategy(after, "E"))

    def test_island_reinforcement_crosses_atlantic_and_lands(self):
        w = game.new_hex(19, human_player="E", culture=True,
                         map_config=dict(map_type="world_map", size="large"))
        w.update(active="E", player="E", units={}, wars=["BE"])
        game.city(w, "B", 136)
        ship = recruit(w, "E", 132, "Großtransporter")
        guard = recruit(w, "E", 131, "Holkan")
        recruit(w, "E", 134, "Galeere")
        for expected in ("EMBARK", "MOVE", "DISEMBARK_ALL"):
            action = naval_action(w, "E", game.legal(w, "E"), "ATTACK", "B")
            self.assertIsNotNone(action)
            self.assertEqual(action["type"], expected)
            w = game.ActionValidator.run(w, "E", [action, END])
            for _ in range(len(w["civs"]) - 1):
                w = game.ActionValidator.run(w, w["active"], [END])
        self.assertFalse(w["units"][ship]["cargo_ids"])
        self.assertLessEqual(game.distance_on(w, w["units"][guard]["p"], 136), 2)
