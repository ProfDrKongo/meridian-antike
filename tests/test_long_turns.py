"""Deterministic late turns without HTTP, model calls or an altered victory rule."""
import json
import math
import unittest

from balance_maps import orders
from engine.game import ActionValidator, income, legal, new_hex, owned
from engine.strategy import apply_plan, expand
from rules.catalog import END, TECH


class LongTurns(unittest.TestCase):
    def test_mixed_profiles_repeat_and_restore_victory_rules(self):
        from balance_matrix import simulate
        from engine import game
        job = ("small", 19, "BCDA", 1, True, 6)
        original = game.costs
        first = simulate(job)
        self.assertEqual(first, simulate(job))
        self.assertEqual(first["events"]["END_TURN"], 24)
        self.assertIs(game.costs, original)
        self.assertIsNone(game.ROUND_LIMIT)
        self.assertTrue(game._signal_victory({"tech": ["Signal"]}))
        self.assertNotEqual(first, simulate(("small", 7, *job[2:])))

    def test_research_priority_does_not_block_settler_production(self):
        w = new_hex(19)
        plan = dict(mode="EXPAND", target=None, expires_turn=5)
        actions = expand(w, "A", plan)
        self.assertIn(dict(type="RESEARCH", tech="Archiv"), actions)
        self.assertIn(dict(type="PRODUCE", city="37", item="Siedler"), actions)
        apply_plan(w, "A", plan, actions)

    def test_expansion_then_late_wonder_race(self):
        w = new_hex(19, map_size="small", human_player=None, culture=True, disease=True)
        wonder = "Große Bibliothek"
        entrants = set()
        for i in range(240):
            c = w["active"]
            turn = w["round"]
            self.assertEqual(turn, i // 4 + 1)
            if turn < 50:
                # Reserve research for the late-game test and prevent a Signal victory.
                actions = [a for a in orders(w, False) if a["type"] != "RESEARCH"]
                w = ActionValidator.run(w, c, actions)
            elif turn == 50:
                plan = dict(mode="RESEARCH", target="Archiv", expires_turn=51)
                actions = expand(w, c, plan)
                self.assertIn(dict(type="RESEARCH", tech="Archiv"), actions)
                w = apply_plan(w, c, plan, actions)
                self.assertIn("Archiv", w["civs"][c]["tech"])
            else:
                options = legal(w, c)
                build = next((a for a in options if a["type"] == "PRODUCE"
                              and a["item"] == wonder), None)
                if wonder in w["wonders_built"]:
                    self.assertIsNone(build)
                if build:
                    entrants.add(c)
                w = ActionValidator.run(w, c, ([build] if build else []) + [END])
            json.dumps(w, allow_nan=False)
            for town in owned(w, c, "cities").values():
                values = income(w, town)
                self.assertEqual(len(values), 4)
                self.assertTrue(all(math.isfinite(x) for x in values))
        self.assertIsNone(w["winner"])
        self.assertEqual(w["round"], 61)
        self.assertGreater(len(w["cities"]), 4)
        self.assertGreaterEqual(len(entrants), 2)
        built = w["wonders_built"][wonder]
        self.assertGreaterEqual(built["round"], 51)
        self.assertEqual([k for k, t in w["cities"].items() if wonder in t["wonders"]],
                         [built["city"]])
        self.assertFalse(any(t["build"] == wonder for t in w["cities"].values()))

    def test_round_100_strategy_and_exact_research_charge(self):
        # Synthetic mid-round snapshot verifying late-game strategy and research cost.
        w = new_hex(19, human_player=None)
        w["round"] = 100
        w["civs"]["A"]["known"] = ["B"]
        w["civs"]["B"]["known"] = ["A"]
        w["civs"]["A"]["science"] = TECH["Archiv"][0]
        plan = dict(mode="DIPLOMACY", target="B", expires_turn=101)
        actions = expand(w, "A", plan)
        self.assertIn(dict(type="DIPLOMACY", mode="TRADE", other="B"), actions)
        after = apply_plan(w, "A", plan, actions)
        self.assertEqual(after, apply_plan(json.loads(json.dumps(w)), "A", plan, actions))
        baseline = ActionValidator.run(w, "A", [END])
        result = ActionValidator.run(w, "A", [dict(type="RESEARCH", tech="Archiv"), END])
        self.assertEqual(baseline["civs"]["A"]["science"] - result["civs"]["A"]["science"],
                         TECH["Archiv"][0])
        self.assertEqual(result["civs"]["A"]["tech"].count("Archiv"), 1)

    def test_large_map_wealthy_ai_builds_and_steers_scout_to_unexplored(self):
        from engine.strategy import _move, _production
        w = new_hex(19, map_size="large", human_player=None, culture=True, disease=True)
        # Wealthy multi-city empire with high upkeep must still order profitable/useful buildings.
        w["civs"]["C"]["gold"] = 800
        w["civs"]["C"]["tech"] = ["Maurer", "Gilde", "Archiv", "Optik", "Mechanik"]
        w["active"] = "C"
        town_c = next(iter(owned(w, "C", "cities").values()))
        town_c["buildings"] = ["Akademie", "Kornspeicher", "Kaserne", "Stadtmauer", "Brunnen"]
        # Add extra cities so upkeep rises cleanly.
        for extra_p in (29, 79, 76):
            if str(extra_p) not in w["cities"] and w["tiles"][extra_p] not in ("Meer", "Gebirge"):
                w["cities"][str(extra_p)] = dict(
                    c="C", p=extra_p, name=f"Stadt{extra_p}", pop=6, hp=12,
                    food=0, work=0, build=None, queue=[], queueWork=[],
                    buildings=["Akademie", "Kornspeicher", "Kaserne", "Brunnen"],
                    wonders=[], domain=[], culture=0, specialists={},
                )
        produce_opts = [a for a in legal(w, "C") if a["type"] == "PRODUCE"]
        choice = _production(w, "C", "RESEARCH", produce_opts)
        self.assertIsNotNone(choice)
        # When local frontier is 0, scout should steer toward nearest reachable unexplored tile via BFS.
        from collections import deque
        from engine.game import borders, neighbors, passable, sight
        scout_id, scout = next((i, u) for i, u in owned(w, "C", "units").items() if u["k"] == "Bote")
        land = borders(w)
        seen_c = sight(w, "C")
        dist = {scout["p"]: 0}
        q = deque([scout["p"]])
        while q:
            cur = q.popleft()
            for nb in neighbors(w, cur):
                owner = land.get(nb, (None, None))[1]
                if nb not in dist and passable(w, nb) and owner in (None, "C"):
                    dist[nb] = dist[cur] + 1
                    q.append(nb)
        target_p = next(p for p, d in sorted(dist.items(), key=lambda kv: -kv[1]) if d >= 5 and p not in seen_c)
        w["civs"]["C"]["explored"] = [p for p in range(len(w["tiles"])) if p != target_p]
        moves = [a for a in legal(w, "C") if a["type"] == "MOVE" and a["unit"] == scout_id]
        self.assertTrue(moves)
        # Compute BFS distance from target_p back toward scout's legal destinations.
        rev = {target_p: 0}
        rq = deque([target_p])
        while rq:
            cur = rq.popleft()
            for nb in neighbors(w, cur):
                owner = land.get(nb, (None, None))[1]
                if nb not in rev and passable(w, nb) and owner in (None, "C"):
                    rev[nb] = rev[cur] + 1
                    rq.append(nb)
        chosen = _move(w, "C", "RESEARCH", None, moves)
        self.assertIsNotNone(chosen)
        assert chosen is not None
        self.assertLess(rev[chosen["to"]], rev[scout["p"]])
