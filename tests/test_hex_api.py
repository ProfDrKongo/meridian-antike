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
from engine.game import ActionValidator, new, new_hex, legal
from rules.catalog import END


class HexAPI(unittest.TestCase):
    def test_maya_hulls_resolve_case_png_and_legacy_spelling(self):
        # Synthetic lookup extensions, not references to shipped artwork.
        extension = "png"
        with TestClient(app.app) as client:
            for slug in ("barke", "galeere", "transportschiff"):
                path = "/assets/images/maya-" + slug + ".webp"
                expected = (app.ROOT / path[1:]).read_bytes()
                for url in (path, f"/assets/images/MAYA-{slug.upper()}.{extension.upper()}"):
                    response = client.get(url)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.headers["content-type"], "image/webp")
                    self.assertTrue(response.content == expected)
            self.assertEqual(client.get("/assets/images/maya-transportschifff.webp").status_code, 200)
        with tempfile.TemporaryDirectory() as root:
            images = Path(root) / "images"
            images.mkdir()
            (images / f"Maya-Galeere.{extension.upper()}").write_bytes(b"png")
            (images / "trireme.webp").write_bytes(b"fallback")
            server = app.FastAPI()
            server.mount("/", app.GameAssets(directory=root))
            with TestClient(server) as client:
                self.assertEqual(client.get("/images/maya-galeere.webp").content, b"png")
                self.assertEqual(client.get("/images/maya-transportschiff.webp").content, b"fallback")
                self.assertEqual(client.get(f"/images/unknown.{extension}").status_code, 404)

    def test_visible_foreign_population_tracks_growth_and_sight(self):
        from engine.game import neighbors, passable, spawn
        w = new_hex(19, human_player="E", culture=True)
        w.update(player="E", active="B")
        key, town = next((k, t) for k, t in w["cities"].items() if t["c"] == "B")
        ref = "cities:" + key
        w["units"] = {}
        with patch.object(app, "last_reason", return_value=""):
            def snapshot():
                return app.view("growth", 0, "human", w, {})["v"]
            self.assertNotIn(ref, snapshot()["visibleCityStats"])
            scout = next(q for q in neighbors(w, town["p"]) if passable(w, q))
            spawn(w, "E", scout, "Bote")
            before = town["pop"]
            for _ in range(6):
                w = ActionValidator.run(w, "B", [END])
                while w["active"] != "B" and not w["winner"]:
                    w = ActionValidator.run(w, w["active"], [END])
                town = w["cities"][key]
                v = snapshot()
                row = next(row for row in v["visibleEnemies"] if row[0] == ref)
                self.assertEqual(len(row), 5)
                self.assertEqual(v["visibleCityStats"][ref],
                                 {"pop": town["pop"], "stage": app.culture.stage(town)})
            self.assertGreater(town["pop"], before)
            w["units"] = {}
            self.assertNotIn(ref, snapshot()["visibleCityStats"])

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
            self.assertIn("meridian_screens.js?v=maps5", response.text)
            self.assertIn("meridian_screens.css?v=maps2", response.text)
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

    def test_own_turn_preview_after_manage_avoids_409(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                w = new_hex(19)
                w["player"] = "A"
                city_id, city = next((k, v) for k, v in w["cities"].items() if v["c"] == "A")
                city["build"] = "Wache"
                city["work"] = 2
                app.save("manage_preview", 0, "human", w, {})
                initial = client.get("/frame?game=manage_preview").json()
                move = next(a for a in initial["v"]["options"] if a["type"] == "MOVE")
                prod = next(
                    a for a in initial["v"]["adminOptions"]
                    if a["type"] == "PRODUCE" and a["city"] == city_id and a["item"] == "Bote"
                )
                managed = client.post("/api/manage", json={"game": "manage_preview", "actions": [prod]})
                self.assertEqual(managed.status_code, 200)
                preview_resp = client.post("/step?game=manage_preview&n=0&preview=true", json=[move])
                self.assertEqual(preview_resp.status_code, 200)
                preview_data = preview_resp.json()
                self.assertEqual(preview_data["v"]["cities"][city_id]["build"], "Bote")
                self.assertEqual(verify("manage_preview"), 1)

    def test_set_production_during_foreign_turn_culture_and_classic(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                for label, culture_flag in (("classic", False), ("culture", True)):
                    with self.subTest(mode=label):
                        w = new_hex(19, culture=culture_flag)
                        w["player"] = "A"
                        city_id, city = next((k, v) for k, v in w["cities"].items() if v["c"] == "A")
                        city["build"] = "Wache"
                        city["work"] = 2
                        game_id = f"foreign_prod_{label}"
                        app.save(game_id, 0, "human", w, {})
                        f_b = client.post(f"/step?game={game_id}&n=0", json=[]).json()
                        self.assertEqual(f_b["active"], "B")
                        admin_opts = f_b["v"]["adminOptions"]
                        unit_opt = next(
                            a for a in admin_opts
                            if a["type"] == "PRODUCE" and a["city"] == city_id and a["item"] == "Bote"
                        )
                        # Locked-tech unit must still be rejected with 422.
                        locked = client.post(
                            "/api/manage",
                            json={"game": game_id, "actions": [{"type": "PRODUCE", "city": city_id, "item": "Katapult"}]},
                        )
                        self.assertEqual(locked.status_code, 422)
                        # Legal unit switch during B's turn succeeds and survives B's step.
                        managed = client.post(
                            "/api/manage",
                            json={"game": game_id, "actions": [unit_opt]},
                        )
                        self.assertEqual(managed.status_code, 200)
                        self.assertEqual(managed.json()["v"]["cities"][city_id]["build"], "Bote")
                        self.assertEqual(managed.json()["v"]["cities"][city_id]["work"], 0)
                        after_b = client.post(f"/step?game={game_id}&n={f_b['n']}", json=[])
                        self.assertEqual(after_b.status_code, 200)
                        self.assertEqual(after_b.json()["v"]["cities"][city_id]["build"], "Bote")
                        self.assertEqual(verify(game_id), after_b.json()["n"])

    def test_manual_end_turn_succeeds_with_open_units(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                w = new_hex(19)
                w["player"] = "A"
                app.save("manual_end_open", 0, "human", w, {})
                initial = client.get("/frame?game=manual_end_open").json()
                open_units = [u for u in initial["v"]["units"].values() if u["c"] == "A" and not u["used"]]
                self.assertGreaterEqual(len(open_units), 2)
                # Manual END_TURN with empty action list must succeed even with unused units.
                ended = client.post("/step?game=manual_end_open&n=0", json=[])
                self.assertEqual(ended.status_code, 200)
                data = ended.json()
                self.assertEqual(data["active"], "B")
                self.assertEqual(verify("manual_end_open"), data["n"])

    def test_all_buildings_units_wonders_manage_and_idempotent_produce(self):
        from engine.game import legal_admin, tech_catalog
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                for civ_id in ("A", "B", "C", "D"):
                    with self.subTest(civ=civ_id):
                        w = new_hex(19, culture=True, disease=True)
                        w["player"] = civ_id
                        w["active"] = civ_id
                        w["civs"][civ_id]["tech"] = list(tech_catalog(civ_id).keys())
                        cid, city = next((k, v) for k, v in w["cities"].items() if v["c"] == civ_id)
                        city["build"] = None
                        city["culture"] = 35
                        city["buildings"] = ["Brunnen", "Kaserne", "Heiligtum", "Tempel", "Zisterne", "Bibliothek"]
                        # Guarantee every legal_admin PRODUCE item executes cleanly via /api/manage
                        gid = f"all_prod_{civ_id}"
                        app.save(gid, 0, "human", w, {})
                        adm = [a for a in legal_admin(w, civ_id) if a["type"] == "PRODUCE" and a["city"] == cid]
                        self.assertGreater(len(adm), 20)
                        for action in adm:
                            r = client.post("/api/manage", json={"game": gid, "actions": [action]})
                            self.assertEqual(r.status_code, 200, f"{action} failed: {r.text}")
                # Check idempotent PRODUCE, queued-item PRODUCE promotion, and strict 422 on locked prereqs
                w2 = new_hex(19, culture=True, disease=True)
                w2["player"] = "A"
                w2["active"] = "A"
                w2["civs"]["A"]["tech"] = list(tech_catalog("A").keys())
                cid2 = next(k for k, v in w2["cities"].items() if v["c"] == "A")
                w2["cities"][cid2]["build"] = "Kaserne"
                w2["cities"][cid2]["queue"] = ["Heilhaus"]
                w2["cities"][cid2]["queueWork"] = [0]
                w2["cities"][cid2]["culture"] = 0
                w2["cities"][cid2]["buildings"] = []
                app.save("idemp_prod", 0, "human", w2, {})
                # Re-selecting active build is idempotent (200)
                same = client.post("/api/manage", json={"game": "idemp_prod", "actions": [{"type": "PRODUCE", "city": cid2, "item": "Kaserne"}]})
                self.assertEqual(same.status_code, 200)
                # Selecting a queued item promotes it (200)
                prom = client.post("/api/manage", json={"game": "idemp_prod", "actions": [{"type": "PRODUCE", "city": cid2, "item": "Heilhaus"}]})
                self.assertEqual(prom.status_code, 200)
                self.assertEqual(prom.json()["v"]["cities"][cid2]["build"], "Heilhaus")
                # Missing prereq buildings / culture still strictly return 422
                for bad_item in ("Abwasserkanal", "Tempel", "Palast"):
                    resp = client.post("/api/manage", json={"game": "idemp_prod", "actions": [{"type": "PRODUCE", "city": cid2, "item": bad_item}]})
                    self.assertEqual(resp.status_code, 422, f"expected 422 for {bad_item}")
                self.assertEqual(verify("idemp_prod"), prom.json()["n"])

    def test_manage_executes_immediately_during_inflight_ai_step_and_verifies(self):
        import asyncio
        import httpx

        async def scenario():
            with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "saves/game.db"):
                w = new_hex(19, culture=True, disease=True)
                w["player"] = "A"
                city_id = next(k for k, v in w["cities"].items() if v["c"] == "A")
                w["cities"][city_id]["build"] = "Wache"
                w["cities"][city_id]["work"] = 2
                app.save("inflight_manage", 0, "human", w, {})
                # Advance past A's turn so B (AI) is active.
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app.app),
                    base_url="http://testserver",
                    headers={"X-Meridian": "1"},
                ) as client:
                    f_b = (await client.post("/step?game=inflight_manage&n=0", json=[])).json()
                    self.assertEqual(f_b["active"], "B")
                    real_decide = app.decide
                    ai_started = asyncio.Event()
                    ai_release = asyncio.Event()

                    async def slow_decide(world, model_name=None):
                        ai_started.set()
                        await ai_release.wait()
                        # Exercise the actual planning and merge logic independently of local model latency.
                        def strategy_reply(request):
                            return httpx.Response(200, json=dict(done=True, message=dict(
                                content='{"mode":"RESEARCH","target":"Archiv","reason":"Wissen"}'
                            )))
                        async with httpx.AsyncClient(transport=httpx.MockTransport(strategy_reply)) as model:
                            return await real_decide(world, client=model, model_name=model_name)

                    with patch.object(app, "decide", side_effect=slow_decide):
                        step_task = asyncio.create_task(
                            client.post(f"/step?game=inflight_manage&n={f_b['n']}", json=[])
                        )
                        await asyncio.wait_for(ai_started.wait(), timeout=5.0)
                        # While B's AI turn is STILL running, both /api/manage calls must complete immediately.
                        r1 = await asyncio.wait_for(
                            client.post(
                                "/api/manage",
                                json={"game": "inflight_manage", "actions": [{"type": "PRODUCE", "city": city_id, "item": "Kaserne"}]},
                            ),
                            timeout=2.0,
                        )
                        self.assertEqual(r1.status_code, 200, r1.text)
                        self.assertEqual(r1.json()["v"]["cities"][city_id]["build"], "Kaserne")

                        r2 = await asyncio.wait_for(
                            client.post(
                                "/api/manage",
                                json={"game": "inflight_manage", "actions": [{"type": "PRODUCE", "city": city_id, "item": "Bote"}]},
                            ),
                            timeout=2.0,
                        )
                        self.assertEqual(r2.status_code, 200, r2.text)
                        self.assertEqual(r2.json()["v"]["cities"][city_id]["build"], "Bote")
                        self.assertFalse(step_task.done(), "AI step should still be awaiting release")

                        ai_release.set()
                        after_b = await asyncio.wait_for(step_task, timeout=30.0)
                        self.assertEqual(after_b.status_code, 200, after_b.text)
                        self.assertEqual(after_b.json()["v"]["cities"][city_id]["build"], "Bote")
                        self.assertEqual(verify("inflight_manage"), after_b.json()["n"])

        asyncio.run(scenario())

    def test_start_menu_defaults_and_music_controls(self):
        with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
            html = client.get("/").text
        self.assertRegex(html, r'<input[^>]*id="culture-victory"[^>]*checked')
        self.assertRegex(html, r'<input[^>]*id="disease-mode"[^>]*checked')
        self.assertRegex(html, r'<input[^>]*id="music-enabled"[^>]*checked')
        self.assertIn('id="music-toggle"', html)

    def test_save_export_import_history_and_continue(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(app, "DB", Path(tmp) / "save.db"):
                with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                    created = client.post("/new?mode=human&seed=19&player=A&difficulty=serf&culture_victory=true&disease=true")
                    self.assertEqual(created.status_code, 200, created.text)
                    game = created.json()["game"]

                    # Export -> Import roundtrip must preserve world state without loss.
                    exported = client.get(f"/api/save/export?game={game}")
                    self.assertEqual(exported.status_code, 200, exported.text)
                    bundle = exported.json()
                    self.assertEqual(bundle["format"], "meridian-antike-save-v1")
                    self.assertEqual(bundle["round"], 1)
                    self.assertIn("cities", bundle["summary"])

                    bad = client.post("/api/save/import", json={"format": "wrong"})
                    self.assertEqual(bad.status_code, 422)

                    imported = client.post("/api/save/import", json=bundle)
                    self.assertEqual(imported.status_code, 200, imported.text)
                    imp_frame = imported.json()
                    self.assertNotEqual(imp_frame["game"], game)
                    self.assertEqual(imp_frame["round"], 1)
                    self.assertEqual(
                        set(imp_frame["v"]["cities"].keys()),
                        set(created.json()["v"]["cities"].keys()),
                    )
                    self.assertEqual(
                        set(imp_frame["v"]["units"].keys()),
                        set(created.json()["v"]["units"].keys()),
                    )

                    # History API returns deterministic timeline with per-civ stats and ownership.
                    history = client.get(f"/api/history?game={game}")
                    self.assertEqual(history.status_code, 200, history.text)
                    hdata = history.json()
                    self.assertGreaterEqual(len(hdata["timeline"]), 1)
                    self.assertIn("A", hdata["timeline"][0]["civs"])
                    self.assertEqual(len(hdata["timeline"][0]["owners"]), len(hdata["tiles"]))

                    # Simulate a won game at frame 0, then call /api/continue ("Nur noch eine Runde...") and verify replay.
                    won_game = "won_continue_test"
                    _, mode, world, _ = app.load(game)
                    world["winner"] = "A"
                    world["victory_reason"] = "Kultur"
                    app.save(won_game, 0, mode, world, {"actor": "A", "source": "Test", "actions": []})
                    cont = client.post("/api/continue", json={"game": won_game})
                    self.assertEqual(cont.status_code, 200, cont.text)
                    cont_frame = cont.json()
                    self.assertIsNone(cont_frame["winner"])
                    self.assertIsNone(cont_frame["victoryReason"])
                    self.assertEqual(verify(won_game), cont_frame["n"])
                    self.assertTrue(app.load(won_game)[2].get("sandbox_continue"))

    def test_regular_game_has_no_round_60_limit_and_optional_max_rounds(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.object(app, "DB", Path(tmp) / "nolimit.db"):
                with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                    created = client.post("/new?mode=arena&seed=19&map_size=small&difficulty=serf")
                    self.assertEqual(created.status_code, 200, created.text)
                    game_id = created.json()["game"]
                    _, mode, world, _ = app.load(game_id)
                    self.assertNotIn("max_rounds", world)
                    # Advance a regular game starting at round 60 through all 4 realms.
                    world["round"] = 60
                    world["active"] = "A"
                    app.save("round60_open", 0, mode, world, {})
                    cur = world
                    for i in range(1, 5):
                        actor = cur["active"]
                        cur = ActionValidator.run(cur, actor, [END])
                        app.save("round60_open", i, mode, cur, dict(actor=actor, actions=[END]))
                    self.assertIsNone(cur["winner"])
                    self.assertEqual(cur["round"], 61)
                    self.assertEqual(verify("round60_open"), 4)

                    # Invalid max_rounds is rejected cleanly.
                    bad = client.post("/new?mode=arena&seed=19&max_rounds=0")
                    self.assertEqual(bad.status_code, 400)

                    # Explicit optional max_rounds=2 ends with Remis after round 2.
                    capped = client.post("/new?mode=arena&seed=19&map_size=small&max_rounds=2")
                    self.assertEqual(capped.status_code, 200, capped.text)
                    capped_id = capped.json()["game"]
                    _, c_mode, c_world, _ = app.load(capped_id)
                    self.assertEqual(c_world["max_rounds"], 2)
                    for i in range(1, 9):
                        actor = c_world["active"]
                        c_world = ActionValidator.run(c_world, actor, [END])
                        app.save(capped_id, i, c_mode, c_world, dict(actor=actor, actions=[END]))
                    self.assertEqual(c_world["winner"], "Remis")
                    self.assertEqual(verify(capped_id), 8)

    def test_hex_opening_benchmark(self):
        from balance import expansion_benchmark
        for c, unit_round, signal_round in (("A",10,34), ("B",10,40), ("C",11,33)):
            with self.subTest(realm=c):
                self.assertEqual(expansion_benchmark(c), {
                    "tech":8, "building":9, "unit":unit_round,
                    "winner":c, "round":signal_round,
                })
