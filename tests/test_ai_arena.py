"""Strategy integration checks with the same validator and plans as the arena."""
import unittest

from engine import game, strategy
from scripts.benchmark_ai import simulate


class ArenaPlanning(unittest.TestCase):
    def test_seed_replays_actions_and_results(self):
        job = (19, "medium", "serf", 2)
        first = simulate(job)
        self.assertEqual(first, simulate(job))
        self.assertEqual([r["civ"] for r in first], list("ABCD"))
        self.assertTrue(all(r["turns"] == 2 and r["winner"] == "Remis" for r in first))
        self.assertEqual(game.ROUND_LIMIT, 60)

    def test_seed_43_settler_does_not_reverse_at_the_frontier(self):
        w = game.new_hex(43, human_player=None, difficulty="serf", culture=True, disease=True)
        game.spawn(w, "A", 19, "Siedler")
        visited = {19}
        for mode in ("EXPAND", "RESEARCH", "DEFEND", "EXPAND", "EXPAND"):
            plan = dict(mode=mode, target=None, expires_turn=w["round"] + 1)
            actions = strategy.expand(w, "A", plan)
            w = strategy.apply_plan(w, "A", plan, actions)
            if len(game.owned(w, "A", "cities")) > 1:
                return
            pos = w["units"]["A4"]["p"]
            self.assertNotIn(pos, visited)
            visited.add(pos)
            for c in "BCD":
                w = game.ActionValidator.run(w, c, [game.END])
        self.fail("No second city after five turns")

    def test_health_precedes_culture_in_exposed_city(self):
        w = game.new_hex(19, human_player=None, culture_victory=True, disease=True)
        town = w["cities"]["37"]
        w["civs"]["A"]["gold"] = 100
        choices = [a for a in game.legal(w, "A") if a["type"] == "PRODUCE"]
        self.assertEqual(strategy._production(w, "A", "RESEARCH", choices)["item"], "Festplatz")
        town["disease"]["risk"]["cholera"] = 65
        self.assertEqual(strategy._production(w, "A", "RESEARCH", choices)["item"], "Brunnen")

    def test_expansion_scales_without_duplicate_settlers(self):
        for level, goal in (("serf", 4), ("emperor", 6)):
            w = game.new_hex(19, map_size="large", human_player=None, difficulty=level)
            self.assertEqual(strategy._city_goal(w, "A"), goal)
            first = next(iter(game.owned(w, "A", "cities").values()))
            p = next(p for p in game.neighbors(w, first["p"]) if game.passable(w, p))
            game.city(w, "A", p)
            plan = dict(mode="EXPAND", target=None, expires_turn=2)
            actions = strategy.expand(w, "A", plan)
            self.assertEqual(sum(a.get("item") == "Siedler" for a in actions), 1)
            game.ActionValidator.run(w, "A", actions)

    def test_serf_accepts_trade_while_defending_without_opening_a_war(self):
        for level in ("serf", "emperor"):
            w = game.new_hex(19, human_player=None, difficulty=level)
            w["civs"]["A"]["known"] = ["B"]
            w["offers"] = [["B", "A", "TRADE"]]
            plan = dict(mode="DEFEND", target=None, expires_turn=2)
            actions = strategy.expand(w, "A", plan)
            self.assertEqual(any(a.get("mode") == "TRADE" for a in actions), level == "serf")
            self.assertFalse(any(a.get("mode") == "WAR" for a in actions))
            game.ActionValidator.run(w, "A", actions)
