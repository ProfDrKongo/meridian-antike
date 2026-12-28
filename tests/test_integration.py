import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

import app
from ai.ollama.client import PROFILES, decide_actions, snapshots
from audit import verify
from engine.game import ActionValidator, new, new_hex, spawn
from rules.antike import SPECIAL
from rules.catalog import END


class Integration(unittest.IsolatedAsyncioTestCase):
    async def test_build_through_numbered_retry(self):
        for factory in (new, new_hex):
            world = factory(19)
            for civ in world["civs"]:
                with self.subTest(factory=factory.__name__, civ=civ):
                    await self.check_numbered_build_retry(deepcopy(world), civ)
                world = ActionValidator.run(world, civ, [END])

    async def check_numbered_build_retry(self, w, c):
        perk = SPECIAL[c]
        w["civs"][c]["tech"] = ["Bogen", perk["tech"]]
        calls = []

        def answer(request):
            data = json.loads(request.content)
            calls.append(data)
            system = data["messages"][0]["content"]
            self.assertIn(perk["building"], system)
            self.assertIn(PROFILES[c]["leader"], system)
            if len(calls) == 1:
                plan = {}
            else:
                self.assertIn("Nummer", system)
                options = json.loads(data["messages"][1]["content"])["options"]
                index = next(i for i, item in enumerate(options) if perk["building"] in item)
                plan = dict(reason="Stadt ausbauen", option=index)
            return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(plan))))

        async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
            after, event = await decide_actions(w, client)
        self.assertEqual(event["source"], "Ollama")
        self.assertEqual(event["actions"][-1], END)
        key = event["actions"][0]["city"]
        self.assertEqual(after["cities"][key]["build"], perk["building"])

    def test_retry_budget(self):
        moves = [dict(type="MOVE", unit=str(i), to=1) for i in range(285)]
        options, first, retry = snapshots(dict(round=17, options=[END] + moves))
        self.assertLessEqual(max(len(first.encode()), len(retry.encode())), 12000)
        self.assertEqual(options[0], END)
        self.assertEqual(json.loads(first)["options"], options)
        self.assertEqual(len(json.loads(retry)["options"]), len(options))

    def test_pre_02_save_and_audit(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            w = new(19)
            # Reconstruct a pre-worker save with the historical serials.
            for c, faction in w["civs"].items():
                del w["units"][c + "3"]
                faction["serial"] = 2
            spawn(w, "A", 29, "Siedler")
            for t in w["cities"].values():
                t.pop("buildings")
            app.save("legacy", 0, "human", w, {})
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                r = client.post("/step?game=legacy&n=0", json=[dict(type="FOUND_CITY",unit="A3")])
                self.assertEqual(r.status_code, 200)
                self.assertIn("Wagenbau", r.json()["tech"])
                self.assertNotIn("Mechanik", r.json()["tech"])
            _, _, past, event = app.load("legacy")
            past["cities"]["29"].pop("buildings")
            app.save("archive", 0, "human", w, {})
            app.save("archive", 1, "human", past, event)
            self.assertEqual(verify("archive"), 1)
