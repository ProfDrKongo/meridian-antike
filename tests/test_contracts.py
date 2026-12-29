"""Resource contract acceptance, scarcity, fog and deterministic replay."""
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import app
from ai.state import StateSerializer
from audit import verify
from engine import contracts
from engine.game import ActionValidator, borders, legal, new, new_hex
from rules.catalog import END


def deal(other, give="Kupfer", take="Eisen"):
    return dict(type="DEAL", other=other, give=give, take=take)


class Contracts(unittest.TestCase):
    def setUp(self):
        w = self.w = new_hex(19)
        self.sites = {}
        for c, name in (("A", "Kupfer"), ("B", "Eisen")):
            p = next(p for p, (town, owner) in borders(w).items() if owner == c and p != town)
            self.sites[c] = str(p)
            w["tiles"][p] = "Hügel"
            w["resources"][str(p)] = name
            w["improvements"][str(p)] = dict(kind="MINE", built_round=1)
            w["civs"][c]["known"] = sorted(set(w["civs"]) - {c})

    def test_barter_exclusive_supply_no_reexport_and_replay(self):
        w = self.w
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "trade.db"):
            app.save("barter", 0, "human", w, {})
            for turn, (actor, other) in enumerate((("A", "B"), ("B", "A")), 1):
                actions = [deal(other), END]
                w = ActionValidator.run(w, actor, actions)
                app.save("barter", turn, "human", w, dict(actor=actor, actions=actions))
                if turn == 1:
                    self.assertEqual(contracts.supply(w, "A"), {"Kupfer": 1})
                    self.assertEqual(contracts.supply(w, "B"), {"Eisen": 1})
            self.assertEqual(verify("barter"), 2)
        self.assertEqual(contracts.supply(w, "A"), {"Eisen": 1})
        self.assertEqual(contracts.supply(w, "B"), {"Kupfer": 1})
        self.assertEqual(StateSerializer.snapshot(w, "C")["contracts"], [])
        self.assertEqual(len(StateSerializer.snapshot(w, "A")["contracts"]), 1)
        w["active"] = "B"
        self.assertEqual(contracts.options(w, "B"), [dict(type="CANCEL_DEAL", other="A")])
        w["improvements"][self.sites["B"]]["pillaged"] = True
        contracts.cleanup(w)
        self.assertEqual(w["contracts"], [])
        self.assertEqual(contracts.supply(w, "A"), {"Kupfer": 1})
        self.assertEqual(contracts.supply(w, "B"), {})

    def test_insolvent_buyer_cannot_pay_and_sale_resets_seller_at_zero(self):
        w = self.w
        offer = deal("B", take="Gold")
        w["civs"]["A"].update(gold=-3, deficit_rounds=4, deficit_streak=4,
                              bankruptcy_level=3, last_bankruptcy_action="alt", economy_notice="alt")
        w = ActionValidator.run(w, "A", [offer], complete=False)
        w["active"] = "B"
        buy = deal("A", take="Gold")
        w["civs"]["B"]["gold"] = -1
        self.assertNotIn(buy, legal(w, "B"))
        with self.assertRaises(ValueError):
            ActionValidator.run(w, "B", [buy], complete=False)
        w["civs"]["B"]["gold"] = contracts.GOLD_PRICE
        paid = ActionValidator.run(w, "B", [buy], complete=False)
        seller = paid["civs"]["A"]
        for key in ("gold", "deficit_rounds", "deficit_streak", "bankruptcy_level"):
            self.assertEqual(seller[key], 0)
        self.assertEqual((seller["last_bankruptcy_action"], seller["economy_notice"]), ("", ""))

    def test_one_payment_no_minting_and_expiry(self):
        w = ActionValidator.run(self.w, "A", [deal("B", take="Gold"), END])
        gold = {c: w["civs"][c]["gold"] for c in ("A", "B")}
        buy = deal("A", take="Gold")
        poor = deepcopy(w)
        poor["civs"]["B"]["gold"] = 2
        with self.assertRaises(ValueError):
            ActionValidator.run(poor, "B", [buy, END])
        signed = ActionValidator.run(w, "B", [buy], complete=False)
        self.assertEqual(signed["civs"]["A"]["gold"], gold["A"] + 3)
        self.assertEqual(signed["civs"]["B"]["gold"], gold["B"] - 3)
        with self.assertRaises(ValueError):
            ActionValidator.run(signed, "B", [buy, END])
        self.assertEqual(contracts.supply(signed, "A"), {})
        self.assertEqual(contracts.supply(signed, "B"), {"Eisen": 1, "Kupfer": 1})
        signed["round"] += 4
        contracts.cleanup(signed)
        self.assertTrue(signed["contracts"][0]["active"])
        signed["round"] += 1
        contracts.cleanup(signed)
        self.assertEqual(signed["contracts"], [])
        self.assertEqual(contracts.supply(signed, "B"), {"Eisen": 1})
        self.assertEqual(signed["civs"]["A"]["gold"], gold["A"] + 3)

    def test_invalid_terms_reservation_and_fog(self):
        w = self.w
        choices = contracts.options(w, "A")
        hidden = deepcopy(w)
        hidden["civs"]["B"]["gold"] = 0
        hidden["improvements"].pop(self.sites["B"])
        self.assertEqual(choices, contracts.options(hidden, "A"))
        for action in (deal("A"), deal("B", give="Seide"), deal("B", take="Kupfer"),
                       deal("B", take="999"), dict(deal("B"), until=999)):
            with self.subTest(action=action), self.assertRaises(ValueError):
                ActionValidator.run(w, "A", [action, END])
        with self.assertRaises(ValueError):
            ActionValidator.run(w, "A", [deal("B"), deal("C"), END])
        offer = ActionValidator.run(hidden, "A", [deal("B"), END])
        self.assertNotIn(deal("A"), legal(offer, "B"))
        offer["round"] += 2
        contracts.cleanup(offer)
        self.assertEqual(offer["contracts"], [])
        self.assertEqual(contracts.options(new(19), "A"), [])

    def test_war_cancels_pending_and_active(self):
        pending = ActionValidator.run(self.w, "A", [deal("B"), END])
        active = ActionValidator.run(pending, "B", [deal("A"), END])
        for w in (pending, active):
            w["active"] = "B"
            result = ActionValidator.run(w, "B", [dict(type="DECLARE_WAR", other="A"), END])
            self.assertEqual(result["contracts"], [])
            self.assertEqual(contracts.supply(result, "A"), {"Kupfer": 1})
            result["active"] = "A"
            self.assertNotIn(deal("B"), legal(result, "A"))

    def test_multiple_sources_and_expiry_on_real_round_boundaries(self):
        w = self.w
        p = next(p for p, (town, owner) in borders(w).items()
                 if owner == "A" and p != town and str(p) != self.sites["A"])
        w["tiles"][p] = "Hügel"
        w["resources"][str(p)] = "Kupfer"
        w["improvements"][str(p)] = dict(kind="MINE", built_round=1)
        w = ActionValidator.run(w, "A", [deal("B", take="Gold"), deal("C", take="Gold"), END])
        for buyer in ("B", "C"):
            w = ActionValidator.run(w, buyer, [deal("A", take="Gold"), END])
        self.assertEqual(len(w["contracts"]), 2)
        self.assertEqual(contracts.supply(w, "A"), {})
        del w["improvements"][str(p)]
        w = ActionValidator.run(w, "D", [END])
        self.assertEqual([d["buyer"] for d in w["contracts"]], ["B"])
        self.assertNotIn("Kupfer", contracts.supply(w, "C"))
        for _ in range(4):
            self.assertEqual(contracts.supply(w, "B")["Kupfer"], 1)
            for actor in "ABCD":
                w = ActionValidator.run(w, actor, [END])
        self.assertEqual(w["round"], 6)
        self.assertEqual(w["contracts"], [])
        self.assertEqual(contracts.supply(w, "A"), {"Kupfer": 1})
