"""Bauarbeiter, Infrastruktur und persistente Zugfolgen."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from fastapi.testclient import TestClient
from engine.game import borders, spawn
from engine.strategy import worker_sites
from ai.ollama.client import check
from ai.state import StateSerializer
from audit import verify
from engine.game import ActionValidator, distance_on, income, legal, new, new_hex, sight, passable, neighbors
from rules.catalog import END, TECH, UNITS


def worker_world(position=1):
    w = new(1)
    w["units"]["A3"]["p"] = position
    return w


def build(kind):
    return dict(type="BUILD", unit="A3", improvement=kind)


def play(w, *actions):
    return ActionValidator.run(w, w["active"], [*actions, END])


class WorkerTests(unittest.TestCase):
    def test_stacked_settler_api_preview_commit_and_replay(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"stack.db"):
            w = new_hex(19, culture=True)
            w["player"] = "A"
            p = next(p for p in range(len(w["tiles"])) if p not in borders(w) and passable(w,p))
            for uid in ("A3", "A1", "B1"):
                w["units"][uid]["p"] = p
            spawn(w,"A",p,"Siedler")
            settler = "A" + str(w["civs"]["A"]["serial"])
            action = dict(type="FOUND_CITY", unit=settler)
            app.save("stack",0,"human",w,{})
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                self.assertIn(action,client.get("/frame?game=stack").json()["v"]["options"])
                url = "/step?game=stack&n=0"
                preview = client.post(url+"&preview=true",json=[action])
                self.assertEqual(preview.status_code,200,preview.text[:200])
                self.assertIn(str(p),preview.json()["v"]["cities"])
                self.assertIn(settler,app.load("stack")[2]["units"])
                self.assertEqual(client.post(url,json=[action]).status_code,200)
            result = app.load("stack")[2]
            self.assertEqual(result["cities"][str(p)]["c"],"A")
            self.assertNotIn(settler,result["units"])
            for uid in ("A3","A1","B1"):
                self.assertEqual(result["units"][uid]["p"],p)
            self.assertEqual(verify("stack"),1)

    def test_stacked_worker_keeps_all_forest_orders(self):
        w = new_hex(19)
        p = 54
        w["tiles"][p] = "Forst"
        w["resources"][str(p)] = "Holz"
        w["units"]["A3"]["p"] = p
        choices = [a for a in legal(w,"A") if a["type"] == "BUILD" and a["unit"] == "A3"]
        self.assertTrue({"LUMBER_CAMP","TRADING_POST","CLEAR_FOREST","ROAD"} <=
                        {a["improvement"] for a in choices})
        for uid in ("A1","B1"):
            w["units"][uid]["p"] = p
        self.assertIn("LUMBER_CAMP", worker_sites(w,"A")[p])
        self.assertEqual(choices,[a for a in legal(w,"A") if a["type"] == "BUILD" and a["unit"] == "A3"])
        for action in choices:
            with self.subTest(action=action):
                after = ActionValidator.run(w,"A",[action],complete=False)
                for uid in ("A1","B1"):
                    self.assertEqual(after["units"][uid],w["units"][uid])
                kind = action["improvement"]
                if kind == "CLEAR_FOREST":
                    self.assertEqual(after["tiles"][p],"Aue")
                elif kind == "ROAD":
                    self.assertIn(str(p),after["roads"])
                else:
                    self.assertEqual(after["improvements"][p]["kind"],kind)

    def test_worker_builds_farm(self):
        w = worker_world()
        after = play(w, build("FARM"))
        self.assertEqual(after["improvements"], {1: {"kind": "FARM", "built_round": 1}})
        self.assertEqual(w["improvements"], {})
        next_round = play(play(after))
        self.assertNotIn(build("FARM"), legal(next_round, "A"))
        replaced = play(next_round, build("MINE"))
        self.assertEqual(replaced["improvements"], {1: {"kind": "MINE", "built_round": 2}})

    def test_build_allows_neutral_but_blocks_foreign_city_and_water(self):
        # Neutral passable tile is allowed by default.
        neutral = worker_world(30)
        self.assertTrue(any(a["type"] == "BUILD" and a["improvement"] == "ROAD" for a in legal(neutral, "A")))
        built = play(neutral, build("ROAD"))
        self.assertEqual(built["improvements"][30]["kind"], "ROAD")

        # Explicit rule flag can still restrict builds to own borders.
        restricted = worker_world(30)
        restricted["rules"]["allow_outside_borders"] = False
        self.assertFalse(any(a["type"] == "BUILD" for a in legal(restricted, "A")))
        with self.assertRaises(ValueError):
            play(restricted, build("ROAD"))

        # Foreign territory remains blocked.
        foreign = worker_world(15)
        self.assertFalse(any(a["type"] == "BUILD" for a in legal(foreign, "A")))
        with self.assertRaises(ValueError):
            play(foreign, build("MINE"))

        # City tiles and impassable terrain (e.g. Meer/Gebirge) remain blocked.
        on_city = worker_world(10)
        self.assertFalse(any(a["type"] == "BUILD" for a in legal(on_city, "A")))
        with self.assertRaisesRegex(ValueError, "Stadtfeld"):
            play(on_city, build("FARM"))
        on_sea = new_hex(19)
        sea_p = next(p for p, t in enumerate(on_sea["tiles"]) if t == "Meer")
        on_sea["units"]["A3"]["p"] = sea_p
        self.assertFalse(any(a["type"] == "BUILD" and a["unit"] == "A3" for a in legal(on_sea, "A")))

    def test_neutral_road_connects_and_ai_worker_sites_stay_domestic(self):
        from engine.game import borders, road_trade_routes, tile_yields
        from engine.strategy import worker_sites
        w = new_hex(19)
        land = borders(w)
        neutral_p = next(p for p in range(len(w["tiles"]))
                         if p not in land and w["tiles"][p] in ("Aue", "Fluss")
                         and any(w["tiles"][q] in ("Fluss", "Meer") for q in neighbors(w, p)))
        w["units"]["A3"]["p"] = neutral_p
        # AI worker_sites intentionally stays restricted to own borders.
        self.assertNotIn(neutral_p, worker_sites(w, "A"))
        # Human/legal build works for both ROAD and IRRIGATION on the neutral tile.
        opts = [a["improvement"] for a in legal(w, "A") if a["type"] == "BUILD" and a["unit"] == "A3"]
        self.assertIn("ROAD", opts)
        self.assertIn("IRRIGATION", opts)
        base_yield = tile_yields(w, neutral_p)
        base_income = income(w, w["cities"]["37"])
        after_irr = play(w, build("IRRIGATION"))
        self.assertEqual(tile_yields(after_irr, neutral_p)[0], base_yield[0] + 2)
        # Outside borders: city income is unchanged until the tile is annexed.
        self.assertEqual(income(after_irr, after_irr["cities"]["37"]), base_income)
        # Neutral road immediately links trade routes when bridging two cities (37 <-> 47).
        r = new_hex(19)
        r["roads"] = {str(p): dict(civ="A", built_round=1, pillaged=False)
                      for p in range(37, 48)}
        self.assertTrue(road_trade_routes(r, "A"))

    def test_farm_income_bonus(self):
        w = new(1)
        town = w["cities"]["10"]
        original = income(w, town)
        for kind, delta in (("FARM", [1, 1, 0, 0]), ("MINE", [0, 1, 1, 0]), ("ROAD", [0, 0, 1, 0])):
            with self.subTest(kind=kind):
                w["improvements"][10] = {"kind": kind, "built_round": 1}
                self.assertEqual(income(w, town), [a+b for a, b in zip(original, delta)])

    def test_road_extends_move_range(self):
        for w, p in ((new(1), 10), (new_hex(1), 37)):
            def ranges():
                return {distance_on(w, p, a["to"]) for a in legal(w, "A")
                        if a["type"] == "MOVE" and a["unit"] == "A1" and a["to"] != p}
            with self.subTest(p=p):
                self.assertEqual(ranges(), {1})
                w["improvements"][p] = {"kind": "ROAD", "built_round": 1}
                self.assertEqual(ranges(), {1, 2})

    def test_road_cannot_jump_hex_obstacles(self):
        w = new_hex(1)
        w["units"]["A3"]["p"] = 54  # Straße über Feld 36 freihalten
        w["improvements"][37] = {"kind": "ROAD", "built_round": 1}
        move = dict(type="MOVE", unit="A1", to=35)
        w["tiles"][35] = "Aue"
        self.assertIn(move, legal(w, "A"))
        for p, terrain in ((36, "Gebirge"), (35, "Meer")):
            with self.subTest(p=p):
                w["tiles"][36] = "Aue"
                w["tiles"][p] = terrain
                self.assertNotIn(move, legal(w, "A"))
        w["tiles"][35] = "Aue"
        w["units"]["B2"]["p"] = 36
        self.assertNotIn(move, legal(w, "A"))

    def test_werkstatt_bonus(self):
        w = worker_world(0)
        move = dict(type="MOVE", unit="A3", to=1)
        preview = ActionValidator.run(w, "A", [move], complete=False)
        self.assertIn(build("FARM"), legal(preview, "A"))
        self.assertFalse(any(a["type"] == "MOVE" and a["unit"] == "A3"
                             for a in legal(preview, "A")))
        after = play(w, move, build("FARM"))
        self.assertEqual(after["improvements"][1]["kind"], "FARM")
        self.assertFalse(after["units"]["A3"]["used"])
        with self.assertRaises(ValueError):
            play(w, move, build("FARM"), build("MINE"))
        with self.assertRaises(ValueError):
            play(worker_world(), build("FARM"), build("ROAD"))

    def test_road_network_gold(self):
        w = new(1)
        town = w["cities"]["10"]
        gold = income(w, town)[2]
        for p in (10, 11):
            w["improvements"][p] = {"kind": "ROAD", "built_round": 1}
        self.assertEqual(income(w, town)[2], gold+4)
        w["improvements"][1] = {"kind": "ROAD", "built_round": 1}
        self.assertEqual(income(w, town)[2], gold+6)

    def test_knight_identity_still_holds(self):
        w = new(1, difficulty="knight")
        self.assertEqual(w["improvements"], {})
        for _ in range(186):
            w = play(w)
        self.assertIsNone(w["winner"])
        self.assertEqual(w["round"], 63)
        self.assertEqual(w["improvements"], {})

    def test_start_worker_and_queue(self):
        for w in (new(19), new_hex(19, culture=True, disease=True)):
            for town in w["cities"].values():
                c = town["c"]
                workers = [u for u in w["units"].values() if u["c"] == c and u["k"] == "Bauarbeiter"]
                self.assertEqual(len(workers), 1)
                p = workers[0]["p"]
                self.assertIn(p, neighbors(w, town["p"]))
                self.assertTrue(passable(w, p))
                self.assertEqual(sum(u["p"] == p for u in w["units"].values()), 1)
                actions = legal(dict(w, active=c), c)
                self.assertIn(dict(type="PRODUCE", city=str(town["p"]), item="Bauarbeiter"), actions)
                self.assertTrue(any(a["type"] == "BUILD" for a in actions))
        produce = dict(type="PRODUCE", city="37", item="Bauarbeiter")
        queued = ActionValidator.run(w, "A", [produce, dict(produce, type="QUEUE")], False)
        self.assertEqual(queued["cities"]["37"]["queue"], ["Bauarbeiter"])
        self.assertIsNone(app.view("test", 0, "arena", w, {})["units"]["Bauarbeiter"][4])

    def test_research_and_production(self):
        w = new_hex(19)
        self.assertEqual(tuple(TECH["Maurer"]), (30, []))
        self.assertEqual(tuple(UNITS["Bauarbeiter"]), (8, 2, 0, 0, None))
        research = dict(type="RESEARCH", tech="Maurer")
        produce = dict(type="PRODUCE", city="37", item="Bauarbeiter")
        self.assertIn(research, legal(w, "A"))
        self.assertIn(produce, legal(w, "A"))
        w["civs"]["A"]["science"] = 29
        w = play(play(play(play(w, research))))
        self.assertIn(produce, legal(w, "A"))
        w = play(w, produce)
        self.assertEqual(w["units"]["A4"]["k"], "Bauarbeiter")
        self.assertEqual(w["units"]["A4"]["hp"], 6)

    def test_civilian_actions_sight_and_healing(self):
        w = worker_world(30)
        w["units"]["B1"]["p"] = 31
        w["wars"] = ["AB"]
        self.assertFalse(any(a["type"] in ("ATTACK", "FOUND_CITY") and a["unit"] == "A3"
                             for a in legal(w, "A")))
        self.assertIn(48, sight(w, "A"))
        self.assertNotIn(57, sight(w, "A"))
        w["units"]["A3"]["hp"] = 5
        w["rules"].update(bonus_heal_enabled=True, heal_mult=3)
        self.assertEqual(play(w)["units"]["A3"]["hp"], 6)

    def test_improvements_are_filtered_by_current_sight(self):
        w = worker_world()
        w["improvements"] = {1: {"kind": "ROAD", "built_round": 1},
                             67: {"kind": "MINE", "built_round": 1}}
        w["civs"]["A"]["explored"].append(67)
        snapshot = StateSerializer.snapshot(w, "A")
        self.assertEqual(snapshot["improvements"], {1: w["improvements"][1]})

    def test_schema(self):
        for action in (build("FARM"), build("ROAD"), build("MINE"),
                       dict(type="PRODUCE", city="10", item="Bauarbeiter"),
                       dict(type="RESEARCH", tech="Maurer")):
            check(dict(reason="Ausbau", actions=[action, END]))
        for bad in (build("PALACE"), dict(build("FARM"), tile=1),
                    dict(type="BUILD", unit="A3"), dict(type="BUILD", improvement="ROAD")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                check(dict(reason="Ausbau", actions=[bad, END]))

    def test_replay_preserves_integer_keys_and_replacements(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"worker.db"):
            w = worker_world()
            app.save("worker", 0, "arena", w, {})
            for turn, actions in enumerate(([build("ROAD")], [], [], [build("MINE")]), 1):
                actor = w["active"]
                w = play(w, *actions)
                app.save("worker", turn, "arena", w, dict(actor=actor, actions=[*actions, END]))
                loaded = app.load("worker")[2]
                self.assertEqual(loaded, w)
                w = loaded
            self.assertEqual(verify("worker"), 4)

    def test_build_first_preserves_one_move_but_no_instant_road_speed(self):
        w = worker_world()
        preview = ActionValidator.run(w, "A", [build("ROAD")], complete=False)
        self.assertFalse(preview["units"]["A3"]["used"])
        moves = [a for a in legal(preview, "A") if a.get("unit") == "A3" and a["type"] not in ("DISBAND", "FORTIFY")]
        self.assertTrue(moves)
        self.assertTrue(all(a["type"] == "MOVE" and distance_on(w, 1, a["to"]) == 1
                            for a in moves))
        after = play(w, build("ROAD"), moves[0])
        self.assertEqual(set(after["units"]["A3"]), set(w["units"]["A3"]))

    def test_build_before_research(self):
        w = worker_world()
        self.assertIn(build("ROAD"), legal(w, "A"))
        play(w, build("ROAD"))

    def test_initial_improvements_snapshot(self):
        w = new_hex(1)
        self.assertEqual(StateSerializer.snapshot(w, "A")["improvements"], {})
