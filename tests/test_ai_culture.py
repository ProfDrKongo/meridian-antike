"""Strategy menu, fog, validation and legacy retry coverage for high cultures."""
import json
import unittest

import httpx

from ai.ollama import client as ai
from ai.state import StateSerializer
from engine.game import ActionValidator, new_hex, sight
from engine.strategy import civic_options
from rules.catalog import END
from rules.high_cultures import BUILDINGS, GOVERNMENTS, ROLES, WONDERS


def orders(w, *targets):
    requests = []

    async def play():
        def answer(request):
            requests.append(json.loads(request.content))
            reply = dict(reason="Stadtverwaltung", mode="EXPAND", target=targets[len(requests) - 1])
            return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(reply))))

        async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
            return await ai.decide(w, client)
    return requests, play()


class CivicChoices(unittest.IsolatedAsyncioTestCase):
    def test_strict_schema_includes_all_catalog_entries(self):
        def check(**action):
            ai.check(dict(reason="Test", actions=[action, END]))
        for role in ROLES:
            for delta in (1, -1):
                check(type="SPECIALIST", city="37", role=role, delta=delta)
        for government in GOVERNMENTS:
            check(type="GOVERNMENT", name=government)
        for project in (*BUILDINGS, *WONDERS):
            for kind in ("QUEUE", "PRODUCE"):
                check(type=kind, city="37", item=project)
        check(type="FESTIVAL", city="37")
        check(type="PRIORITY", city="37", index=2)
        check(type="CANCEL", city="37", index=0)
        for action in (dict(type="GOVERNMENT", name="Fremd"),
                       dict(type="SPECIALIST", city="37", role="Heiler", delta=True),
                       dict(type="QUEUE", city="37", item="Zeitmaschine"),
                       dict(type="PRIORITY", city="37", index=-1)):
            with self.assertRaises(ValueError):
                check(**action)

    def test_filtered_city_data_and_legacy_snapshot_budget(self):
        w = new_hex(19, culture=True)
        w["cities"]["200"]["queue"] = ["Königlicher Garten"]
        w["wonders_built"]["Große Mauer"] = dict(civ="D", city="200", round=1)
        self.assertNotIn(200, sight(w, "A"))
        state = StateSerializer.snapshot(w, "A")
        self.assertEqual(set(state["culture"]["towns"]), {"37"})
        self.assertNotIn("city", state["wondersBuilt"]["Große Mauer"])
        self.assertIn("stage", state["cities"]["37"])
        report = ai.strategy_report(w, "A")
        self.assertEqual(set(report["cities_summary"]["towns"]), {"37"})
        self.assertNotIn("Königlicher Garten", ai.compact(report))
        self.assertLess(len(ai.compact(report).encode()), 1024)
        options, one, two = ai.snapshots(state)
        self.assertEqual(options, state["options"])
        self.assertLessEqual(max(len(one.encode()), len(two.encode())), 12000)

    async def test_invalid_city_number_retries_then_uses_exact_legal_action(self):
        w = new_hex(19, culture=True)
        menu = civic_options(w, "A")
        wanted = dict(type="PRODUCE", city="37", item="Brunnen")
        number = menu.index(wanted)
        requests, task = orders(w, "CITY:99999", f"CITY:{number}")
        result, event = await task
        self.assertEqual(len(requests), 2)
        feedback = requests[1]["messages"][-1]["content"]
        self.assertIn(f'"CITY:0" bis "CITY:{len(menu)-1}"', feedback)
        self.assertIn("target null", feedback)
        self.assertIn(f"{number} 37 PRODUCE Brunnen", requests[0]["messages"][0]["content"])
        self.assertEqual(event["source"], "Ollama")
        self.assertEqual(event["actions"], [wanted, END])
        self.assertEqual(event["strategy"]["expires_turn"], w["round"] + 1)
        self.assertEqual(result["cities"]["37"]["build"], "Brunnen")

    async def test_government_specialist_and_queue_follow_model_decision(self):
        w = new_hex(19, culture=True)
        w["cities"]["37"].update(pop=3, build="Palast", work=1)
        menu = civic_options(w, "A")
        for selected in (dict(type="GOVERNMENT", name="Beamtenstaat"),
                         dict(type="SPECIALIST", city="37", role="Heiler", delta=1),
                         dict(type="QUEUE", city="37", item="Brunnen")):
            with self.subTest(selected=selected):
                number = menu.index(selected)
                requests, task = orders(w, f"CITY:{number}")
                after, event = await task
                self.assertEqual(len(requests), 1)
                self.assertEqual(event["actions"], [selected, END])
                self.assertEqual(after["cities"], ActionValidator.run(w, "A", [selected, END])["cities"])
                if selected["type"] == "GOVERNMENT":
                    self.assertEqual(after["civs"]["A"]["government"], selected["name"])
                    self.assertEqual(after["civs"]["A"]["government_until"], 9)

    async def test_illegal_orders_pass_after_two_attempts(self):
        for culture in (True, False):
            w = new_hex(19, culture=culture)
            requests, task = orders(w, "CITY:-1", "CITY:1.0")
            result, event = await task
            self.assertEqual(len(requests), 2)
            self.assertEqual(event["source"], "Fallback")
            self.assertEqual(result, ActionValidator.run(w, "A", [END]))
            if not culture:
                self.assertEqual(civic_options(w, "A"), [])
                self.assertNotIn("culture", StateSerializer.snapshot(w, "A"))
