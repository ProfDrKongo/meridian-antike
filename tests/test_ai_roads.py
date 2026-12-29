"""Worker planning tested against actual engine move, build and trade rules."""
from copy import deepcopy
import unittest

from engine import game
from engine.ai_roads import worker_action
from rules.catalog import END


def _corridor():
    world = game.new_hex(19)
    world["resources"] = {}
    world["tiles"] = ["Aue"] * len(world["tiles"])
    game.city(world, "A", 42)  # Memphis 37 -> own ring 38 -> neutral 39,40 -> ring 41
    return world


def _turn(world):
    scratch = world
    actions = []
    for _ in range(2):
        order = worker_action(scratch, "A", game.legal(scratch, "A"))
        if order is None:
            break
        actions.append(order)
        scratch = game.ActionValidator.run(scratch, "A", [order], False)
    world = game.ActionValidator.run(world, "A", actions + [END])
    for c in "BCD":
        world = game.ActionValidator.run(world, c, [END])
    return world


class WorkerPlanning(unittest.TestCase):
    def test_builds_real_contiguous_caravan_then_preserves_it(self):
        w = _corridor()
        for _ in range(9):
            w = _turn(w)
        self.assertTrue(all(game.road_at(w, p) for p in (38, 39, 40, 41)))
        self.assertEqual(len(game.road_trade_routes(w, "A")), 1)
        self.assertGreater(game.economy_summary(w, "A")["road_trade_income"], 0)
        self.assertIsNotNone(game.improvement_at(w, 41))

    def test_repairs_the_missing_segment(self):
        w = _corridor()
        w["roads"] = {str(p): dict(civ="A", pillaged=p == 39) for p in range(38, 42)}
        w["units"]["A3"]["p"] = 39
        self.assertFalse(game.road_trade_routes(w, "A"))
        self.assertEqual(worker_action(w, "A", game.legal(w, "A")),
                         dict(type="BUILD", unit="A3", improvement="REPAIR"))
        self.assertTrue(game.road_trade_routes(_turn(w), "A"))

    def test_resource_first_and_no_neutral_build_when_disabled(self):
        w = _corridor()
        w["rules"]["allow_outside_borders"] = False
        w["resources"]["36"] = "Weizen"
        options = game.legal(w, "A")
        action = worker_action(w, "A", options)
        self.assertEqual(action, dict(type="BUILD", unit="A3", improvement="FARM"))
        self.assertEqual(action, worker_action(w, "A", list(reversed(options))))
        self.assertIsNone(worker_action(w, "A", []))
        w["units"]["A3"]["p"] = 39
        self.assertEqual((worker_action(w, "A", game.legal(w, "A")) or {}).get("type"), "MOVE")

    def test_unknown_terrain_and_enemy_do_not_change_orders(self):
        w = game.new_hex(19, map_size="large")
        other = deepcopy(w)
        hidden = set(range(len(w["tiles"]))) - game.sight(w, "A") - set(w["civs"]["A"]["explored"])
        for p in hidden:
            other["tiles"][p] = "Meer"
        other["units"]["B1"]["p"] = min(hidden)
        self.assertEqual(worker_action(w, "A", game.legal(w, "A")),
                         worker_action(other, "A", game.legal(other, "A")))
        self.assertEqual(w["improvements"], {})
        self.assertEqual(w["roads"], {})
