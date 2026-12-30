import asyncio
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx

import app
from audit import verify
from engine.game import ActionValidator, new_hex
from rules.catalog import END


class ForeignManagement(unittest.IsolatedAsyncioTestCase):
    async def test_empty_production_and_free_research_while_ai_thinks(self):
        world = new_hex(19, culture=True, disease=True)
        world["player"] = "A"
        city_id = next(k for k, city in world["cities"].items() if city["c"] == "A")
        world["cities"][city_id].update(build=None, queue=[], work=0)
        world["civs"]["A"].update(goal=None, science=2)
        started, release = asyncio.Event(), asyncio.Event()

        async def decide(snapshot, model_name=None):
            started.set()
            await release.wait()
            result = ActionValidator.run(snapshot, snapshot["active"], [END])
            return result, dict(source="KI", reason="Test", actions=[END])

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "saves/game.db"), \
                patch.object(app, "decide", side_effect=decide):
            app.save("foreign", 0, "human", world, {})
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app.app), base_url="http://testserver",
                headers={"X-Meridian": "1"},
            ) as client:
                frame = (await client.post("/step?game=foreign&n=0", json=[])).json()
                self.assertEqual(frame["active"], "B")
                self.assertIsNone(frame["v"]["cities"][city_id]["build"])
                self.assertIsNone(frame["v"]["economy"]["goal"])
                options = frame["v"]["adminOptions"]
                cards = frame["v"]["buildRecommendations"][city_id]
                self.assertEqual(len(cards), 2)
                build = dict(type="PRODUCE", city=city_id, item=cards[0]["id"])
                self.assertIn(build, options)
                research = next(a for a in options if a["type"] == "RESEARCH")
                orders = [dict(build, type="SET_PRODUCTION"), dict(research, type="SET_RESEARCH")]
                pending = asyncio.create_task(client.post("/step?game=foreign&n=1", json=[]))

                async def manage(actions):
                    return await asyncio.wait_for(client.post(
                        "/api/manage", json={"game": "foreign", "actions": actions}
                    ), 5)

                try:
                    await asyncio.wait_for(started.wait(), 5)
                    rejected = await manage([orders[0], dict(orders[1], tech="invalid")])
                    self.assertEqual(rejected.status_code, 422)
                    self.assertEqual(app.load("foreign")[0], 1)
                    response = None
                    for n, order in enumerate(orders, 2):
                        response = await manage([order])
                        self.assertEqual(response.status_code, 200, response.text)
                        self.assertEqual(response.json()["n"], n)
                        self.assertEqual(response.json()["active"], "B")
                    self.assertFalse(pending.done())
                    assert response is not None
                    data = response.json()["v"]
                    self.assertNotIn(city_id, data["buildRecommendations"])
                    self.assertEqual(data["economy"]["science"], frame["v"]["economy"]["science"])
                    self.assertEqual(data["economy"]["goal"], research["tech"])
                    self.assertEqual(data["cities"][city_id]["build"], build["item"])
                finally:
                    release.set()
                    result = await asyncio.wait_for(pending, 5)
                self.assertEqual(result.status_code, 200, result.text)
                data = result.json()["v"]
                self.assertEqual(data["economy"]["goal"], research["tech"])
                self.assertEqual(data["cities"][city_id]["build"], build["item"])
                self.assertEqual(verify("foreign"), 4)
