"""Public HTTP and Ollama contracts across square and hex games."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from ai.ollama.client import check, snapshots
from ai.state import StateSerializer
from audit import verify
from engine.game import new, new_hex, legal
from rules.catalog import END


class HexAPI(unittest.TestCase):
    def test_hex_and_square_frames(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                frame = client.post("/new?mode=arena&seed=19").json()
                self.assertEqual(frame["grid"], dict(width=17, height=13, layout="odd-r"))
                self.assertEqual(len(frame["v"]["tiles"]), 221)
                frame = client.post("/new?player=A&seed=19").json()
                self.assertLess(len(frame["v"]["tiles"]), 221)
                self.assertNotIn("civs", frame["v"])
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
        for realm in "ABC":
            w["active"] = realm
            view = StateSerializer.snapshot(w, realm)
            self.assertEqual(view["layout"], "odd-r")
            self.assertEqual((view["width"],view["height"]), (17,13))
            self.assertNotIn("seed", view)
            self.assertTrue(all(u["c"]==realm for u in view["units"].values()))
            options, request, retry = snapshots(view)
            self.assertEqual(options, legal(w,realm))
            self.assertLessEqual(max(len(s.encode()) for s in (request,retry)),12000)
            for a in options:
                check(dict(reason="Test", actions=[a] if a==END else [a, END]))
        self.assertTrue(any(a.get("to",0)>80 for a in options))
        with self.assertRaises(ValueError):
            check(dict(reason="Test",actions=[dict(type="MOVE",unit="C1",to=221), END]))

    def test_hex_opening_benchmark(self):
        from balance import expansion_benchmark
        for c, unit_round, signal_round in (("A",10,37), ("B",10,37), ("C",11,31)):
            with self.subTest(realm=c):
                self.assertEqual(expansion_benchmark(c), {
                    "tech":8, "building":9, "unit":unit_round,
                    "winner":c, "round":signal_round,
                })
