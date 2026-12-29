"""Public HTTP and Ollama contracts across square and hex games."""
import tempfile
import unittest
from pathlib import Path
from urllib.parse import quote
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from ai.ollama.client import check, snapshots
from ai.state import StateSerializer
from audit import verify
from engine.game import new, new_hex, legal
from rules.catalog import END


class HexAPI(unittest.TestCase):
    def test_favicon_is_served(self):
        with TestClient(app.app) as client:
            response = client.get("/favicon.ico")
            self.assertEqual(response.status_code, 200)
            self.assertIn("icon", response.headers["content-type"])
            self.assertTrue(response.content)

    def test_city_tile_worker_build_rejected_by_api(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                w = new_hex(19)
                w["units"]["A3"]["p"] = 37
                w["resources"]["37"] = "Weizen"
                app.save("city_block", 0, "human", w, {})
                resp = client.post(
                    "/step?game=city_block&n=0",
                    json=[dict(type="BUILD", unit="A3", improvement="FARM")],
                )
                self.assertEqual(resp.status_code, 422)
                self.assertIn("Stadtfeld", resp.json()["detail"])

    def test_legacy_save_without_deficit_rounds_loads_and_steps(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                legacy = new_hex(19)
                legacy["civs"]["A"].pop("deficit_rounds", None)
                app.save("legacy_no_deficit", 0, "human", legacy, {})
                loaded = client.get("/frame?game=legacy_no_deficit")
                self.assertEqual(loaded.status_code, 200)
                self.assertEqual(loaded.json()["v"]["economySummary"]["deficit_rounds"], 0)
                stepped = client.post("/step?game=legacy_no_deficit&n=0", json=[])
                self.assertEqual(stepped.status_code, 200)

    def test_leader_artwork_is_served(self):
        images = (
            "panorama-startbildschirm.webp",
            "pharao-memphis.webp",
            "schah-susa.webp",
            "han-kaiser-chang-an.webp",
            "koenig-salomo-jerusalem.webp",
        )
        with TestClient(app.app) as client:
            for image in images:
                with self.subTest(image=image):
                    response = client.get("/assets/images/" + quote(image, safe=""))
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.headers["content-type"], "image/webp")
                    self.assertTrue(response.content)

    def test_unit_sprites_are_served(self):
        sprites = (
            "siedler.webp", "bauarbeiter.webp", "wache.webp", "bote.webp",
            "perser-siedler.webp", "perser-bauarbeiter.webp", "perser-wache.webp", "perser-bote.webp",
            "china-siedler.webp", "china-bauarbeiter.webp", "china-wache.webp", "china-bote.webp",
        )
        with TestClient(app.app) as client:
            for sprite in sprites:
                with self.subTest(sprite=sprite):
                    response = client.get("/assets/images/" + quote(sprite, safe=""))
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.headers["content-type"], "image/webp")
                    self.assertTrue(response.content)

    def test_start_menu_is_connected_to_the_live_ui(self):
        with TestClient(app.app) as client:
            response = client.get("/")
            self.assertEqual(response.status_code, 200)
            self.assertIn('id="start-screen"', response.text)
            self.assertIn('id="menu"', response.text)
            self.assertRegex(response.text, r"style\.css\?v=[\w.-]+")
            self.assertIn("meridian_screens.js?v=maps1", response.text)
            self.assertIn("meridian_screens.css?v=maps1", response.text)
            self.assertIn("imperium.css?v=portrait1", response.text)
            self.assertRegex(response.text, r'type="module" src="game\.js\?v=[\w.-]+"')
            self.assertIn('id="finance-menu"', response.text)
            self.assertIn('id="finance-city-table"', response.text)
            self.assertIn("Wirtschaftsberater", response.text)
            self.assertIn('id="city-menu"', response.text)
            self.assertIn('id="diplomacy-modal"', response.text)
            self.assertNotIn('world-toggle', response.text)
            self.assertNotIn('atlas.js', response.text)
            self.assertNotIn('pieces.js', response.text)
            for name in ('world','world-birds','world-software'):
                self.assertEqual(client.get('/'+name+'.js').status_code, 200)
            self.assertEqual(client.get("/meridian_screens.js").status_code, 200)

    def test_city_menu_module_is_served(self):
        with TestClient(app.app) as client:
            response = client.get("/city-menus.mjs")
            self.assertEqual(response.status_code, 200)
            self.assertIn("export function productionQueue", response.text)

    def test_unit_route_module_is_served(self):
        with TestClient(app.app) as client:
            response = client.get("/unit-routes.mjs")
            self.assertEqual(response.status_code, 200)
            self.assertIn("adjacentCells", response.text)
            self.assertIn("selectPathMove", response.text)

    def test_hex_and_square_frames(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                frame = client.post("/new?mode=arena&seed=19").json()
                self.assertEqual(frame["grid"], dict(width=17, height=13, layout="odd-r"))
                self.assertEqual(len(frame["v"]["tiles"]), 221)
                self.assertIn("economyAdvisor", frame["v"])
                frame = client.post("/new?player=A&seed=19").json()
                self.assertLess(len(frame["v"]["tiles"]), 221)
                self.assertNotIn("civs", frame["v"])
                self.assertIn("economySummary", frame["v"])
                advisor = frame["v"]["economyAdvisor"]
                self.assertEqual(len(advisor["cities"]), len(frame["v"]["cities"]))
                self.assertEqual(advisor["rounds_to_zero"], 0)
                move = next(a for a in frame["v"]["options"] if a["type"]=="MOVE")
                url = "/step?game="+frame["game"]+"&n=0"
                self.assertEqual(client.post(url, json=[move]).status_code, 200)
                self.assertEqual(verify(frame["game"]), 1)
                old = new(19)
                app.save("old", 0, "human", old, {})
                legacy = client.get("/frame?game=old").json()
                self.assertEqual(legacy["grid"], dict(width=9,height=9,layout="square"))
                self.assertEqual(client.post("/step?game=old&n=0",json=[]).status_code,200)
                self.assertEqual(verify("old"), 1)

    def test_high_cell_ids_and_per_realm_snapshots(self):
        w = new_hex(19)
        options = []
        for realm in "ABCD":
            w["active"] = realm
            view = StateSerializer.snapshot(w, realm)
            self.assertEqual(view["layout"], "odd-r")
            self.assertEqual((view["width"],view["height"]), (17,13))
            self.assertNotIn("seed", view)
            self.assertNotIn("economyAdvisor", view)
            self.assertTrue(all(u["c"]==realm for u in view["units"].values()))
            options, request, retry = snapshots(view)
            self.assertEqual(options, legal(w,realm))
            self.assertLessEqual(max(len(s.encode()) for s in (request,retry)),12000)
            for a in options:
                check(dict(reason="Test", actions=[a] if a==END else [a, END]))
        self.assertTrue(any(a.get("to",0)>80 for a in options))
        with self.assertRaises(ValueError):
            check(dict(reason="Test",actions=[dict(type="MOVE",unit="C1",to=475), END]))

    def test_manage_during_foreign_turn_survives_ai_step_and_verifies(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                w = new_hex(19)
                w["player"] = "A"
                w["civs"]["A"]["goal"] = "Archiv"
                w["civs"]["A"]["science"] = 2
                city_id, city = next((k, v) for k, v in w["cities"].items() if v["c"] == "A")
                city["build"] = "Wache"
                city["work"] = 3
                app.save("manage_foreign", 0, "human", w, {})

                # End player A's turn so B (foreign AI) is active.
                after_a = client.post("/step?game=manage_foreign&n=0", json=[])
                self.assertEqual(after_a.status_code, 200)
                f_b = after_a.json()
                self.assertEqual(f_b["active"], "B")
                n_before_manage = f_b["n"]
                admin_opts = f_b["v"]["adminOptions"]
                self.assertTrue(admin_opts)
                self.assertTrue(all(a["type"] in {
                    "PRODUCE", "QUEUE", "PRIORITY", "CANCEL",
                    "RESEARCH", "RESEARCH_TARGET", "SPECIALIST",
                } for a in admin_opts))

                # Forbidden non-admin actions must be rejected with HTTP 422.
                for bad in (
                    {"type": "END_TURN"},
                    {"type": "MOVE", "unit": "A1", "to": 38},
                    {"type": "FOUND_CITY", "unit": "A2"},
                    {"type": "BUILD", "unit": "A3", "improvement": "FARM"},
                ):
                    rejected = client.post(
                        "/api/manage",
                        json={"game": "manage_foreign", "actions": [bad]},
                    )
                    self.assertEqual(rejected.status_code, 422, bad)

                # Switch production and research IMMEDIATELY during B's turn (preserving science!).
                prod_action = next(
                    a for a in admin_opts
                    if a["type"] == "PRODUCE" and a["city"] == city_id and a["item"] == "Bote"
                )
                sci_action = next(
                    a for a in admin_opts
                    if a["type"] == "RESEARCH" and a["tech"] != "Archiv"
                )
                sci_before = f_b["v"]["economy"]["science"]
                managed = client.post(
                    "/api/manage",
                    json={"game": "manage_foreign", "actions": [prod_action, sci_action]},
                )
                self.assertEqual(managed.status_code, 200)
                f_managed = managed.json()
                self.assertEqual(f_managed["active"], "B")
                self.assertEqual(f_managed["n"], n_before_manage + 1)
                self.assertEqual(f_managed["v"]["cities"][city_id]["build"], "Bote")
                self.assertEqual(f_managed["v"]["cities"][city_id]["work"], 0)
                self.assertEqual(f_managed["v"]["economy"]["goal"], sci_action["tech"])
                self.assertEqual(f_managed["v"]["economy"]["science"], sci_before)

                # Interleaved AI step using the stale n_before_manage must proceed cleanly
                # because only admin_actions frames were appended in between.
                after_b = client.post(
                    f"/step?game=manage_foreign&n={n_before_manage}",
                    json=[],
                )
                self.assertEqual(after_b.status_code, 200)
                f_after_b = after_b.json()
                self.assertEqual(f_after_b["v"]["cities"][city_id]["build"], "Bote")
                self.assertEqual(f_after_b["v"]["economy"]["goal"], sci_action["tech"])
                self.assertEqual(f_after_b["v"]["economy"]["science"], sci_before)

                # Deterministic replay audit must verify every frame including admin_actions.
                self.assertEqual(verify("manage_foreign"), f_after_b["n"])

    def test_hex_opening_benchmark(self):
        from balance import expansion_benchmark
        for c, unit_round, signal_round in (("A",10,34), ("B",10,40), ("C",11,33)):
            with self.subTest(realm=c):
                self.assertEqual(expansion_benchmark(c), {
                    "tech":8, "building":9, "unit":unit_round,
                    "winner":c, "round":signal_round,
                })
