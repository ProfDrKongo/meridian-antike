import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

import app
from ai.ollama import client as ollama_client
from ai.ollama.client import diplomacy_chat
from engine.game import (
    ActionValidator, _destinations, diplomacy_pair_key, new_hex, neighbors,
    passable, register_diplomacy_contacts,
)
from rules.catalog import END


def contacted_world():
    world = new_hex(19)
    world["player"] = "A"
    world["civs"]["A"]["known"].append("B")
    world["diplomacy"][diplomacy_pair_key("A", "B")].update(
        met=True, met_round=world["round"]
    )
    return world


class OfflineOllama:
    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return None

    async def post(self, url, **kwargs):
        raise httpx.ConnectError("Ollama offline", request=httpx.Request("POST", url))


class StubResponse:
    def __init__(self, content):
        self.content = content

    def raise_for_status(self):
        return None

    def json(self):
        return {
            "done": True,
            "done_reason": "stop",
            "message": {"content": json.dumps(self.content)},
        }


class StubClient:
    def __init__(self, answer):
        self.answer = answer

    async def post(self, *_args, **_kwargs):
        return StubResponse(self.answer)


class DiplomacyTransport(unittest.IsolatedAsyncioTestCase):
    def test_base_url(self):
        resolve = ollama_client.transport.host
        self.assertEqual(resolve("localmodel"), "http://localmodel:11434")
        self.assertEqual(resolve("0.0.0.0:11434"), "http://127.0.0.1:11434")
        self.assertEqual(resolve("https://models.example/api/"), "https://models.example")

    async def test_compact_request_and_warmup(self):
        requests = []
        def handler(req):
            requests.append((req.url.path, json.loads(req.content)))
            return httpx.Response(200, json=StubResponse({"reply":"Willkommen."}).json())

        history = [dict(role="user", content=str(i) + "x"*300) for i in range(10)]
        with patch.dict("os.environ", {"KEEP_ALIVE":"20m"}):
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                await ollama_client.prewarm(client, context=ollama_client.transport.CTX)
                await diplomacy_chat(contacted_world(), "A", "B", "Hallo", history, client)
        (warm_path, warm), (chat_path, chat) = requests
        self.assertEqual((warm_path,chat_path), ("/api/generate","/api/chat"))
        self.assertEqual(warm["options"], {"num_ctx":2048, "num_predict":1})
        self.assertEqual(chat["options"]["num_ctx"], 2048)
        self.assertEqual(chat["options"]["num_predict"], 128)
        self.assertEqual((warm["keep_alive"],chat["keep_alive"]), ("20m","20m"))
        self.assertEqual([m["content"][0] for m in chat["messages"][1:-1]], list("6789"))
        self.assertTrue(all(len(m["content"]) <= 200 for m in chat["messages"][1:-1]))
        self.assertEqual(chat["messages"][-1]["content"], "Hallo")

    async def test_warmup_and_chat_keep_loaded_strategy_context(self):
        calls = []
        def handler(req):
            if req.url.path == "/api/ps":
                return httpx.Response(200, json={"models":[dict(name="qwen2.5:7b",context_length=4096)]})
            calls.append(json.loads(req.content)["options"])
            return httpx.Response(200, json=StubResponse({"reply":"Willkommen."}).json())

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            await ollama_client.prewarm(client, "qwen2.5:7b", context=None)
            await diplomacy_chat(contacted_world(), "A", "B", "Hallo", client=client,
                                 model_name="qwen2.5:7b", reuse=True)
            self.assertEqual(await ollama_client.transport.resident_context(client,"other"), 2048)
        self.assertEqual([(o["num_ctx"],o["num_predict"]) for o in calls], [(4096,1),(4096,128)])

    async def test_player_passes_waiting_ai(self):
        limit = ollama_client.transport.PriorityLimit(1)
        order = []

        async def handler(req):
            payload = json.loads(req.content)
            if "relation_delta" in payload["format"]["properties"]:
                order.append("chat")
                answer = dict(reply="Willkommen.")
            else:
                order.append("turn")
                answer = dict(reason="Wissen",mode="RESEARCH",target=None)
            return httpx.Response(200, json=StubResponse(answer).json())

        with patch.object(ollama_client, "LIMIT", limit):
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                async with ollama_client.transport.slot(limit):
                    turn = asyncio.create_task(ollama_client.decide(contacted_world(), client))
                    await asyncio.sleep(0)
                    chat = asyncio.create_task(diplomacy_chat(contacted_world(), "A", "B", "Hallo", client=client))
                    await asyncio.sleep(0)
                    self.assertEqual((len(limit.background),len(limit.direct)), (1,1))
                await asyncio.gather(turn,chat)
        self.assertEqual(order, ["chat","turn"])

    async def test_cancelled_handoff_releases_slot(self):
        limit = ollama_client.transport.PriorityLimit(1)
        await limit.acquire()
        waiter = asyncio.create_task(limit.acquire(direct=True))
        await asyncio.sleep(0)
        limit.release()
        waiter.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await waiter
        self.assertEqual(limit.free, 1)

    async def test_timeout_and_gateway_retry(self):
        for error in ("timeout", 502, 503, 504):
            calls = []
            def handler(request):
                calls.append(request)
                if len(calls) == 1:
                    if error == "timeout":
                        raise httpx.ReadTimeout("slow")
                    return httpx.Response(int(error))
                return httpx.Response(200, json=StubResponse({"reply":"Willkommen."}).json())

            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                result = await diplomacy_chat(contacted_world(), "A", "B", "Hallo", client=client)
            self.assertFalse(result["fallback"])
            self.assertEqual(result["attempts"], 2)
            self.assertEqual(len(calls), 2)
            self.assertEqual(calls[0].content, calls[1].content)
            self.assertIn("keep_alive", json.loads(calls[0].content))
            self.assertEqual(calls[0].extensions["timeout"]["connect"], ollama_client.transport.CONNECT)

    async def test_diagnostics(self):
        for status, data, code, count in (
            (404, {"error":"model not found"}, "model_missing", 1),
            (400, {}, "http_400", 1), (500, {}, "http_500", 1), (503, {}, "http_503", 2),
            (200, {"done":True,"message":{"content":""}}, "empty", 1),
            (200, {"done":True,"done_reason":"length"}, "length", 1),
            (200, {"done":True,"message":{"content":"bad json"}}, "invalid_response", 1),
        ):
            with self.subTest(code=code):
                handler = httpx.MockTransport(lambda req: httpx.Response(status, json=data))
                async with httpx.AsyncClient(transport=handler) as client:
                    result = await diplomacy_chat(contacted_world(), "A", "B", "Hallo", client=client)
                self.assertEqual((result["error_code"],result["attempts"]), (code,count))

    async def test_chat_waits_for_ai_without_spending_read_budget(self):
        started = asyncio.Event()
        order = []

        async def handler(request):
            if "relation_delta" not in json.loads(request.content)["format"]["properties"]:
                started.set()
                order.append("turn")
                await asyncio.sleep(.08)
                order.append("finished")
                return httpx.Response(200, json=StubResponse(dict(reason="Wissen",mode="RESEARCH",target=None)).json())
            order.append("chat")
            return httpx.Response(200, json=StubResponse({"reply":"Willkommen."}).json())

        with patch.object(ollama_client, "LIMIT", asyncio.Semaphore(1)):
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                world = contacted_world()
                turn = asyncio.create_task(ollama_client.decide(world,client))
                await asyncio.wait_for(started.wait(), 2)
                result = await diplomacy_chat(world, "A", "B", "Hallo", client=client, timeout=.03)
                await turn
        self.assertEqual(order, ["turn","finished","chat"])
        self.assertGreater(result["queue_ms"], 30)
        self.assertFalse(result["fallback"])

    async def test_warmup_coalesces_and_caches(self):
        with patch.object(ollama_client, "_warm_cache", {}), patch.object(ollama_client, "prewarm") as warm:
            await asyncio.gather(*(ollama_client.diplomacy_ready("test") for _ in range(3)))
            await ollama_client.diplomacy_ready("test")
            warm.assert_awaited_once()
            ollama_client._warm_cache["test"] = 0
            await ollama_client.diplomacy_ready("test")
            self.assertEqual(warm.await_count, 2)


class DiplomacyChatTests(unittest.TestCase):
    def test_chat_api_returns_a_fallback_when_ollama_is_offline(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "games.db"
        ):
            world = contacted_world()
            app.save("chat-fallback", 0, "human", world, {})
            before = json.dumps(app.load("chat-fallback")[2], sort_keys=True)
            with patch.object(ollama_client.httpx, "AsyncClient", return_value=OfflineOllama()):
                with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                    response = client.post("/api/diplomacy/chat", json={
                        "game": "chat-fallback",
                        "other_civ": "B",
                        "message": "Wie steht Persien zur aktuellen Lage?",
                        "history": [],
                    })
            self.assertEqual(response.status_code, 200)
            body = response.json()
            self.assertTrue(body["fallback"])
            self.assertEqual(body["error_code"], "offline")
            self.assertEqual(body["attempts"], 1)
            self.assertIn("Verbindung", body["diagnosis"])
            self.assertGreaterEqual(body["elapsed_ms"], 0)
            self.assertEqual(body["relation_delta"], 0)
            self.assertIsNone(body["triggered_action"])
            self.assertIsNone(body["demand_text"])
            self.assertTrue(body["reply"])
            self.assertEqual(json.dumps(app.load("chat-fallback")[2], sort_keys=True), before)

    def test_relation_delta_is_clamped_and_does_not_mutate_world(self):
        world = contacted_world()
        for delta, expected in ((99, 10), (-99, -20)):
            answer = {
                "reply": "Wir werden die Lage beraten.",
                "relation_delta": delta,
                "triggered_action": None,
                "demand_text": None,
            }
            result = asyncio.run(diplomacy_chat(
                world, "A", "B", "Euer Vorschlag?", client=StubClient(answer)
            ))
            self.assertEqual(result["relation_delta"], expected)
            self.assertIsNone(result["triggered_action"])
            self.assertEqual(world["diplomacy"][diplomacy_pair_key("A", "B")]["relation"], 0)

    def test_insult_in_chat_reduces_relation_and_can_declare_war(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "games.db"
        ):
            world = contacted_world()
            app.save("chat-war", 0, "human", world, {})
            with patch.object(ollama_client.httpx, "AsyncClient", return_value=OfflineOllama()):
                with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                    response = client.post("/api/diplomacy/chat", json={
                        "game": "chat-war",
                        "other_civ": "B",
                        "message": "Ihr seid feige Narren, wir werden euch vernichten!",
                        "history": [],
                    })
            self.assertEqual(response.status_code, 200)
            body = response.json()
            self.assertLessEqual(body["relation_delta"], -15)
            self.assertEqual(body["triggered_action"], "DECLARE_WAR")
            self.assertEqual(body["applied_action"], "DECLARE_WAR")
            self.assertIsNotNone(body["state"])
            idx, _, updated, _ = app.load("chat-war")
            self.assertEqual(idx, 1)
            self.assertIn("AB", updated["wars"])
            self.assertEqual(updated["diplomacy"][diplomacy_pair_key("A", "B")]["status"], "WAR")
            self.assertLess(updated["diplomacy"][diplomacy_pair_key("A", "B")]["relation"], 0)
            self.assertEqual(json.loads(json.dumps(updated)), updated)

    def test_respond_endpoint_accept_and_decline_tribute_with_war_escalation(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "games.db"
        ):
            # Case 1: Accept tribute transfers gold and improves relation
            world = contacted_world()
            world["civs"]["A"]["gold"] = 10
            world["civs"]["B"]["gold"] = 5
            world["diplomacy"]["A|B"]["tribute_due"] = 3
            app.save("chat-tribute-ok", 0, "human", world, {})
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                res = client.post("/api/diplomacy/respond", json={
                    "game": "chat-tribute-ok",
                    "other_civ": "B",
                    "action": "DEMAND_TRIBUTE",
                    "accept": True,
                })
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json()["outcome"], "ACCEPTED")
            _, _, accepted_world, _ = app.load("chat-tribute-ok")
            self.assertEqual(accepted_world["civs"]["A"]["gold"], 7)
            self.assertEqual(accepted_world["civs"]["B"]["gold"], 8)
            self.assertGreater(accepted_world["diplomacy"][diplomacy_pair_key("A", "B")]["relation"], 0)

            # Case 2: Decline tribute with hostile ruler lowers relation and triggers war
            hostile = contacted_world()
            hostile["diplomacy"][diplomacy_pair_key("A", "B")]["relation"] = -20
            hostile["diplomacy"]["A|B"]["tribute_due"] = 3
            app.save("chat-tribute-no", 0, "human", hostile, {})
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                res = client.post("/api/diplomacy/respond", json={
                    "game": "chat-tribute-no",
                    "other_civ": "B",
                    "action": "DEMAND_TRIBUTE",
                    "accept": False,
                })
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertEqual(body["outcome"], "DECLARE_WAR")
            self.assertEqual(body["triggered_action"], "DECLARE_WAR")
            _, _, war_world, _ = app.load("chat-tribute-no")
            self.assertIn("AB", war_world["wars"])
            self.assertEqual(war_world["diplomacy"][diplomacy_pair_key("A", "B")]["status"], "WAR")

    def test_engine_relation_is_clamped_and_json_replay_is_deterministic(self):
        world = contacted_world()
        key = diplomacy_pair_key("A", "B")
        world["diplomacy"][key]["relation"] = 99
        greet = {"type": "GREET", "other": "B"}
        greeted = ActionValidator.run(world, "A", [greet, END])
        self.assertEqual(greeted["diplomacy"][key]["relation"], 100)
        self.assertEqual(json.loads(json.dumps(greeted)), greeted)

        war_world = contacted_world()
        war_world["diplomacy"][key]["relation"] = -100
        declaration = {"type": "DECLARE_WAR", "other": "B"}
        declared = ActionValidator.run(war_world, "A", [declaration], complete=False)
        self.assertEqual(declared["diplomacy"][key]["relation"], -100)
        self.assertEqual(declared["diplomacy"][key]["status"], "WAR")
        self.assertEqual(
            declared,
            ActionValidator.run(war_world, "A", [declaration], complete=False),
        )

    def test_contact_and_inbound_request_queues_are_fifo_and_json_safe(self):
        world = new_hex(19)
        world["player"] = "A"
        world["civs"]["A"]["known"].append("B")
        world["civs"]["B"]["known"].append("A")
        register_diplomacy_contacts(world, "A")
        self.assertEqual(world["diplomacy_queue"][0]["type"], "FIRST_CONTACT")
        self.assertEqual(world["diplomacy_queue"][0]["other_civ"], "B")

        world["active"] = "B"
        offered = ActionValidator.run(
            world, "B", [{"type": "DIPLOMACY", "other": "A", "mode": "TRADE"}],
            complete=False,
        )
        self.assertEqual(
            [event["type"] for event in offered["diplomacy_queue"]],
            ["FIRST_CONTACT", "INBOUND_REQUEST"],
        )
        self.assertEqual(json.loads(json.dumps(offered)), offered)

    def test_open_borders_legally_unlock_enemy_territory_movement(self):
        world = contacted_world()
        occupied = {unit["p"] for unit in world["units"].values()}
        border = next(
            cell for cell in neighbors(world, world["cities"]["47"]["p"])
            if passable(world, cell) and cell not in occupied
        )
        start = next(
            cell for cell in neighbors(world, border)
            if passable(world, cell) and cell not in occupied and cell != world["cities"]["47"]["p"]
        )
        world["units"]["A1"]["p"] = start
        occupied.discard(world["units"]["A1"]["p"])
        occupied = {unit["p"] for unit_id, unit in world["units"].items() if unit_id != "A1"}
        self.assertNotIn(border, _destinations(world, "A", world["units"]["A1"], occupied))

        opened = ActionValidator.run(
            world, "A", [{"type": "OPEN_BORDERS", "other": "B"}], complete=False
        )
        self.assertTrue(opened["diplomacy"][diplomacy_pair_key("A", "B")]["open_borders"])
        self.assertIn(border, _destinations(opened, "A", opened["units"]["A1"], occupied))

    def test_chat_input_enter_is_excluded_from_global_end_turn_handler(self):
        root = Path(__file__).resolve().parents[1]
        source = (root / "ui" / "game.js").read_text(encoding="utf-8")
        html = (root / "ui" / "index.html").read_text(encoding="utf-8")
        handlers = source.split("document.addEventListener('keydown', event => {")[1:]
        handler, = [part.split("}, true)", 1)[0] for part in handlers
                    if "handlePrimaryTurnAction()" in part.split("}, true)", 1)[0]]
        self.assertIn("event.key !== 'Enter'", handler)
        self.assertIn("target.closest(", handler)
        self.assertRegex(handler, r"input,\s*textarea,\s*select")
        trigger = "handlePrimaryTurnAction()"
        self.assertLess(handler.index("target.closest("), handler.index(trigger))
        self.assertIn('id="diplomacy-chat-input"', html)
        self.assertIn("$('diplomacy-chat-form').addEventListener('submit'", source)

    def test_chat_api_allows_chat_before_first_contact(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "games.db"
        ):
            world = new_hex(19)
            world["player"] = "A"
            self.assertFalse(world["diplomacy"][diplomacy_pair_key("A", "B")]["met"])
            app.save("chat-unmet", 0, "human", world, {})
            with patch.object(ollama_client.httpx, "AsyncClient", return_value=OfflineOllama()):
                with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                    response = client.post("/api/diplomacy/chat", json={
                        "game": "chat-unmet",
                        "other_civ": "B",
                        "message": "Grüße an den Schah von Susa!",
                        "history": [],
                    })
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json()["reply"])

    def test_moving_near_foreign_city_sets_met_immediately(self):
        world = new_hex(19)
        world["player"] = "A"
        susa = world["cities"]["47"]["p"]
        occupied = {u["p"] for u in world["units"].values()}
        border_cell = next(
            p for p in neighbors(world, susa) if passable(world, p) and p not in occupied
        )
        approach = next(
            p for p in neighbors(world, border_cell)
            if passable(world, p) and p not in occupied and p != susa
            and p not in neighbors(world, susa)
        )
        start = next(
            p for p in neighbors(world, approach)
            if passable(world, p) and p not in occupied and p != susa
            and p != border_cell and p not in neighbors(world, susa)
        )
        world["units"]["A1"]["p"] = start
        world["diplomacy"][diplomacy_pair_key("A", "B")]["met"] = False
        world["civs"]["A"]["known"] = []
        moved = ActionValidator.run(
            world, "A", [dict(type="MOVE", unit="A1", to=approach)], complete=False
        )
        self.assertTrue(moved["diplomacy"][diplomacy_pair_key("A", "B")]["met"])
        self.assertIn("B", moved["civs"]["A"]["known"])

    def test_all_diplomacy_actions_pass_turn_schema(self):
        from ai.ollama.client import check
        from rules.catalog import END
        for action_type in (
            "GREET", "GIFT", "OPEN_BORDERS", "TRADE_PACT",
            "MAKE_PEACE", "DECLARE_WAR", "FLATTER", "INSULT",
        ):
            check({"reason": "Diplomatie-Test", "actions": [{"type": action_type, "other": "B"}, END]})

    def test_direct_diplomacy_flatter_insult_trade_war_peace_and_audit(self):
        from audit import verify
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "games.db"
        ):
            world = new_hex(19)
            world["player"] = "A"
            world["civs"]["A"]["gold"] = 12
            world["civs"]["B"]["gold"] = 10
            app.save("diplo-live", 0, "human", world, {})
            key = diplomacy_pair_key("A", "B")

            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                # 1. Schmeicheln raises relation immediately (even before map contact)
                r1 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "FLATTER",
                })
                self.assertEqual(r1.status_code, 200)
                self.assertGreater(r1.json()["relation_delta"], 0)

                # 2. Second Schmeicheln in the same round backfires (-2)
                r2 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "FLATTER",
                })
                self.assertEqual(r2.status_code, 200)
                self.assertEqual(r2.json()["outcome"], "REBUFFED")
                self.assertLess(r2.json()["relation_delta"], 0)

                # 3. Gift transfers 3 Gold immediately and raises relation by +8
                r3 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "GIFT",
                })
                self.assertEqual(r3.status_code, 200)
                self.assertEqual(app.load("diplo-live")[2]["civs"]["A"]["gold"], 9)

                # 4. Open borders & Trade pact execute immediately (+3 Gold each)
                r4 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "OPEN_BORDERS",
                })
                self.assertEqual(r4.status_code, 200)
                self.assertTrue(app.load("diplo-live")[2]["diplomacy"][key]["open_borders"])

                r5 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "TRADE_PACT",
                })
                self.assertEqual(r5.status_code, 200)
                self.assertEqual(app.load("diplo-live")[2]["civs"]["A"]["gold"], 12)

                # 5. Repeated Insults revoke open borders, demand tribute, and escalate to war
                r6 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "INSULT",
                })
                self.assertEqual(r6.status_code, 200)
                self.assertFalse(app.load("diplo-live")[2]["diplomacy"][key]["open_borders"])
                client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "INSULT",
                })
                r8 = client.post("/api/diplomacy/action", json={
                    "game": "diplo-live", "other_civ": "B", "action": "INSULT",
                })
                self.assertEqual(r8.status_code, 200)
                self.assertEqual(app.load("diplo-live")[2]["diplomacy"][key]["status"], "WAR")

                # 6. Free-text flattery in chat works too
                with patch.object(ollama_client.httpx, "AsyncClient", return_value=OfflineOllama()):
                    r9 = client.post("/api/diplomacy/chat", json={
                        "game": "diplo-live",
                        "other_civ": "C",
                        "message": "Ruhm und Ehre für Euer großes, weises und prächtiges Reich!",
                        "history": [],
                    })
                self.assertEqual(r9.status_code, 200)
                self.assertGreater(r9.json()["relation_delta"], 0)

            # Every single direct action & chat frame passes audit.verify()!
            self.assertEqual(verify("diplo-live"), 9)

    def test_five_rulers_names_addressing_and_portraits(self):
        from engine.game import execute_diplomacy_interaction
        expected = {"A": "Echnaton", "B": "Xerxes", "C": "Sunzi", "D": "Salomon", "E": "K’inich Janaab’ Pakal"}
        for civ, leader in expected.items():
            self.assertEqual(ollama_client.PROFILES[civ]["leader"], leader)
        self.assertEqual(ollama_client.DYNASTIES, {
            "A": "ägyptisches Reich", "B": "Achämenidenreich",
            "C": "Han-Dynastie", "D": "Königreich Israel", "E": "Hof von Palenque",
        })

        # Engine, API profiles and UI modules share one ruler-name source.
        from engine.game import _RULER_NAMES
        self.assertEqual(_RULER_NAMES, expected)
        ui = Path(__file__).resolve().parent.parent / "ui"
        game_js = (ui / "game.js").read_text(encoding="utf-8")
        screens_js = (ui / "meridian_screens.js").read_text(encoding="utf-8")
        for leader in expected.values():
            self.assertIn(leader, game_js)
            self.assertIn(leader, screens_js)

        world = new_hex(19)
        _, result = execute_diplomacy_interaction(world, "A", "B", "FLATTER")
        self.assertIn("Xerxes", result["reply"])
        self.assertIn("Echnaton", result["reply"])

        fallback = ollama_client._diplomacy_fallback(world, "C", "D", message="Grüße!")
        reply = fallback["reply"]
        if not isinstance(reply, str):
            self.fail("Expected a text reply")
        self.assertIn("Salomon", reply)
        self.assertIn("Sunzi", reply)

        index_html = (Path(__file__).resolve().parent.parent / "ui" / "index.html").read_text(encoding="utf-8")
        for leader in expected.values():
            self.assertIn(leader, index_html)
        self.assertIn('id="start-leader-portrait"', index_html)
        self.assertIn('id="player-portrait"', index_html)

    def test_leader_portraits_are_size_bounded(self):
        ui = Path(__file__).resolve().parent.parent / "ui"
        screens = (ui / "meridian_screens.css").read_text(encoding="utf-8")
        style = (ui / "style.css").read_text(encoding="utf-8")
        index_html = (ui / "index.html").read_text(encoding="utf-8")

        start_rule = screens.split(".start-leader-card img,")[1].split("}")[0]
        self.assertIn("width: clamp(", start_rule)
        self.assertIn("height: clamp(", start_rule)
        self.assertIn("max-height: 160px", start_rule)
        self.assertIn("object-fit: cover", start_rule)
        self.assertIn("object-position: top center", start_rule)
        for attr in ('width="112" height="112"', 'width="52" height="52"', 'width="96" height="96"'):
            self.assertIn(attr, index_html)
        self.assertIn(".portrait.leader-portrait", style)
        self.assertIn(".diplomacy-modal-header .portrait { width: 96px; height: 96px", style)

    def test_chat_system_prompt_names_both_leaders(self):
        world = contacted_world()
        captured = {}

        class CapturingClient:
            async def post(self, _url, **kwargs):
                captured["messages"] = kwargs["json"]["messages"]
                return StubResponse({
                    "reply": "Ich, Xerxes, grüße Euch, Echnaton.",
                    "relation_delta": 0,
                    "triggered_action": None,
                    "demand_text": None,
                })

        result = asyncio.run(diplomacy_chat(
            world, "A", "B", "Seid gegrüßt!", client=CapturingClient()
        ))
        self.assertFalse(result["fallback"])
        prompt = captured["messages"][0]["content"]
        self.assertIn("Xerxes", prompt)
        self.assertIn("Echnaton", prompt)
        self.assertIn("Achämenidenreich", prompt)
        self.assertIn("ägyptisches Reich", prompt)


if __name__ == "__main__":
    unittest.main()
