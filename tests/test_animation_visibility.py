import unittest
from unittest.mock import patch

import app
from engine import game


class AnimationVisibility(unittest.TestCase):
    def test_kill_of_own_unit_visible_but_hidden_targets_and_orders_stay_private(self):
        world = game.new_hex(19, network=True)
        world["player"] = "A"
        del world["units"]["A1"]
        game.spawn(world, "B", 37, "Wache")
        attack = dict(type="ATTACK", unit="B4", target="units:A1")
        event = dict(actor="B", actions=[
            attack, dict(attack, target="units:C1"), dict(attack, unit="B1"),
            dict(type="RESEARCH", tech="Bogen"),
        ])
        with patch.object(app, "last_reason", return_value=None):
            frame = app.view("animation", 1, "human", world, event)
        self.assertNotIn("actions", frame["event"])
        self.assertEqual(frame["v"]["animationActions"], [attack])
