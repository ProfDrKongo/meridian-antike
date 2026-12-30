import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
import app
from engine.game import new, legal, ActionValidator, spawn, city
from ai.state import StateSerializer
from ai.ollama import client as ollama_client
from ai.ollama.client import decide_actions, check, GUARD, SCHEMA
from rules.catalog import END

def run(w,*actions):
    return ActionValidator.run(w,w["active"],[*actions,END])

class Game(unittest.TestCase):
    def test_seed(self):
        self.assertEqual(new(19),new(19))
        self.assertEqual(run(new(19)),run(new(19)))

    def test_fog(self):
        w = new(7)
        snap = StateSerializer.snapshot(w,"A")
        w["tiles"][80]="unknown"
        w["civs"]["B"]["gold"]=1000
        spawn(w,"B",80,"Wache")
        self.assertEqual(snap,StateSerializer.snapshot(w,"A"))
        self.assertNotIn("seed",snap)
        self.assertFalse(snap["visibleEnemies"])

    def test_rollback(self):
        w = new(9)
        move = legal(w,"A")[1]
        with self.assertRaises(ValueError):
            run(w,move,move)
        self.assertEqual(w,new(9))
        with self.assertRaises(ValueError):
            run(w,dict(move,to=81))

    def test_production_costs_work_only(self):
        w = new(2)
        city(w,"A",30)
        w["civs"]["A"]["gold"]=0
        actions = [dict(type="PRODUCE",city=i,item="Siedler") for i in ("10","30")]
        for action in actions:
            self.assertIn(action, legal(w, "A"))
        queued = ActionValidator.run(w, "A", actions, complete=False)
        self.assertEqual(queued["civs"]["A"]["gold"], 0)
        self.assertEqual(queued["cities"]["10"]["build"], "Siedler")
        self.assertEqual(queued["cities"]["30"]["build"], "Siedler")

    def test_settle(self):
        w = new(1)
        spawn(w,"A",29,"Siedler")
        self.assertIn("29",run(w,dict(type="FOUND_CITY",unit="A4"))["cities"])

    def test_combat(self):
        w = new(1)
        w["wars"]=["AB"]
        a = dict(type="ATTACK",unit="A1",target="units:B1")
        with self.assertRaises(ValueError):
            run(w,a)
        w["units"]["B1"]["p"]=9
        self.assertEqual(run(w,a)["units"]["B1"]["hp"],4)

    def test_trade(self):
        w = new(1)
        w["units"]["B1"]["p"]=9
        a = dict(type="DIPLOMACY",mode="TRADE",other="B")
        v = run(w,a)
        self.assertEqual(run(v,dict(a,other="A"))["civs"]["A"]["gold"],v["civs"]["A"]["gold"]+3)

    def test_signal(self):
        w = new(2)
        w["civs"]["A"].update(science=85,tech=["Optik","Gilde"])
        self.assertEqual(run(w,dict(type="RESEARCH",tech="Signal"))["winner"],"A")

    def test_schema(self):
        GUARD.check_schema(SCHEMA)
        for a in legal(new(19),"A"):
            check(dict(reason="Test",actions=[a]))
        with self.assertRaises(ValueError):
            check(dict(reason="Test",actions=[dict(END,extra=True)]))

    def test_api(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(app,"DB",Path(tmp)/"test.db"):
            with TestClient(app.app,headers={"X-Meridian":"1"}) as client:
                frame = client.post("/new").json()
                url = "/step?n=0&game="+frame["game"]
                self.assertEqual(client.post(url+"&preview=true",json=[frame["v"]["options"][1]]).status_code,200)
                self.assertEqual(client.post(url,json=[]).json()["active"],"B")
                self.assertEqual(client.post(url,json=[]).status_code,409)
                self.assertEqual(client.get("/frame?n=0&game="+frame["game"]).json(),frame)

class Agent(unittest.IsolatedAsyncioTestCase):
    async def test_retry(self):
        seen = []
        def handler(req):
            seen.append(json.loads(req.content))
            if len(seen)==1:
                answer = dict(reason="Plan",actions=[dict(type="MOVE",unit="A1",to=80),END])
            else:
                answer = dict(reason="Plan",option=1)
            return httpx.Response(200,json=dict(done=True,message=dict(content=json.dumps(answer))))
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            w,event = await decide_actions(new(19),client)
        self.assertEqual(event["source"],"Ollama")
        self.assertEqual(
            [request["options"]["num_predict"] for request in seen],
            [512, 128],
        )
        self.assertIn("illegal",seen[1]["messages"][-1]["content"])
        self.assertEqual(seen[0]["format"],SCHEMA)
        retry_schema = seen[1]["format"]
        self.assertEqual(retry_schema["required"],["reason","option"])
        self.assertEqual(retry_schema["properties"]["option"]["enum"],
                         list(range(len(StateSerializer.snapshot(new(19),"A")["options"]))))
        retry_options = json.loads(seen[1]["messages"][-2]["content"])["options"]
        self.assertEqual(retry_options[0],f"0 | {json.dumps(END,separators=(',',':'))}")
        self.assertEqual(event["actions"],[StateSerializer.snapshot(new(19),"A")["options"][1],END])
        self.assertEqual(w["active"],"B")

    async def test_retry_rejects_option_outside_schema(self):
        calls = []
        def handler(req):
            calls.append(json.loads(req.content))
            answer = (dict(reason="Plan",actions=[]) if len(calls)==1
                      else dict(reason="Plan",option=10000))
            return httpx.Response(200,json=dict(done=True,message=dict(content=json.dumps(answer))))
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            w,event = await decide_actions(new(19),client)
        self.assertEqual(event["source"],"Fallback")
        self.assertIn("ValidationError",event["attempts"][1]["error"])
        self.assertEqual(w,run(new(19)))

    async def test_retry_end_turn_is_not_duplicated(self):
        calls = []
        def handler(req):
            calls.append(json.loads(req.content))
            answer = (dict(reason="Plan",actions=[]) if len(calls)==1
                      else dict(reason="Plan",option=0))
            return httpx.Response(200,json=dict(done=True,message=dict(content=json.dumps(answer))))
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            w,event = await decide_actions(new(19),client)
        self.assertEqual(event["actions"],[END])
        self.assertEqual(w,run(new(19)))

    async def test_invalid_and_timeout(self):
        async def handler(req):
            if calls:
                await asyncio.sleep(1)
            calls.append(1)
            return httpx.Response(200,json={"done":True,"message":{"content":"{"}})
        calls = []
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            w,e = await decide_actions(new(19),client,0.04)
        self.assertEqual(w,run(new(19)))
        self.assertEqual(e["source"],"Fallback")
        self.assertIn("Timeout",e["attempts"][1]["error"])
        self.assertEqual(e["attempts"][0]["error_kind"],"schema")
        self.assertEqual(e["attempts"][1]["error_kind"],"timeout")

    async def test_thinking_model_token_limit_guard_and_fallback(self):
        self.assertIsNone(ollama_client._num_predict("deepseek-r1:8b", 0))
        with patch.object(ollama_client, "THINKING_NUM_PREDICT", 2048):
            self.assertEqual(ollama_client._num_predict("deepseek-r1:8b", 0), 2048)

class Replay(unittest.TestCase):
    def test_draw_audit(self):
        from audit import verify
        with tempfile.TemporaryDirectory() as tmp,patch.object(app,"DB",Path(tmp)/"test.db"):
            w = new(19)
            app.save("x",0,"arena",w,{})
            for i in range(1,184):
                actor = w["active"]
                w = run(w)
                app.save("x",i,"arena",w,dict(actor=actor,actions=[END]))
            self.assertEqual(w["round"],62)
            self.assertIsNone(w["winner"])
            self.assertEqual(verify("x"),183)

            capped = new(19, max_rounds=60)
            app.save("capped",0,"arena",capped,{})
            for i in range(1,181):
                actor = capped["active"]
                capped = run(capped)
                app.save("capped",i,"arena",capped,dict(actor=actor,actions=[END]))
            self.assertEqual(capped["winner"],"Remis")
            self.assertEqual(verify("capped"),180)

    def test_capture(self):
        w = new(19)
        w["wars"]=["AB"]
        w["units"]["A1"]["p"]=15
        w["units"]["B1"]["p"]=7
        w["cities"]["16"]["hp"]=4
        v = run(w,dict(type="ATTACK",unit="A1",target="cities:16"))
        self.assertNotIn("B",v["civs"])
        self.assertEqual(v["active"],"C")
        self.assertEqual(v["cities"]["16"]["c"],"A")
