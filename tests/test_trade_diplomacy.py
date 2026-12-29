"""Paired contacts, trade lifecycle and audit through the human API."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

import app
from audit import verify
from engine import contracts
from engine.game import ActionValidator, borders, legal, new_hex, register_diplomacy_contacts, spawn
from rules.catalog import END
from rules.maps import MAP_SIZES


def market(size="medium"):
    w = new_hex(19, map_size=size, culture=True, disease=True)
    w["player"] = "A"
    w["civs"]["A"]["known"] = ["B"]
    register_diplomacy_contacts(w, "A")
    for side, good, terrain, kind in (("A", "Eisen", "Hügel", "MINE"),
                                      ("B", "Seide", "Aue", "WORKS")):
        p = next(p for p, (town, c) in borders(w).items() if c == side and p != town)
        w["tiles"][p] = terrain
        w["resources"][str(p)] = good
        w["improvements"][str(p)] = dict(kind=kind, built_round=1)
    return w


class TradeDiplomacy(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db = patch.object(app, "DB", Path(tmp.name) / "trade.db")
        db.start()
        self.addCleanup(db.stop)
        self.client = TestClient(app.app, headers={"X-Meridian": "1"})
        self.addCleanup(self.client.close)

    def test_neutral_first_message_persists_once_and_is_mutual(self):
        w = new_hex(19)
        w["player"] = "A"
        app.save("chat", 0, "human", w, {})
        with patch.object(app, "diplomacy_chat", AsyncMock(return_value=dict(reply="Gruß", relation_delta=0))):
            for _ in range(2):
                response = self.client.post("/api/diplomacy/chat", json=dict(
                    game="chat", other_civ="B", message="Hallo", history=[]))
                self.assertEqual(response.status_code, 200)
        after = app.load("chat")[2]
        self.assertIn("A", after["civs"]["B"]["known"])
        self.assertIn("B", after["civs"]["A"]["known"])
        self.assertEqual(after["diplomacy"]["A|B"]["met_round"], 1)
        self.assertEqual(verify("chat"), 1)

    def test_trade_preview_commit_cancel_and_replay_on_all_sizes(self):
        for size in MAP_SIZES:
            with self.subTest(size=size):
                w = market(size)
                w["active"] = "B"
                offer = dict(type="DEAL", other="A", give="Seide", take="Eisen")
                w = ActionValidator.run(w, "B", [offer, END])
                for c in "CD":
                    w = ActionValidator.run(w, c, [END])
                self.assertEqual(contracts.trade_balance(w, "B")["exportable"], {})
                self.assertEqual(contracts.supply(w, "B"), {"Seide": 1})
                app.save(size, 0, "human", w, {})
                url = f"/step?game={size}&n=0"
                buy = dict(offer, other="B")
                for suffix in ("&preview=true", ""):
                    res = self.client.post(url + suffix, json=[buy])
                    self.assertEqual(res.status_code, 200, res.text[:200])
                    view = res.json()["v"]
                    self.assertEqual(view["tradeBalance"], dict(domestic={"Eisen": 1},
                                     imports={"Seide": 1}, exports={"Eisen": 1}, exportable={}))
                    self.assertEqual(view["supply"], {"Seide": 1})
                    self.assertEqual(view["luxury"], 1)
                    self.assertEqual(view["contracts"][0]["until"], w["round"] + 5)
                    self.assertEqual(view["diplomacy"]["A|B"]["relation"], 2)
                    if suffix:
                        self.assertEqual(app.load(size)[0], 0)
                self.assertEqual(verify(size), 1)
                signed = app.load(size)[2]
                self.assertEqual(contracts.trade_balance(signed, "B")["imports"], {"Eisen": 1})
                cancel = dict(type="CANCEL_DEAL", other="A")
                closed = ActionValidator.run(signed, "B", [cancel, END])
                self.assertEqual(closed["contracts"], [])
                self.assertEqual(contracts.supply(closed, "A"), {"Eisen": 1})
                self.assertEqual(closed["diplomacy"]["A|B"]["relation"], -1)
                app.save(size, 2, "human", closed, dict(actor="B", actions=[cancel, END]))
                self.assertEqual(verify(size), 2)

    def test_reject_withdraw_and_prepaid_seller_protection(self):
        offer = dict(type="DEAL", other="B", give="Eisen", take="Gold")
        pending = ActionValidator.run(market(), "A", [offer], complete=False)
        for side, other, kind in (("A", "B", "WITHDRAW_DEAL"), ("B", "A", "REJECT_DEAL")):
            pending["active"] = side
            app.save(kind, 0, "human", dict(pending, player=side), {})
            res = self.client.post(f"/step?game={kind}&n=0", json=[dict(type=kind, other=other)])
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json()["v"]["contracts"], [])
            self.assertEqual(verify(kind), 1)
        signed = ActionValidator.run(pending, "B", [dict(offer, other="A")], complete=False)
        self.assertIn(dict(type="CANCEL_DEAL", other="A"), legal(signed, "B"))
        signed["active"] = "A"
        self.assertNotIn(dict(type="CANCEL_DEAL", other="B"), legal(signed, "A"))

    def test_proposals_cannot_be_fabricated_or_redeemed_twice(self):
        app.save("talk", 0, "human", market(), {})
        payload = dict(game="talk", other_civ="B", accept=True)
        for kind in ("OFFER_TRADE", "MAKE_PEACE", "DEMAND_TRIBUTE"):
            res = self.client.post("/api/diplomacy/respond", json=dict(payload, action=kind))
            self.assertEqual(res.status_code, 422)
        demand = self.client.post("/api/diplomacy/action", json=dict(
            game="talk", other_civ="B", action="INSULT"))
        self.assertEqual(demand.json()["triggered_action"], "DEMAND_TRIBUTE")
        for expected in (200, 422):
            res = self.client.post("/api/diplomacy/respond", json=dict(payload, action="DEMAND_TRIBUTE"))
            self.assertEqual(res.status_code, expected)
        self.assertEqual(app.load("talk")[2]["civs"]["A"]["gold"], 7)
        self.assertEqual(verify("talk"), 2)

    def test_paid_peace_and_truce_are_binding(self):
        w = market()
        w["wars"].append("AB")
        w["diplomacy"]["A|B"]["relation"] = -60
        spawn(w, "B", 47, "Wache")
        app.save("peace", 0, "human", w, {})
        request = dict(game="peace", other_civ="B")
        action = "/api/diplomacy/action"
        peace = self.client.post(action, json=dict(request, action="MAKE_PEACE"))
        self.assertEqual(peace.json()["triggered_action"], "DEMAND_TRIBUTE")
        accepted = self.client.post("/api/diplomacy/respond", json=dict(
            request, action="DEMAND_TRIBUTE", accept=True))
        self.assertEqual(accepted.json()["state"]["v"]["diplomacy"]["A|B"]["status"], "TRUCE")
        self.assertEqual(self.client.post(action, json=dict(request, action="DECLARE_WAR")).status_code, 422)
        self.assertEqual(verify("peace"), 2)

    def test_contact_is_shared_once_and_survives_loss_of_sight(self):
        for size in MAP_SIZES:
            w = new_hex(19, map_size=size)
            w["player"] = "A"
            origin = w["units"]["B1"]["p"]
            w["units"]["B1"]["p"] = w["units"]["A1"]["p"] + 1
            register_diplomacy_contacts(w, "B")
            w["units"]["B1"]["p"] = origin
            w["round"] += 1
            register_diplomacy_contacts(w, "A")
            self.assertEqual(w["diplomacy"]["A|B"]["met_round"], 1)
            self.assertIn("A", w["civs"]["B"]["known"])
            self.assertIn("B", w["civs"]["A"]["known"])
            self.assertEqual(sum(e["other_civ"] == "B" for e in w["diplomacy_queue"]), 1)
