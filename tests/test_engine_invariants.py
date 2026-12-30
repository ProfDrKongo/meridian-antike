"""Regression checks for legal end-of-turn states and public views."""
import math
import unittest
from unittest.mock import patch

import app
from engine import game, naval, strategy
from scripts.benchmark_ai import mandate


class HitPoints(unittest.TestCase):
    def test_settler_recruited_with_bonuses_and_healed_in_both_views(self):
        for buildings, expected in ((["Kaserne"], 10), (["Kaserne", "Arsenal"], 11)):
            w = game.new_hex(19, culture=True)
            w["player"] = "A"
            w["cities"]["37"].update(buildings=buildings, build="Siedler", work=100)
            game.finish(w, "A")
            u = w["units"]["A4"]
            self.assertEqual((u["k"], u["hp"], game.unit_max_hp(u)), ("Siedler", expected, expected))
            u["hp"] -= 1
            w["active"] = "A"
            game.finish(w, "A")
            self.assertEqual(u["hp"], expected)
            with patch.object(app, "last_reason", return_value=None):
                for mode in ("human", "arena"):
                    frame = app.view("hp", 0, mode, w, {})
                    self.assertEqual(frame["v"]["units"]["A4"]["maxHp"], expected)
            self.assertNotIn("maxHp", u)

    def test_visible_enemies_keep_tuple_layout_and_bonus_limit(self):
        w = game.new_hex(19)
        w["player"] = "A"
        game.spawn(w, "B", 37, "Wache", bonus_hp=2)
        with patch.object(app, "last_reason", return_value=None):
            v = app.view("hp", 0, "human", w, {})["v"]
        self.assertIn(["units:B4", "B", 37, "Wache", 10], v["visibleEnemies"])
        self.assertEqual(v["visibleMaxHp"]["units:B4"], 10)

class LongGames(unittest.TestCase):
    def assert_world(self, w):
        for uid, u in w["units"].items():
            if u.get("loaded_in"):
                ship = w["units"][u["loaded_in"]]
                self.assertIn(uid, ship["cargo_ids"])
                self.assertEqual((u["p"], u["c"]), (ship["p"], ship["c"]))
                self.assertFalse(game.is_water_unit(u["k"]))
            else:
                self.assertTrue(game.unit_can_enter(w, u["c"], u["k"], u["p"]), (uid, u))
            if u.get("cargo_ids"):
                self.assertLessEqual(naval.ship_cargo_used(w, u), naval.ship_capacity(w, u["c"], u["k"]))
                for passenger in u["cargo_ids"]:
                    self.assertEqual(w["units"][passenger]["loaded_in"], uid)
            self.assertTrue(0 <= u["hp"] <= game.unit_max_hp(u), (uid, u))
        for town in w["cities"].values():
            self.assertTrue(0 <= town["hp"] <= game.city_max_hp(w, town), town)
            for value in (town["pop"], town["food"], town["work"], town.get("culture", 0),
                          *town.get("queueWork", ())):
                self.assertTrue(math.isfinite(value) and value >= 0, town)
        for c, civ in w["civs"].items():
            for key in ("gold", "science"):
                value = civ[key]
                self.assertTrue(math.isfinite(value) and value >= 0, (c, key, value))

    def scenario(self, seed, disease):
        w = game.new_hex(seed, human_player=None, network=True, culture=True, disease=disease)
        w["sandbox_continue"] = True
        capital = w["units"]["A1"]["p"]
        sea = next(p for p in range(len(w["tiles"]))
                   if naval.is_coastal_water(w, p))
        game.spawn(w, "A", sea, "Nil-Bote")
        # A vulnerable outpost guarantees a real capture without eliminating B.
        outpost = next(p for p in game.neighbors(w, capital) if game.passable(w, p)
                       and all(u["p"] != p for u in w["units"].values()))
        game.city(w, "B", outpost)
        w["cities"][str(outpost)]["hp"] = 1
        game._apply_diplomacy_offer(w, "A", "B", "WAR")
        self.assertIn(game.pair("A", "B"), w["wars"])
        attack = dict(type="ATTACK", unit="A1", target=f"cities:{outpost}")
        w = game.ActionValidator.run(w, "A", [attack], complete=False)
        self.assertEqual(w["cities"][str(outpost)]["c"], "A")
        game._apply_diplomacy_offer(w, "B", "A", "PEACE")
        game._apply_diplomacy_offer(w, "A", "B", "PEACE")
        self.assertNotIn(game.pair("A", "B"), w["wars"])
        town = w["cities"][str(capital)]
        town["pop"] = 4
        if disease:
            town["disease"]["grace"] = 0
            town["disease"]["risk"]["cholera"] = 95
        for turn in range(1, 61):
            with self.subTest(turn=turn):
                # Sample the arena AI across eras. Every turn still runs the full economy.
                for c in sorted(w["civs"]):
                    self.assertEqual((w["round"], w["active"]), (turn, c))
                    if turn in (4, 17, 33, 54):
                        plan = mandate(w, c)
                        w = strategy.apply_plan(w, c, plan, strategy.expand(w, c, plan))
                    else:
                        game.finish(w, c)
                self.assertEqual(w["round"], turn + 1)
                self.assert_world(w)
                if turn == 1:
                    self.assertEqual(w["cities"][str(capital)].get("disease", {}).get("crises", 0),
                                     int(disease))

    def test_sixty_rounds_per_seed_and_disease_mode(self):
        for seed in (19, 43):
            for disease in (False, True):
                with self.subTest(seed=seed, disease=disease):
                    self.scenario(seed, disease)
