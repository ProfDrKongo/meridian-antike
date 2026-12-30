"""Bilateral scores, trade access and diplomatic responses under fog of war."""
from copy import deepcopy
import json
import unittest

from engine import game
from engine.relations import accepts, relation


class Relations(unittest.TestCase):
    def setUp(self):
        self.w = game.new_hex(19, human_player=None, network=True)
        self.w["civs"]["A"]["known"] = ["B"]
        game.register_diplomacy_contacts(self.w, "A")
        self.rec = self.w["diplomacy"]["A|B"]

    def test_signed_pact_and_breach_by_declaration(self):
        self.rec["relation"] = 60
        w, info = game.execute_diplomacy_interaction(self.w, "A", "B", "NON_AGGRESSION")
        self.assertEqual(info["outcome"], "APPLIED")
        self.assertEqual(relation(w, "A", "B")["pactUntil"], w["round"] + 5)
        w, _ = game.execute_diplomacy_interaction(w, "A", "B", "DECLARE_WAR")
        self.assertEqual(relation(w, "B", "A")["factors"]["breaches"], -20)
        self.assertEqual(relation(w, "A", "B")["factors"]["breaches"], 0)

    def test_flattery_cannot_offer_unconnected_trade(self):
        self.rec["relation"] = 60
        w, _ = game.execute_diplomacy_interaction(self.w, "A", "B", "FLATTER")
        self.assertNotIn(["B", "A", "TRADE"], w["offers"])

    def test_only_visible_military_counts_and_free_passage_matters(self):
        w = self.w
        original = relation(w, "A", "B")
        game.spawn(w, "B", 47, "Wache")
        game.spawn(w, "B", 38, "Bote")
        self.assertEqual(original, relation(w, "A", "B"))
        game.city(w, "B", 40)
        game.spawn(w, "B", 38, "Wache")
        factors = relation(w, "A", "B")["factors"]
        self.assertLess(factors["border"], 0)
        self.assertLess(factors["troops"], 0)
        self.rec["open_borders"] = True
        self.assertEqual(relation(w, "A", "B")["factors"]["troops"], 0)

    def test_trade_depends_on_actual_links_without_revealing_hidden_city_ids(self):
        w = self.w
        self.assertFalse(accepts(w, "A", "B", "TRADE"))
        w["tiles"] = ["Aue"] * len(w["tiles"])
        w["roads"] = {str(p): dict(pillaged=False) for p in range(38, 47)}
        self.assertTrue(accepts(w, "A", "B", "TRADE"))
        self.rec["trade_until"] = 4
        details = relation(w, "A", "B")
        self.assertEqual(details["links"], [{"kind": "road", "from": "37", "to": None}])
        self.assertGreater(details["factors"]["trade"], 0)
        w["roads"]["42"]["pillaged"] = True
        self.assertEqual(relation(w, "A", "B")["factors"]["trade"], 0)
        self.assertEqual(relation(w, "A", "B")["links"], [])
        self.rec["trade_until"] = 0
        self.assertFalse(accepts(w, "A", "B", "TRADE"))

    def test_breach_memory_is_directional_and_common_enemies_count_once(self):
        self.w["wars"] = ["AC", "BC", "AX", "BX"]
        self.rec.update(relation=4, breaches={"B": 2})
        state = deepcopy(self.w)
        ab = relation(self.w, "A", "B")
        self.assertEqual(ab["factors"]["commonEnemies"], 8)
        self.assertEqual(ab["factors"]["breaches"], -40)
        self.assertEqual(relation(self.w, "B", "A")["factors"]["breaches"], 0)
        self.assertEqual(ab["score"], sum(ab["factors"].values()))
        self.assertEqual(ab, relation(json.loads(json.dumps(self.w)), "A", "B"))
        self.assertEqual(self.w, state)

    def test_pact_and_truce_deter_even_a_hostile_court(self):
        self.rec.update(relation=-100, pact_until=3, breaches={"B": 4})
        self.assertEqual(relation(self.w, "A", "B")["score"], -100)
        self.w["round"] = 3
        self.assertFalse(accepts(self.w, "A", "B", "WAR"))
        self.w["round"] = 4
        self.assertTrue(accepts(self.w, "A", "B", "WAR"))
        self.rec["truce_until"] = 5
        self.assertFalse(accepts(self.w, "A", "B", "WAR"))

    def test_fatigue_can_end_war_but_does_not_permanently_change_history(self):
        self.rec.update(relation=-60, war_since=1)
        self.w["wars"] = ["AB"]
        self.assertFalse(accepts(self.w, "A", "B", "PEACE"))
        self.w["round"] = 7
        self.assertTrue(accepts(self.w, "A", "B", "PEACE"))
        self.assertIn("Kriegsmüdigkeit", relation(self.w, "A", "B")["reason"])
        self.assertFalse(accepts(self.w, "A", "B", "PACT"))
        self.w["wars"].clear()
        self.assertEqual(relation(self.w, "A", "B")["score"], -60)

    def test_difficulty_shifts_each_threshold_without_hidden_economic_bonuses(self):
        for level in ("serf", "emperor"):
            w = game.new_hex(19, difficulty=level, human_player=None)
            game.ensure_diplomacy(w)
            rec = w["diplomacy"]["A|B"]
            for score, kind in ((-10, "TRADE"), (12, "PACT"), (-30, "WAR"), (-45, "PEACE")):
                rec["relation"] = score
                w["wars"] = ["AB"] if kind == "PEACE" else []
                self.assertEqual(accepts(w, "A", "B", kind),
                                 level == ("emperor" if kind == "WAR" else "serf"), kind)
