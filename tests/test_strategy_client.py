import asyncio
import json
import tempfile
from contextlib import closing
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

import httpx

import app
from ai.ollama import client as ai
from audit import verify
from engine.game import new_hex, ActionValidator
from rules.catalog import END


def reply(mode="RESEARCH", target=None, reason="Wissen"):
    content = json.dumps(dict(reason=reason, mode=mode, target=target))
    return httpx.Response(200, json=dict(done=True, message=dict(content=content)))


class StrategyClient(unittest.IsolatedAsyncioTestCase):
    async def test_budget_retry_and_compact_report(self):
        requests = []

        def handler(req):
            requests.append(json.loads(req.content))
            return reply(reason="x"*121) if len(requests)==1 else reply()

        with patch.dict("os.environ", {"KEEP_ALIVE":"-1"}):
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                world, event = await ai.decide(new_hex(19), client, model_name="plain")
        self.assertEqual(event["source"], "Ollama")
        self.assertEqual([r["options"]["num_predict"] for r in requests], [96,64])
        self.assertTrue(all(r["options"]["num_ctx"] == ai.STRATEGY_CTX for r in requests))
        self.assertEqual(requests[0]["keep_alive"], -1)
        self.assertEqual(requests[0]["format"], ai.STRATEGY_SCHEMA)
        self.assertIn(ai.PROFILES["A"]["leader"], requests[0]["messages"][0]["content"])
        report = requests[0]["messages"][1]["content"]
        self.assertLess(len(report.encode()), 1024)
        self.assertEqual(set(json.loads(report)), {
            "me","round","economy","cities_summary","neighbors","in_war","available_modes"})
        self.assertLessEqual(len(requests[1]["messages"][-1]["content"]), 120)
        self.assertEqual(world["plans"]["A"],event["strategy"])
        self.assertEqual(event["strategy"]["expires_turn"], 1+ai.PLAN_ROUNDS)

    async def test_research_target_retry_and_queue(self):
        world = new_hex(19)
        answers = iter(["Unbekannt", "Belagerung"])
        def handler(request):
            self.assertIn("Belagerung", json.loads(request.content)["messages"][0]["content"])
            return reply(target=next(answers))

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            after, event = await ai.decide(world, client)
        self.assertEqual(len(event["attempts"]), 2)
        ai.check(dict(reason=event["reason"], actions=event["actions"]))
        self.assertIn(dict(type="RESEARCH_TARGET", tech="Belagerung"), event["actions"])
        self.assertEqual(after["civs"]["A"]["goal"], "Maurer")
        self.assertEqual(after["civs"]["A"]["research_target"], "Belagerung")
        for side in "BCD":
            after = ActionValidator.run(after, side, [END])
        _, routine = await ai.decide(after)
        self.assertEqual(routine["source"], "Engine-Routine")
        self.assertFalse(any(a["type"].startswith("RESEARCH") for a in routine["actions"]))

    async def test_guard_and_fallback(self):
        requests = []

        def handler(req):
            requests.append(json.loads(req.content))
            return reply(mode="UNSUPPORTED")

        world = new_hex(19)
        with patch.object(ai,"THINKING_NUM_PREDICT",None):
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                after, event = await ai.decide(world,client,model_name="deepseek-r1:8b")
        self.assertEqual(len(requests),2)
        self.assertTrue(all("num_predict" not in p["options"] for p in requests))
        self.assertEqual(event["source"], "Fallback")
        self.assertEqual(after, ActionValidator.run(world,"A",[END]))
        self.assertEqual(event["actions"],[END])

    async def test_thinking_limit_and_warmup(self):
        requests = []
        def handler(req):
            requests.append((req.url.path, json.loads(req.content)))
            return reply()
        with patch.object(ai, "THINKING_NUM_PREDICT", 512), patch.dict("os.environ", {"KEEP_ALIVE":"20m"}):
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                await ai.prewarm(client, "qwen3:8b")
                await ai.decide(new_hex(19), client, model_name="qwen3:8b")
        self.assertEqual([path for path, _ in requests], ["/api/generate", "/api/chat"])
        self.assertEqual(requests[1][1]["options"]["num_predict"],512)
        self.assertTrue(all(r["keep_alive"]=="20m" for _,r in requests))

    async def test_timeout_retry(self):
        async def handler(req):
            await asyncio.sleep(.2)
            return reply()
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            _, event = await ai.decide(new_hex(21),client,timeout=.01)
        self.assertEqual([a["error_kind"] for a in event["attempts"]], ["timeout","timeout"])

    async def test_no_http_session_for_routine(self):
        world = new_hex(19)
        world["plans"] = {"A":dict(mode="RESEARCH",target="Archiv",expires_turn=4)}
        with patch.object(ai.httpx,"AsyncClient",side_effect=AssertionError("HTTP")):
            after,event = await ai.decide(world)
        self.assertEqual(event["source"], "Engine-Routine")
        self.assertEqual(event["attempts"], [])
        self.assertEqual(after["plans"],world["plans"])

    async def test_two_full_games_and_replay(self):
        async def play(game):
            world = new_hex(19,human_player=None)
            app.save(game,0,"arena",world,{})
            calls = []
            def handler(request):
                calls.append(json.loads(request.content))
                return reply("RESEARCH", None if "Archiv" in world["civs"][actor]["tech"] else "Archiv")
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                i = 0
                while not world["winner"]:
                    i += 1
                    self.assertLessEqual(i,180)
                    actor = world["active"]
                    world, event = await ai.decide(world, client)
                    event["actor"] = actor
                    app.save(game,i,"arena",world,event)
            self.assertLess(len(calls),i)
            self.assertEqual(verify(game),i)
            return world, calls

        with tempfile.TemporaryDirectory() as tmp, patch.object(app,"DB",Path(tmp)/"test.db"):
            first = await play("first")
            second = await play("second")
            self.assertEqual(first,second)
            _,_,saved,_ = app.load("second",1)
            saved["plans"]["A"]["expires_turn"] += 1
            with closing(app.sqlite3.connect(app.DB)) as db, db:
                db.execute("UPDATE frames SET state=? WHERE game=? AND n=1", (json.dumps(saved),"second"))
            with self.assertRaisesRegex(ValueError,"Abweichung"):
                verify("second")


class StrategyAPI(unittest.TestCase):
    def test_persistent_routine_across_server_sessions(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app,"DB",Path(tmp)/"arena.db"):
            with TestClient(app.app, headers={"X-Meridian":"1"}) as api:
                game = api.post("/new?mode=arena").json()["game"]
                world = app.load(game, 0)[2]
                civs = set(world["civs"])
                self.assertEqual(civs, {"A", "B", "C", "D"})
                planned = set()
                def idle_reply(url, **kwargs):
                    response = reply("IDLE")
                    response.request = httpx.Request("POST", url)
                    return response

                with patch.object(ai.httpx.AsyncClient, "post", side_effect=idle_reply) as post:
                    for i in range(len(civs)):
                        actor = world["active"]
                        response = api.post(f"/step?game={game}&n={i}", json=[])
                        self.assertEqual(response.status_code, 200)
                        event = response.json()["event"]
                        self.assertEqual(event["actor"], actor)
                        self.assertEqual(event["source"], "Ollama")
                        planned.add(actor)
                        world = app.load(game, i + 1)[2]
                        self.assertEqual(world["plans"][actor], event["strategy"])
                self.assertEqual(planned, civs)
                self.assertEqual(post.await_count, len(civs))
                self.assertEqual(world["active"], "A")

            with TestClient(app.app, headers={"X-Meridian":"1"}) as api:
                with patch.object(ai.httpx, "AsyncClient", side_effect=AssertionError("HTTP")) as http_client:
                    response = api.post(f"/step?game={game}&n={len(civs)}", json=[])
                http_client.assert_not_called()
                self.assertEqual(response.status_code, 200)
                event = response.json()["event"]
                self.assertEqual(event["actor"], "A")
                self.assertEqual(event["source"], "Engine-Routine")
                self.assertEqual(event["attempts"], [])
                self.assertEqual(event["strategy"], app.load(game, 1)[2]["plans"]["A"])
                self.assertEqual(verify(game), len(civs) + 1)
