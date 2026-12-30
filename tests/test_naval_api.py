"""Foreign-turn safety, cargo privacy and fleet strategy."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from engine import game, network, strategy
from engine.ai_sites import settler_action


class NavalOrders(unittest.TestCase):
    def setUp(self):
        w = game.new_hex(19, human_player="E", culture=True, disease=True, network=True,
                         map_config=dict(map_type="world_map", size="large"))
        w.update(active="E", player="E", units={})
        game.city(w, "E", 131)
        game.spawn(w, "E", 132, "Großtransporter")
        game.spawn(w, "E", 131, "Siedler")
        self.ship, self.settler = w["units"]
        self.order = dict(type="EMBARK", unit=self.settler, ship=self.ship)
        self.w = w

    def test_ai_ferry_lands_and_founds_instead_of_reboarding(self):
        w = self.w
        actions = []
        for _ in range(8):
            options = game.legal(w, "E")
            order = strategy._naval_action(w, "E", options) or settler_action(w, "E", options)
            self.assertIsNotNone(order)
            actions.append(order["type"])
            w = game.ActionValidator.run(w, "E", [order], False)
            if actions[-1] == "DISEMBARK":
                break
            game.remember(w, "E")
            for u in w["units"].values():
                u["used"] = False
        self.assertEqual(actions[0], "EMBARK")
        self.assertIn("MOVE", actions)
        self.assertEqual(actions[-1], "DISEMBARK")
        w["units"][self.settler]["used"] = False
        plan = dict(mode="EXPAND", target=None, expires_turn=3)
        orders = strategy.expand(w, "E", plan)
        self.assertIn(dict(type="FOUND_CITY", unit=self.settler), orders)
        self.assertNotIn(self.order, orders)
        result = strategy.apply_plan(w, "E", plan, orders)
        self.assertNotIn(self.settler, result["units"])

    def test_port_network_cut_by_blockade_and_restored(self):
        w = self.w
        game.city(w, "E", 136)
        for key in ("131", "136"):
            w["cities"][key]["buildings"].append("Hafen")
        def linked():
            return any({r["from"], r["to"]} == {"131", "136"} and r["kind"] == "harbor"
                       for r in network.connections(w, "E"))
        self.assertTrue(linked())
        game.spawn(w, "B", 135, "Kriegsgaleone")
        w["wars"].append(game.pair("B", "E"))
        self.assertFalse(linked())
        w["wars"].remove(game.pair("B", "E"))
        self.assertTrue(linked())

    def test_visible_allied_ship_warns_without_disclosing_passengers(self):
        w = game.ActionValidator.run(self.w, "E", [self.order], False)
        w["player"] = "B"
        game.spawn(w, "B", 132, "Großtransporter")
        key = game.diplomacy_pair_key("B", "E")
        with patch.object(app, "last_reason", return_value=""):
            for allied in (True, False):
                w["diplomacy"][key]["open_borders"] = allied
                v = app.view("fleet", 0, "human", w, {})["v"]
                self.assertEqual(v.get("alliedCargoWarnings", []),
                                 ["units:" + self.ship] if allied else [])
                self.assertNotIn("units:" + self.settler, [row[0] for row in v["visibleEnemies"]])
                self.assertNotIn(self.settler, v["units"])

    def test_stale_preview_and_corrupt_cargo_do_not_mutate_saved_frame(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                app.save("fleet", 0, "human", self.w, {})
                url = "/step?game=fleet&n=0&preview=true"
                bad = client.post(url, json=[dict(self.order, ship=self.settler)])
                self.assertEqual(bad.status_code, 422)
                response = client.post(url, json=[self.order])
                self.assertEqual(response.status_code, 200)
                ship = response.json()["v"]["units"][self.ship]
                self.assertEqual((ship["cargo_used"], ship["cargo_capacity"]), (1, 3))
                self.assertEqual(app.load("fleet")[2]["units"][self.ship]["cargo_ids"], [])
                w = game.ActionValidator.run(self.w, "E", [self.order], False)
                w["active"] = "B"
                app.save("fleet", 1, "human", w, {})
                self.assertEqual(client.post(url, json=[self.order]).status_code, 409)
                self.assertEqual(client.post("/api/manage", json=dict(game="fleet", actions=[self.order])).status_code, 422)
                w["units"][self.ship]["cargo_ids"].append(self.settler)
                payload = {"format": "meridian-antike-save-v1", "world": w}
                self.assertEqual(client.post("/api/save/import", json=payload).status_code, 422)
                self.assertEqual(app.load("fleet")[0], 1)
