from copy import deepcopy
"""Economy plans must originate in model replies and pass the live validator."""
import json
import unittest

import httpx

from ai.ollama import client as ai
from ai.state import StateSerializer
from engine.game import ActionValidator, legal, new_hex, sight, spawn
from engine.strategy import needs_strategy
from rules.catalog import END


def worker_world():
    world = new_hex(19)
    world["units"]["A3"]["p"] = 54
    return world


async def decide(world, mode, target):
    def answer(request):
        reply = dict(reason="Wirtschaft", mode=mode, target=target)
        return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(reply))))

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        return await ai.decide(world, client)


class EconomyAI(unittest.IsolatedAsyncioTestCase):
    def test_fog_hides_deposits_roads_and_private_contracts(self):
        w = worker_world()
        self.assertNotIn(200, sight(w, "A"))
        w["civs"]["A"]["explored"].append(200)
        for p in ("54", "200"):
            w["resources"][p] = "Weizen"
            w["improvements"][p] = dict(kind="FARM")
            w["roads"][p] = dict(pillaged=False)
        w["contracts"].append(dict(seller="D", buyer="B", give="Weizen",
                                   take="Gold", active=False, until=3))
        for view in (StateSerializer.snapshot(w, "A"), ai.strategy_report(w, "A")["economy"]):
            self.assertEqual(view["supply"], {"Weizen": 1})
            self.assertFalse(view.get("contracts"))
            for key in ("resources", "improvements", "roads"):
                self.assertIn(54, view[key])
                self.assertNotIn(200, view[key])

    async def test_orders_for_all_specialized_improvements(self):
        for kind, good, terrain in (("PASTURE", "Pferde", "Aue"), ("FISHERY", "Fische", "Fluss"),
                                    ("ORCHARD", "Datteln", "Wüste"), ("WORKS", "Seide", "Aue")):
            with self.subTest(kind=kind):
                w = worker_world()
                w["tiles"][54], w["resources"]["54"] = terrain, good
                report = ai.strategy_report(w, "A")
                self.assertIn(54, report["cities_summary"]["sites"][kind])
                self.assertEqual(report["economy"]["build"]["A3"],
                                 [a["improvement"] for a in legal(w, "A") if a["type"] == "BUILD"])
                _, event = await decide(w, "EXPAND", kind + ":54")
                action = dict(type="BUILD", unit="A3", improvement=kind)
                ai.check(dict(reason="Bau", actions=[action, END]))
                self.assertEqual(event["source"], "Ollama")
                self.assertIn(action, event["actions"])
                ActionValidator.run(w, "A", event["actions"])

    async def test_illegal_targets_retry_once_then_pass(self):
        for mode, target in (("EXPAND", "FISHERY:54"), ("EXPAND", "WORKS:200"),
                             ("DIPLOMACY", "DEAL:D:Weizen:Gold"), ("EXPAND", "DEAL:B:Holz:Gold")):
            with self.subTest(target=target):
                _, event = await decide(worker_world(), mode, target)
                self.assertEqual(event["source"], "Fallback")
                self.assertEqual(len(event["attempts"]), 2)
                self.assertEqual(event["actions"], [END])

    async def test_only_explicit_deal_and_one_shot_acceptance(self):
        w = new_hex(19)
        w["civs"]["A"]["known"] = ["B"]
        w["civs"]["B"]["known"] = ["A"]
        w["improvements"][54] = dict(kind="FARM")
        w["resources"]["54"] = "Weizen"
        w["plans"] = {"B": dict(mode="IDLE", target=None, expires_turn=8)}
        self.assertFalse(needs_strategy(w, "B"))
        offer = dict(type="DEAL", other="B", give="Weizen", take="Gold")
        ai.check(dict(reason="Angebot", actions=[offer, END]))
        with self.assertRaises(ValueError):
            ai.check(dict(reason="Fantasieware", actions=[dict(offer, give="Uran"), END]))
        self.assertIn("B", ai.strategy_report(w, "A")["economy"]["sell"])
        w, event = await decide(w, "DIPLOMACY", "DEAL:B:Weizen:Gold")
        self.assertEqual(event["actions"], [offer, END])
        self.assertEqual(event["strategy"]["expires_turn"], 2)
        self.assertTrue(needs_strategy(w, "B"))
        target = "DEAL:A:Weizen:Gold"
        report = ai.strategy_report(w, "B")["economy"]
        self.assertEqual(report["accept"], [target])
        self.assertEqual(report["manage"], ["DEAL:A:REJECT_DEAL"])
        rejected, rejection = await decide(deepcopy(w), "DIPLOMACY", report["manage"][0])
        self.assertEqual(rejected["contracts"], [])
        self.assertEqual(rejection["actions"], [dict(type="REJECT_DEAL", other="A"), END])
        w, event = await decide(w, "DIPLOMACY", target)
        self.assertEqual(event["actions"], [dict(offer, other="A"), END])
        self.assertTrue(w["contracts"][0]["active"])
