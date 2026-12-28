"""Tests for v0.4 hex gameplay, terrain synergies, memory, healing, and trade cooldown."""
import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx

import app
from ai.ollama.client import decide_actions
from ai.state import StateSerializer
from audit import verify
from engine.game import ActionValidator, city, income, legal, neighbors, new_hex, sight, spawn
from rules.catalog import END, YIELDS


class AntikeV04Tests(unittest.TestCase):
    def test_historical_city_names_and_capture_preserves_name(self):
        world = new_hex(19)
        self.assertEqual(
            [world["cities"][key]["name"] for key in ("37", "47", "190", "200")],
            ["Memphis", "Susa", "Chang’an", "Jerusalem"],
        )
        # Zweite Stadt Ägyptens erhält automatisch "Theben"
        settle_spot = 90
        world["tiles"][settle_spot] = "Wüste"
        spawn(world, "A", settle_spot, "Siedler")
        founded = ActionValidator.run(
            world, "A", [dict(type="FOUND_CITY", unit="A4"), END]
        )
        self.assertEqual(founded["cities"][str(settle_spot)]["name"], "Theben")

        # Eroberte Stadt behält ihren historischen Namen und heilt nicht in derselben Runde
        siege = new_hex(19)
        siege["wars"] = ["AB"]
        adj = neighbors(siege, 47)[0]
        siege["tiles"][adj] = "Wüste"
        siege["units"]["A1"]["p"] = adj
        del siege["units"]["B1"]
        siege["cities"]["47"]["hp"] = 3
        conquered = ActionValidator.run(
            siege, "A", [dict(type="ATTACK", unit="A1", target="cities:47"), END]
        )
        self.assertEqual(conquered["cities"]["47"]["c"], "A")
        self.assertEqual(conquered["cities"]["47"]["name"], "Susa")
        self.assertEqual(conquered["cities"]["47"]["hp"], 6)
        self.assertNotIn("captured", conquered["cities"]["47"])

    def test_explored_memory_on_hex_map_without_fog_leak(self):
        world = new_hex(19)
        scout_pos = world["units"]["A2"]["p"]
        step = max(
            (q for q in neighbors(world, scout_pos) if world["tiles"][q] not in ("Meer", "Gebirge")),
            key=lambda q: q % 17,
        )
        before_sight = sight(world, "A")
        moved = ActionValidator.run(world, "A", [dict(type="MOVE", unit="A2", to=step), END])
        newly_seen = sight(moved, "A") - before_sight
        self.assertTrue(newly_seen)

        moved = ActionValidator.run(moved, "B", [END])
        moved = ActionValidator.run(moved, "C", [END])
        moved = ActionValidator.run(moved, "D", [END])
        returned = ActionValidator.run(
            moved, "A", [dict(type="MOVE", unit="A2", to=scout_pos), END]
        )
        hidden_again = newly_seen - sight(returned, "A")
        self.assertTrue(hidden_again)

        snap = StateSerializer.snapshot(returned, "A")
        remembered = dict(snap["exploredTiles"])
        sample = next(iter(hidden_again))
        self.assertIn(sample, remembered)
        self.assertEqual(remembered[sample], returned["tiles"][sample])

        # Feindliche Bewegung auf erkundetes Feld außerhalb der Sicht bleibt unsichtbar
        returned["tiles"][sample] = "Wüste"
        remembered_before = StateSerializer.snapshot(returned, "A")["exploredTiles"]
        spawn(returned, "C", sample, "Wache")
        snap_enemy = StateSerializer.snapshot(returned, "A")
        self.assertEqual(remembered_before, snap_enemy["exploredTiles"])
        self.assertFalse(any(e[2] == sample for e in snap_enemy["visibleEnemies"]))

    def test_river_floodplain_synergy_and_optics_coastal_trade(self):
        self.assertEqual(YIELDS["Fluss"], [2, 1, 1, 0])
        world = new_hex(19)
        # Alle Felder von Memphis auf Wüste setzen, dann genau ein Flussfeld geben
        center = 37
        for p in [center, *neighbors(world, center)]:
            world["tiles"][p] = "Wüste"
        without_river = income(world, world["cities"]["37"])
        river_cell = neighbors(world, center)[0]
        world["tiles"][river_cell] = "Fluss"
        world["cities"]["37"]["buildings"] = ["Nilometer"]
        with_river = income(world, world["cities"]["37"])
        # Fluss statt Wüste: +2 Nahrung (Fluss) +2 Nahrung (Nilauen) = +4 Nahrung,
        # +0 Arbeit (Fluss vs Wüste) +2 Arbeit (Nilometer) = +2 Arbeit, +1 Gold (Fluss)
        self.assertEqual(with_river[0] - without_river[0], 4)
        self.assertEqual(with_river[1] - without_river[1], 2)
        self.assertEqual(with_river[2] - without_river[2], 1)

        # Küstenstadt mit Meer im Radius 1 erhält durch Optik +2 Gold
        sea_cell = neighbors(world, center)[1]
        world["tiles"][sea_cell] = "Meer"
        gold_before_optics = income(world, world["cities"]["37"])[2]
        world["civs"]["A"]["tech"].append("Optik")
        gold_with_optics = income(world, world["cities"]["37"])[2]
        self.assertEqual(gold_with_optics - gold_before_optics, 2)

    def test_healing_and_hex_forest_cover(self):
        world = new_hex(19)
        center = 37
        adj = next(q for q in neighbors(world, center) if world["tiles"][q] not in ("Meer", "Gebirge"))
        world["tiles"][adj] = "Forst"
        world["wars"] = ["AB"]
        world["units"]["B1"]["p"] = adj
        # Angriff auf Einheit im Forst auf der Hexkarte: Wache (4 Schaden) -> 3 Schaden durch Deckung
        hit = ActionValidator.run(
            world, "A", [dict(type="ATTACK", unit="A1", target="units:B1")], complete=False
        )
        self.assertEqual(hit["units"]["B1"]["hp"], 5)

        # Regeneration: A1 ruht im eigenen Gebiet (+2 LP), A2 zieht außerhalb (keine Heilung), Stadt +1 LP
        heal_world = new_hex(19)
        heal_world["units"]["A1"]["hp"] = 5
        heal_world["units"]["A2"]["hp"] = 5
        heal_world["cities"]["37"]["hp"] = 12
        step = next(
            q for q in neighbors(heal_world, heal_world["units"]["A2"]["p"])
            if heal_world["tiles"][q] not in ("Meer", "Gebirge")
        )
        after = ActionValidator.run(
            heal_world, "A", [dict(type="MOVE", unit="A2", to=step), END]
        )
        self.assertEqual(after["units"]["A1"]["hp"], 7)
        self.assertEqual(after["units"]["A2"]["hp"], 5)
        self.assertEqual(after["cities"]["37"]["hp"], 13)

    def test_trade_cooldown_short_term_memory_and_audit(self):
        world = new_hex(19)
        adj = next(q for q in neighbors(world, 37) if world["tiles"][q] not in ("Meer", "Gebirge"))
        world["units"]["B2"]["p"] = adj
        offer_ab = dict(type="DIPLOMACY", mode="TRADE", other="B")
        offer_ba = dict(type="DIPLOMACY", mode="TRADE", other="A")

        w1 = ActionValidator.run(world, "A", [offer_ab, END])
        gold_a = w1["civs"]["A"]["gold"]
        w2 = ActionValidator.run(w1, "B", [offer_ba, END])
        self.assertEqual(w2["civs"]["A"]["gold"], gold_a + 3)
        w3 = ActionValidator.run(w2, "C", [END])
        w3 = ActionValidator.run(w3, "D", [END])

        for expected_wait in (3, 2, 1):
            self.assertNotIn(offer_ab, legal(w3, "A"))
            snap = StateSerializer.snapshot(w3, "A", last_reason="Handelsnetz aufbauen")
            self.assertEqual(snap["tradeCooldowns"].get("AB"), expected_wait)
            self.assertIn("lastTurn", snap)
            for actor in ("A", "B", "C", "D"):
                w3 = ActionValidator.run(w3, actor, [END])
        self.assertEqual(w3["round"], 5)
        self.assertIn(offer_ab, legal(w3, "A"))

        # KI-Client übergibt Einheitenkatalog & lastTurn.reason, und Replay-Audit stimmt überein
        captured = []

        def handler(req):
            captured.append(json.loads(req.content))
            plan = dict(reason="Forschung auf Bogen richten", actions=[dict(type="RESEARCH", tech="Bogen"), END])
            return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(plan))))

        async def run_decide():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                return await decide_actions(w3, client, last_reason="Siedler nach Süden begleiten")

        w4, ev = asyncio.run(run_decide())
        self.assertEqual(ev["source"], "Ollama")
        sys_prompt = captured[0]["messages"][0]["content"]
        user_payload = json.loads(captured[0]["messages"][1]["content"])
        self.assertIn("Streitwagen", sys_prompt)
        self.assertEqual(user_payload["lastTurn"]["reason"], "Siedler nach Süden begleiten")

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "saves/antike.db"):
            app.save("v04", 0, "arena", w3, {})
            app.save("v04", 1, "arena", w4, dict(actor="A", reason=ev["reason"], actions=ev["actions"]))
            self.assertEqual(app.last_reason("v04", "A", 1), "Forschung auf Bogen richten")
            self.assertEqual(verify("v04"), 1)

    def test_sfx_assets_and_module_are_served(self):
        from fastapi.testclient import TestClient

        with TestClient(app.app) as client:
            js = client.get("/sfx.js")
            self.assertEqual(js.status_code, 200)
            self.assertIn("playForAction", js.text)
            for clip in ("move.wav", "spear.wav", "sword.wav", "chariot.wav", "ranged.wav", "war.wav"):
                resp = client.get(f"/sfx/{clip}")
                self.assertEqual(resp.status_code, 200)
                self.assertEqual(resp.content[:4], b"RIFF")
                self.assertEqual(resp.content[8:12], b"WAVE")


if __name__ == "__main__":
    unittest.main()
