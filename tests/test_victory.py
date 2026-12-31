import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
import audit
from engine import outcomes
from engine.game import ActionValidator, city, finish, new_hex, _capture_city
from rules.antike import WONDERS
from rules.catalog import END
from tests.test_disease import set_pasture, owned_cells


def signal_game():
    w = new_hex(19, human_player="E", culture=True)
    w.update(active="D", round=17, player="E")
    w["civs"]["D"].update(tech=["Archiv", "Bogen", "Gilde", "Optik"], science=85, goal="Signal")
    return w


class Victory(unittest.TestCase):
    def test_ai_signal_api_save_replay_and_continue(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"game.db"):
            w = signal_game()
            app.save("loss", 0, "human", w, {})
            end = ActionValidator.run(w, "D", [END])
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                with patch.object(app, "decide", return_value=(end, dict(actions=[END]))):
                    frame = client.post("/step?game=loss&n=0", json=[]).json()
                self.assertEqual(frame["outcome_text"], client.get("/frame?game=loss").json()["outcome_text"])
                self.assertEqual((frame["outcome"], frame["defeat_reason"], frame["winner_faction"],
                                  frame["triggering_turn"]), ("defeat", "enemy_science", "D", 17))
                self.assertIn("Israel", frame["outcome_text"])
                self.assertIn("Signal", frame["outcome_text"])
                saved = client.get("/api/save/export?game=loss").json()["world"]
                self.assertEqual(outcomes.report(saved), outcomes.report(frame))
                continued = client.post("/api/continue", json={"game":"loss"}).json()
                self.assertIsNone(continued["outcome"])
                self.assertIsNone(continued["victory_progress"]["science"])
                audit.verify("loss")
                start = client.post("/new?signal_victory=false&culture_victory=true").json()
                self.assertIsNone(start["victory_progress"]["science"])
                self.assertIsNotNone(start["victory_progress"]["culture"])

    def test_legacy_and_arena(self):
        w = signal_game()
        finish(w, "D")
        legacy = {k: v for k, v in w.items() if k not in outcomes.FIELDS and k != "victory_reason"}
        self.assertEqual(outcomes.report(app._normalize_world(legacy)), outcomes.report(w))
        arena = new_hex(19, human_player=None, culture=True)
        arena.update(active="B", player="A")
        arena["civs"]["B"].update(tech=["Optik","Gilde"], science=85, goal="Signal")
        finish(arena, "B")
        self.assertEqual((arena["outcome"], arena["winner_faction"]), ("victory", "B"))

    def test_signal_for_player_and_ai(self):
        for player in ("A", "B"):
            for flag in (True, False, None):
                with self.subTest(player=player, flag=flag):
                    w = new_hex(19, human_player=player, signal_victory=flag is not False)
                    if flag is None:
                        w.pop("signal_victory")  # old save
                    w["round"] = 17
                    w["civs"]["A"].update(tech=["Archiv","Bogen","Optik","Gilde"],
                                          science=85, goal="Signal")
                    finish(w, "A")
                    self.assertIn("Signal", w["civs"]["A"]["tech"])
                    if flag is False:
                        self.assertIsNone(w["winner"])
                        self.assertIsNone(w.get("outcome"))
                        finish(w, "B")
                        finish(w, "A")
                        self.assertIsNone(w["winner"])
                    else:
                        self.assertEqual((w["winner"], w["victory_type"], w["triggering_turn"]),
                                         ("A", "science", 17))
                        self.assertEqual(w["outcome"], "victory" if player == "A" else "defeat")
                        self.assertIn("Signal", w["outcome_text"])

    def test_completed_signal_save_preserves_result_with_and_without_flag(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"game.db"):
            w = signal_game()
            finish(w, "D")
            app.save("completed", 0, "human", w, {})
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                bundle = client.get("/api/save/export?game=completed").json()
                for legacy in (False, True):
                    with self.subTest(legacy=legacy):
                        if legacy:
                            bundle["world"].pop("signal_victory")
                        imported = client.post("/api/save/import", json=bundle).json()
                        loaded = client.get("/frame", params={"game": imported["game"]}).json()
                        saved = client.get("/api/save/export", params={"game": imported["game"]}).json()
                        for frame in (imported, loaded, saved["world"]):
                            self.assertIs(frame.get("signal_victory", True), True)
                            self.assertEqual(outcomes.report(frame), outcomes.report(w))
                        self.assertEqual(loaded["victory_progress"]["science"]["side"], "D")

    def test_signal_setup_export_import(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"game.db"):
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                for query, enabled in (("", True), ("?signal_victory=false&player=E", False)):
                    start = client.post("/new" + query).json()
                    bundle = client.get("/api/save/export", params={"game":start["game"]}).json()
                    self.assertIs(bundle["world"]["signal_victory"], enabled)
                    if enabled:
                        bundle["world"].pop("signal_victory")
                    imported = client.post("/api/save/import", json=bundle).json()
                    loaded = client.get("/frame", params={"game":imported["game"]}).json()
                    for frame in (start, imported, loaded):
                        self.assertIs(frame["signal_victory"], enabled)
                        self.assertIs(bool(frame["victory_progress"]["science"]), enabled)

    def test_disabled_and_sandbox(self):
        for flag in (False, "false", None):
            w = signal_game()
            w["signal_victory"] = flag
            finish(w, "D")
            self.assertIn("Signal", w["civs"]["D"]["tech"])
            self.assertFalse(w["winner"])
        w = signal_game()
        outcomes.resume(w)
        finish(w, "D")
        self.assertFalse(w["winner"])

    def test_culture_and_flags(self):
        for flag in (False, "false", True):
            w = new_hex(19, culture=True, human_player="B")
            w["culture_victory"] = flag
            w["cities"]["37"].update(pop=6, culture=500)
            city(w, "A", 72)
            w["cities"]["72"]["pop"] = 5
            w["civs"]["A"]["tech"] = ["Bogen","Archiv","Gilde","Optik","Maurer"]
            w["wonders_built"] = {name:dict(civ="A",city="37") for name in list(WONDERS)[:2]}
            finish(w, "A")
            if flag is True:
                self.assertEqual(w["defeat_reason"], "enemy_culture")
                self.assertEqual(w["winner_faction"], "A")
                self.assertIn("Kultur", w["outcome_text"])
                self.assertEqual(len(w["victory_metrics"]), 4)
            else:
                self.assertFalse(w["winner"])

    def test_draw(self):
        w = new_hex(19, max_rounds=1)
        for side in sorted(w["civs"]):
            finish(w, side)
        self.assertEqual((w["outcome"], w["victory_type"]), ("draw", "round_limit"))
        self.assertIn("Rundenlimit", w["outcome_text"])
        self.assertIsNone(w["winner_faction"])

    def test_elimination(self):
        w = new_hex(19, culture=True)
        w["active"] = "B"
        _capture_city(w, "B", w["cities"]["37"])
        finish(w, "B")
        self.assertEqual((w["defeat_reason"], w["winner_faction"]), ("last_city", "B"))

    def test_no_direct_crisis_loss(self):
        w = new_hex(19, disease=True)
        w["rules"].update(upkeep_enabled=True, upkeep_mult=100)
        w["civs"]["A"]["gold"] = 0
        town = w["cities"]["37"]
        set_pasture(w, owned_cells(w, town)[0])
        town["disease"].update(grace=0, risk=dict(pest=90, malaria=0, cholera=0),
                               focus="pest", phase="warning")
        finish(w, "A")
        self.assertGreater(town["disease"]["remaining"], 0)
        self.assertEqual(w["civs"]["A"]["deficit_streak"], 1)
        self.assertFalse(w["winner"])
        self.assertIsNone(w.get("outcome"))
