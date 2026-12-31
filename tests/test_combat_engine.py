"""Shared legality, combat resolution, conquest and replay compatibility."""
from copy import deepcopy
import json
import unittest

from engine import game
from rules.catalog import END


def recruit(w, side, p, kind):
    game.spawn(w, side, p, kind)
    return next(reversed(w["units"]))


def strike(uid, target):
    return dict(type="ATTACK", unit=uid, target=target)


def run(w, order):
    return game.ActionValidator.run(w, w["active"], [order], complete=False)


class CombatEngine(unittest.TestCase):
    def setUp(self):
        w = game.new_hex(19, human_player="E", culture=True, disease=True)
        w.update(units={}, active="E", wars=["BE"], player="E")
        self.w = w

    def test_advance_breach_and_capture_with_retreat_and_transfer(self):
        w = self.w
        game.city(w, "B", 80)  # Keep a Persian retreat destination after capture.
        town = w["cities"]["31"]
        town.update(hp=10, pop=5, culture=70, domain=[47], build="Wache", work=5,
                    buildings=["Stadtmauer"], wonders=["Große Mauer"], queue=["Bote"],
                    queueWork=[0], specialists=["Gelehrter"], disease_measure="QUARANTINE")
        w["wonders_built"]["Große Mauer"] = dict(civ="B", city="31", round=1)
        guard = recruit(w, "B", 31, "Wache")
        w["units"][guard]["fortified"] = True
        uid = recruit(w, "E", 47, "Holkan")
        w = run(w, dict(type="MOVE", unit=uid, to=48))
        self.assertEqual(game.borders(w)[48][1], "B")
        city_attack = strike(uid, "cities:31")
        with self.assertRaisesRegex(ValueError, "bereits gehandelt"):
            run(w, city_attack)
        # Cycle all sides and attack with a fresh unit from the occupied frontier.
        for _ in range(len(w["civs"])):
            w = game.ActionValidator.run(w, w["active"], [END])
        self.assertEqual(w["active"], "E")
        town = w["cities"]["31"]
        town["hp"] = game.city_max_hp(w, town)
        siege = strike(recruit(w, "E", 48, "Katapult"), "cities:31")
        self.assertEqual(game.attack_damage(w, "E", siege), 3)
        town["hp"] //= 2
        self.assertEqual(game.attack_damage(w, "E", siege), 5)
        w = run(w, siege)
        w["cities"]["31"]["hp"] = 1
        before = deepcopy(w["cities"]["31"]["disease"])
        won = run(w, city_attack)
        self.assertEqual(won, run(json.loads(json.dumps(w)), city_attack))
        city = won["cities"]["31"]
        self.assertEqual((city["c"], city["pop"], city["culture"], city["domain"]), ("E", 5, 0, []))
        self.assertEqual(city["disease"], before)
        self.assertNotIn("disease_measure", city)
        self.assertEqual(won["wonders_built"]["Große Mauer"]["civ"], "E")
        self.assertFalse(any(city[k] for k in ("build", "buildings", "queue", "queueWork", "specialists")))
        self.assertIn(won["units"][guard]["p"], game.neighbors(won, 31))
        self.assertFalse(won["units"][guard]["fortified"])
        self.assertIn(city["name"], won["diplomacy"]["B|E"]["last_summary"])

    def test_encircled_garrison_surrenders_without_illegal_piece(self):
        w = self.w
        game.city(w, "B", 80)
        guard = recruit(w, "B", 31, "Wache")
        w["units"][guard]["fortified"] = True
        w["cities"]["31"]["hp"] = 1
        for p in game.neighbors(w, 31):
            w["tiles"][p] = "Gebirge"
        w["tiles"][48] = "Aue"
        attack = strike(recruit(w, "E", 48, "Wache"), "cities:31")
        self.assertNotIn(guard, run(w, attack)["units"])

    def test_illegal_attack_reasons_are_specific_and_do_not_mutate(self):
        w = self.w
        uid = recruit(w, "E", 48, "Wache")
        victim = recruit(w, "B", 31, "Wache")
        attack = strike(uid, "units:" + victim)
        cases = [
            (dict(wars=[]), {}, attack, "Krieg"),
            ({}, dict(used=True), attack, "bereits gehandelt"),
            ({}, dict(loaded_in="E9", used=True), attack, "an Bord"),
            ({}, dict(k="Siedler"), attack, "nicht angreifen"),
            ({}, dict(p=100), attack, "Reichweite"),
            ({}, {}, strike(uid, "units:B999"), "Ungültiges Angriffsziel"),
            ({}, {}, strike(uid, "cities:31"), "Garnison"),
        ]
        for top, fields, action, reason in cases:
            with self.subTest(reason=reason):
                world = deepcopy(w)
                world.update(top)
                world["units"][uid].update(fields)
                prior = deepcopy(world)
                self.assertNotIn(action, game.legal(world, "E"))
                with self.assertRaisesRegex(ValueError, reason):
                    run(world, action)
                self.assertEqual(prior, world)

    def test_flanking_requires_distinct_approach_and_legacy_rules_replay(self):
        w = self.w
        w["tiles"][48], w["tiles"][31] = "Aue", "Hügel"
        actor = recruit(w, "E", 48, "Wache")
        victim = recruit(w, "B", 31, "Wache")
        action = strike(actor, "units:" + victim)
        support = recruit(w, "E", 48, "Wache")
        self.assertEqual(game.attack_damage(w, "E", action), 3)
        legacy = deepcopy(w)
        del legacy["combat_version"]
        self.assertEqual(game.attack_damage(legacy, "E", action), 4)
        w["units"][support]["p"] = next(q for q in game.neighbors(w, 31)
                                         if game.distance_on(w, q, 48) > 1)
        self.assertEqual(game.attack_damage(w, "E", action), 4)
        after = run(w, action)
        self.assertEqual(after["units"][victim]["hp"], 4)
        w["units"][support]["loaded_in"] = "E9"
        self.assertEqual(game.attack_damage(w, "E", action), 3)

    def test_cavalry_rough_terrain_and_control_zone(self):
        w = self.w
        w["tiles"] = ["Aue"] * len(w["tiles"])
        actor = recruit(w, "E", 47, "Reiter")
        victim = recruit(w, "B", 31, "Wache")
        options = game.legal(w, "E")
        self.assertIn(dict(type="MOVE", unit=actor, to=48), options)
        self.assertNotIn(dict(type="MOVE", unit=actor, to=49), options)
        w["units"][actor]["p"] = 48
        action = strike(actor, "units:" + victim)
        self.assertIn(action, game.legal(w, "E"))
        for terrain in ("Sumpf", "Fluss"):
            w["tiles"][48] = terrain
            self.assertEqual(game.attack_damage(w, "E", action), 4)
