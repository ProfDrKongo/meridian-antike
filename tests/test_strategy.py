import unittest
from copy import deepcopy

from engine.game import ActionValidator, city, contacts, legal, new, new_hex, spawn
from engine.strategy import MODES, apply_plan, expand, needs_strategy
from rules.catalog import END


def plan(mode="IDLE", target=None):
    return {"mode": mode, "target": target, "expires_turn": 6}


def next_round(world):
    """Pass intervening turns until A gets a real turn with updated contacts."""
    for _ in world["civs"]:
        if world["active"] == "A":
            return world
        world = ActionValidator.run(world, world["active"], [END])
    raise AssertionError("A did not become active within one turn cycle")


class StrategyGate(unittest.TestCase):
    def setUp(self):
        self.world = new_hex(19)

    def test_expiry_boundary_and_plan_persistence(self):
        self.assertTrue(needs_strategy(self.world, "A"))
        initial = deepcopy(self.world)
        result = apply_plan(self.world, "A", plan(), [END])
        self.assertEqual(self.world, initial)
        self.assertEqual(result["plans"]["A"], plan())
        world = next_round(result)
        self.assertFalse(needs_strategy(world, "A"))
        self.assertTrue(needs_strategy(world, "B"))
        world["round"] = 5
        self.assertFalse(needs_strategy(world, "A"))
        world["round"] = 6
        self.assertTrue(needs_strategy(world, "A"))

    def test_rejects_bad_plans_and_illegal_actions_without_mutation(self):
        original = deepcopy(self.world)
        for invalid in (plan("UNKNOWN"), dict(plan(), expires_turn=1)):
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    expand(self.world, "A", invalid)
                with self.assertRaises(ValueError):
                    apply_plan(self.world, "A", invalid, [END])
        illegal = {"type": "MOVE", "unit": "B1", "to": 46}
        with self.assertRaises(ValueError):
            apply_plan(self.world, "A", plan(), [illegal, END])
        self.assertEqual(self.world, original)

    def test_only_own_wars_force_replanning(self):
        world = next_round(apply_plan(self.world, "A", plan(), [END]))
        world["wars"] = ["BC"]
        self.assertFalse(needs_strategy(world, "A"))
        world["wars"].append("AB")
        self.assertTrue(needs_strategy(world, "A"))
        world = next_round(apply_plan(world, "A", plan(), [END]))
        self.assertTrue(needs_strategy(world, "A"))

    def test_new_contact_and_incoming_offer_trigger_once(self):
        for other in ("B", "D"):
            with self.subTest(other=other):
                world = next_round(apply_plan(self.world, "A", plan(), [END]))
                self.assertNotIn(other, contacts(world, "A"))
                world["units"][f"{other}2"]["p"] = 36
                self.assertIn(other, contacts(world, "A"))
                self.assertTrue(needs_strategy(world, "A"))
                world = next_round(apply_plan(world, "A", plan(), [END]))
                self.assertFalse(needs_strategy(world, "A"))
                world["offers"].append(["A", other, "TRADE"])
                self.assertFalse(needs_strategy(world, "A"))
                world["offers"] = [[other, "A", "TRADE"]]
                self.assertTrue(needs_strategy(world, "A"))
                world = next_round(apply_plan(world, "A", plan(), [END]))
                self.assertFalse(needs_strategy(world, "A"))

    def test_scout_contact_during_routine_is_seen_on_next_turn(self):
        self.world["units"]["B2"]["p"] = 42
        move = {"type": "MOVE", "unit": "A2", "to": 39}
        world = apply_plan(self.world, "A", plan("EXPAND"), [move, END])
        self.assertIn("B", world["civs"]["A"]["known"])
        self.assertTrue(needs_strategy(next_round(world), "A"))

    def test_loss_of_city_triggers_even_after_peace(self):
        city(self.world, "A", 40)
        world = next_round(apply_plan(self.world, "A", plan(), [END]))
        self.assertFalse(needs_strategy(world, "A"))
        del world["cities"]["40"]
        self.assertTrue(needs_strategy(world, "A"))


class StrategyExpansion(unittest.TestCase):
    def test_all_modes_are_pure_deterministic_and_sequentially_legal(self):
        self.assertEqual(set(MODES), {"EXPAND", "ATTACK", "DEFEND", "RESEARCH", "DIPLOMACY", "IDLE"})
        for factory in (new_hex, new):
            world = factory(19)
            for civ in world["civs"]:
                for mode in MODES:
                    with self.subTest(factory=factory.__name__, civ=civ, mode=mode):
                        strategy = plan(mode)
                        original = deepcopy(world)
                        actions = expand(world, civ, strategy)
                        self.assertEqual(actions, expand(world, civ, strategy))
                        self.assertEqual(world, original)
                        self.assertEqual(strategy, plan(mode))
                        self.assertEqual(actions[-1], END)
                        self.assertEqual(actions.count(END), 1)
                        # Validator recomputes legal() after each individual action.
                        ActionValidator.run(world, civ, actions)
                world = ActionValidator.run(world, civ, [END])

    def test_every_mode_can_pass_when_no_action_is_possible(self):
        world = new_hex(19)
        world["civs"]["A"].update(gold=0, goal="Bogen")
        for town in world["cities"].values():
            if town["c"] == "A":
                # A running order blocks free production; 0 gold blocks rush-buy.
                town.update(build="Wache", work=0)
        for unit in world["units"].values():
            unit["used"] = True
        available = legal(world, "A")
        self.assertEqual(
            [action for action in available if action["type"] not in ("ECONOMY_POLICY", "DISBAND")],
            [END],
        )
        for mode in MODES:
            with self.subTest(mode=mode):
                self.assertEqual(expand(world, "A", plan(mode, "unknown")), [END])

    def test_legal_targets_honored_and_options_refreshed_after_declaration(self):
        world = new_hex(19)
        world["units"]["B1"]["p"] = 36
        research = expand(world, "A", plan("RESEARCH", "Bogen"))
        self.assertIn({"type": "RESEARCH", "tech": "Bogen"}, research)
        actions = expand(world, "A", plan("ATTACK", "B"))
        declaration = {"type": "DIPLOMACY", "mode": "WAR", "other": "B"}
        self.assertIn(declaration, actions)
        attack = next(a for a in actions if a["type"] == "ATTACK")
        self.assertNotIn(attack, legal(world, "A"))
        self.assertLess(actions.index(declaration), actions.index(attack))
        ActionValidator.run(world, "A", actions)

    def test_choices_match_strategy_when_opportunities_exist(self):
        world = new_hex(19)
        spawn(world, "A", 40, "Siedler")
        world["units"]["B1"]["p"] = 36
        world["wars"] = ["AB"]
        world["civs"]["A"]["known"] = ["B", "C"]
        world["offers"] = [["C", "A", "TRADE"]]
        for mode, target, expected in (
                ("EXPAND", None, "FOUND_CITY"), ("RESEARCH", None, "RESEARCH"),
                ("ATTACK", "B", "ATTACK"), ("DEFEND", "B", "ATTACK"),
                ("DIPLOMACY", "C", "DIPLOMACY")):
            with self.subTest(mode=mode):
                actions = expand(world, "A", plan(mode, target))
                ActionValidator.run(world, "A", actions)
                self.assertIn(expected, [action["type"] for action in actions])
        self.assertEqual(expand(world, "A", plan()), [END])
