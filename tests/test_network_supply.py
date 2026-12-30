"""Supply, commitments and interrupted routes in network-enabled worlds."""
from copy import deepcopy
import unittest

from engine import contracts, game, network, resources


def market():
    w = game.new_hex(19)
    w["network_version"] = 1
    w["tiles"] = ["Aue"] * len(w["tiles"])
    w["resources"] = {"37": "Kupfer", "42": "Eisen"}
    w["cities"] = {"37": w["cities"]["37"]}
    game.city(w, "B", 42)
    w["civs"]["A"]["known"] = ["B"]
    w["civs"]["B"]["known"] = ["A"]
    w["roads"] = {str(p): dict(civ="A", pillaged=False) for p in (38, 39, 40, 41)}
    return w


def barter(other):
    return dict(type="DEAL", other=other, give="Kupfer", take="Eisen")


class NetworkSupply(unittest.TestCase):
    def test_isolated_city_can_use_local_goods_but_not_export_them(self):
        w = market()
        # A mine next to A's remote city is only usable within that district.
        game.city(w, "A", 71)
        w["tiles"][72] = "Hügel"
        w["resources"]["72"] = "Eisen"
        w["improvements"][72] = dict(kind="MINE", built_round=1)
        w["cities"]["71"]["build"] = "Unsterbliche"
        self.assertEqual(resources.domestic(w, "A"), {"Kupfer": 1})
        self.assertEqual(contracts.supply(w, "A", 71), {"Eisen": 1})
        self.assertEqual(resources.bonus(w, w["cities"]["71"])[1], 1)
        self.assertEqual(contracts.trade_balance(w, "A")["exportable"], {"Kupfer": 1})
        self.assertFalse(any(a.get("give") == "Eisen" for a in contracts.options(w, "A")))
        w["roads"]["54"] = dict(civ="A", pillaged=False)
        self.assertEqual(resources.domestic(w, "A"), {"Kupfer": 1, "Eisen": 1})
        w["roads"]["54"]["pillaged"] = True
        self.assertEqual(contracts.supply(w, "A", 71), {"Eisen": 1})
        self.assertEqual(contracts.supply(w, "A", 37), {"Kupfer": 1})

    def test_pillaged_road_breaks_deal_without_exposing_other_stock(self):
        w = market()
        self.assertIn(barter("B"), contracts.options(w, "A"))
        hidden = deepcopy(w)
        hidden["resources"].pop("42")
        hidden["civs"]["B"]["gold"] = 0
        self.assertEqual(contracts.options(w, "A"), contracts.options(hidden, "A"))
        w = game.ActionValidator.run(w, "A", [barter("B")], complete=False)
        w["active"] = "B"
        signed = game.ActionValidator.run(w, "B", [barter("A")], complete=False)
        self.assertEqual(contracts.supply(signed, "A"), {"Eisen": 1})
        self.assertEqual(contracts.supply(signed, "B"), {"Kupfer": 1})
        for state in (w, signed):
            state["roads"]["39"]["pillaged"] = True
            self.assertEqual(contracts.supply(state, "A"), {"Kupfer": 1})
            self.assertEqual(contracts.supply(state, "B"), {"Eisen": 1})
            self.assertEqual(contracts.trade_balance(state, "A")["imports"], {})
            self.assertNotIn(barter("A"), contracts.options(state, "B"))
            self.assertEqual(resources.view(state, "B", game.sight(state, "B"))["contracts"], [])
            contracts.cleanup(state)
            self.assertEqual(state["contracts"], [])
            state["active"] = "A"
            with self.assertRaises(ValueError):
                game.ActionValidator.run(state, "A", [barter("B")], complete=False)

    def test_harbor_link_can_replace_road_but_not_damaged_port(self):
        w = market()
        w["roads"] = {}
        for p in (38, 39, 40, 41):
            w["tiles"][p] = "Meer"
        for t in w["cities"].values():
            t["buildings"].append("Hafenlager")
        self.assertIn(barter("B"), contracts.options(w, "A"))
        w["cities"]["42"]["harbor_pillaged"] = True
        self.assertNotIn(barter("B"), contracts.options(w, "A"))
        w["cities"]["42"]["harbor_pillaged"] = False
        w["tiles"][40] = "Aue"
        self.assertFalse(network.connected(w, "A", "B"))

    def test_persian_bonus_needs_real_route_in_new_worlds(self):
        w = market()
        town = w["cities"]["42"]
        town["buildings"].append("Satrapenpalast")
        self.assertEqual(resources.bonus(w, town)[2], 1)
        w["roads"]["39"]["pillaged"] = True
        self.assertEqual(resources.bonus(w, town)[2], 0)
        del w["network_version"]
        self.assertEqual(resources.bonus(w, town)[2], 1)
        self.assertIn(barter("B"), contracts.options(w, "A"))
