import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from engine.game import ActionValidator, distance_on, nearby_on, new_hex
from rules.catalog import END


class TurnStart(unittest.TestCase):
    def test_player_first_and_arena_unchanged(self):
        for side in ("A", "B", "C", "D", "E", None):
            with self.subTest(player=side):
                w = new_hex(31415, human_player=side, include_maya=True)
                first = side or "A"
                order = "ABCDE"
                index = order.index(first)
                for actor in order[index:] + order[:index]:
                    self.assertEqual((w["round"], w["active"]), (1, actor))
                    w = ActionValidator.run(w, actor, [END])
                self.assertEqual((w["round"], w["active"]), (2, first))

    def test_api_start_and_local_turn_replay(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"test.db"):
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client, patch.object(
                    app, "model_decide", side_effect=AssertionError("unexpected Ollama call")):
                for side in ("B","E"):
                    runs = []
                    for _ in range(2):
                        f = client.post("/new?seed=31415&player=" + side).json()
                        self.assertEqual((f["active"],f["round"], f["n"]), (side,1,0))
                        self.assertTrue(any(a["type"]=="RESEARCH" for a in f["v"]["options"]))
                        game = f["game"]
                        count = len(app.load(game)[2]["civs"])
                        events = []
                        for n in range(count):
                            f = client.post(f"/step?game={game}&n={n}",json=[]).json()
                            events.append(app.load(game)[3]["actions"])
                        self.assertEqual((f["active"],f["round"]), (side,2))
                        self.assertTrue(all(len(actions)>1 for actions in events[1:]))
                        self.assertEqual(verify(game), count)
                        runs.append(events)
                    self.assertEqual(*runs)

    def test_old_save_uses_original_sequence(self):
        w = new_hex(19, human_player="B")
        w.pop("turn_order")
        w.update(active="A", player="B")
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"test.db"):
            app.save("legacy",0,"human",w,{})
            w = app.load("legacy")[2]
            for n, actor in enumerate("ABCD",1):
                self.assertEqual(w["active"], actor)
                w = ActionValidator.run(w,actor,[END])
                app.save("legacy",n,"human",w,dict(actor=actor, actions=[END]))
            self.assertNotIn("turn_order",w)
            self.assertEqual((w["round"],w["active"]), (2,"A"))
            self.assertEqual(verify("legacy"),4)

    def test_cached_geometry_matches_distance(self):
        for size in ("small","large"):
            w = new_hex(19, map_size=size)
            cells = range(len(w["tiles"]))
            for p in (0, 1, w["grid"]["width"], len(cells)//2, cells[-1]):
                for radius in range(5):
                    self.assertEqual(nearby_on(w,p,radius), [q for q in cells if distance_on(w,p,q)<=radius])
