import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine import disease
from engine.game import (ActionValidator, borders, city, distance_on, finish, income, neighbors,
                         new_hex, passable, tile_yields, work_breakdown)
from rules import disease as rules
from rules.catalog import END


def owned_cells(w, t):
    land = borders(w)
    return [p for p in neighbors(w, t["p"]) if land.get(p, (None,))[0] == t["p"]]


def set_pasture(w, p, pillaged=False):
    entry = {"kind": "PASTURE", "built_round": 1}
    if pillaged:
        entry["pillaged"] = True
    w.setdefault("improvements", {})[str(p)] = entry


def healthy_income(w, t):
    return income(w, dict(t, disease=disease.initial()))


class DiseaseRules(unittest.TestCase):
    def test_thresholds_are_39_40_59_60_99_100(self):
        self.assertEqual([disease.level(v) for v in (0, 39, 40, 59, 60, 99, 100)],
                         ["calm", "calm", "signs", "signs", "warning", "warning", "crisis"])

    def test_hygiene_formula_and_cholera_boundaries(self):
        self.assertEqual(disease.hygiene(dict(pop=4, buildings=[])), 40)
        self.assertEqual(disease.hygiene(dict(pop=4, buildings=["Brunnen"])), 65)
        self.assertEqual(disease.hygiene(dict(pop=4, buildings=["Brunnen", "Abwasserkanal"])), 85)
        self.assertEqual(disease.hygiene(dict(pop=9, buildings=[])), 0)
        self.assertEqual(disease.hygiene(dict(pop=1, buildings=["Brunnen", "Abwasserkanal"])), 100)
        # Vorschau für den nächsten Bevölkerungsanstieg.
        self.assertEqual(disease.hygiene(dict(pop=4, buildings=[]), growth=1), 30)
        self.assertEqual([disease.cholera(v) for v in (0, 29, 30, 49, 50, 100)], [20, 20, 10, 10, 0, 0])

    def test_rainy_season_covers_rounds_5_to_8_of_every_cycle(self):
        self.assertEqual([disease.rainy(r) for r in range(1, 17)],
                         [False] * 4 + [True] * 4 + [False] * 4 + [True] * 4)

    def test_decay_without_trigger_never_goes_below_zero(self):
        idle = dict.fromkeys(rules.KEYS, 0)
        state = disease.initial()
        state["grace"] = 0
        state["risk"]["pest"] = 30
        self.assertEqual(disease.changes(state, idle), {"pest": -10, "malaria": 0, "cholera": 0})
        empty = disease.initial()
        empty["grace"] = 0
        self.assertEqual(disease.changes(empty, idle), idle)

    def test_shield_turns_growth_into_decline(self):
        state = disease.initial()
        state["grace"] = 0
        state["risk"]["pest"] = 30
        state["shield"]["pest"] = 2
        self.assertEqual(disease.changes(state, {"pest": 10, "malaria": 0, "cholera": 0})["pest"], -10)

    def test_tie_break_uses_warned_rounds_then_fixed_order(self):
        state = disease.initial()
        state["grace"] = 0
        state["risk"].update(pest=80, malaria=80)
        self.assertEqual(disease.focus(state, state["risk"]), "pest")
        state["warned"].update(pest=1, malaria=4)
        self.assertEqual(disease.focus(state, state["risk"]), "malaria")
        deltas = disease.changes(state, {"pest": 10, "malaria": 10, "cholera": 0})
        self.assertEqual((deltas["pest"], deltas["malaria"], deltas["cholera"]), (0, 10, 0))

    def test_other_bars_pause_at_most_80(self):
        state = disease.initial()
        state["grace"] = 0
        state["risk"].update(pest=80, malaria=80, cholera=70)
        deltas = disease.changes(state, {"pest": 10, "malaria": 10, "cholera": 10})
        self.assertEqual(deltas, {"pest": 10, "malaria": 0, "cholera": 10})
        for _ in range(4):
            for key in rules.KEYS:
                state["risk"][key] += disease.changes(
                    state, {"pest": 10, "malaria": 10, "cholera": 10})[key]
        self.assertEqual(state["risk"]["pest"], 100)
        self.assertLessEqual(state["risk"]["malaria"], rules.PAUSE_AT)
        self.assertLessEqual(state["risk"]["cholera"], rules.PAUSE_AT)


class DiseaseMap(unittest.TestCase):
    def test_swamps_only_with_disease_option_and_never_in_start_rings(self):
        for seed in range(20):
            with self.subTest(seed=seed):
                off = new_hex(seed)
                on = new_hex(seed, disease=True)
                self.assertEqual(on, new_hex(seed, disease=True))
                self.assertFalse(disease.enabled(off))
                self.assertTrue(disease.enabled(on))
                self.assertNotIn("Sumpf", off["tiles"])
                changed = {p for p in range(len(off["tiles"])) if on["tiles"][p] != off["tiles"][p]}
                self.assertEqual(len(changed), rules.SUMP_SITES)
                self.assertEqual(on["resources"], off["resources"])
                starts = {cell for town in off["cities"].values()
                          for cell in (town["p"], *neighbors(off, town["p"]))}
                for p in changed:
                    self.assertEqual(on["tiles"][p], "Sumpf")
                    self.assertIn(off["tiles"][p], ("Aue", "Wüste", "Forst"))
                    self.assertNotIn(p, starts)
                    self.assertTrue(passable(on, p))
                    self.assertEqual(tile_yields(on, p), [1, 0, 0, 1])
                    self.assertTrue(any(off["tiles"][q] in ("Fluss", "Meer")
                                        for q in neighbors(on, p)))


class DiseaseTriggers(unittest.TestCase):
    def setUp(self):
        self.w = new_hex(19, disease=True)
        self.t = next(town for town in self.w["cities"].values() if town["c"] == "A")
        self.t["disease"]["grace"] = 0
        self.cells = owned_cells(self.w, self.t)

    def test_only_owned_cells_within_distance_one_and_no_pillaged_pasture(self):
        far = next(p for p in range(len(self.w["tiles"]))
                   if distance_on(self.w, self.t["p"], p) == 2
                   and p not in borders(self.w) and passable(self.w, p))
        set_pasture(self.w, far)
        self.w["tiles"][far] = "Sumpf"
        self.assertEqual(disease.triggers(self.w, self.t),
                         {"pest": 0, "malaria": 0, "cholera": 0})
        set_pasture(self.w, self.cells[0])
        self.w["tiles"][self.cells[1]] = "Sumpf"
        self.t["pop"] = 1
        self.assertEqual(disease.triggers(self.w, self.t),
                         {"pest": 10, "malaria": 10, "cholera": 0})
        # Ab drei Einwohnern verdoppelt sich der Weideauslöser.
        self.t["pop"] = 3
        self.assertEqual(disease.triggers(self.w, self.t)["pest"], 20)
        # Mehrere Sümpfe zählen einmal; Regenzeit Runden 5-8 verdoppelt.
        self.w["tiles"][self.cells[2]] = "Sumpf"
        self.assertEqual(disease.triggers(self.w, self.t)["malaria"], 10)
        self.w["round"] = 5
        self.assertEqual(disease.triggers(self.w, self.t)["malaria"], 20)
        self.w["round"] = 9
        self.assertEqual(disease.triggers(self.w, self.t)["malaria"], 10)
        # Geplünderte Weide und ruhende Stadt lösen nichts aus.
        set_pasture(self.w, self.cells[0], pillaged=True)
        self.assertEqual(disease.triggers(self.w, self.t)["pest"], 0)
        set_pasture(self.w, self.cells[0])
        self.t["disease"]["paused"] = True
        self.assertEqual(disease.triggers(self.w, self.t)["pest"], 0)

    def test_cholera_comes_from_missing_hygiene(self):
        self.t["pop"] = 4
        self.assertEqual(disease.triggers(self.w, self.t)["cholera"], 10)
        self.t["pop"] = 6
        self.assertEqual(disease.triggers(self.w, self.t)["cholera"], 20)
        self.t["pop"] = 5
        self.t["buildings"] = [rules.WELL]
        self.assertEqual(disease.triggers(self.w, self.t)["cholera"], 0)


class DiseaseClock(unittest.TestCase):
    def test_grace_three_crisis_turns_three_recovery_turns_and_relapse(self):
        w = new_hex(19, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        s = t["disease"]
        cells = owned_cells(w, t)
        set_pasture(w, cells[0])
        w["tiles"][cells[1]] = "Sumpf"
        # (pest, malaria, remaining, recovery, phase, focus, crises) je Runde.
        expected = {
            1: (0, 0, 0, 0, "calm", "pest", 0),
            2: (0, 0, 0, 0, "calm", "pest", 0),
            3: (10, 10, 0, 0, "calm", "pest", 0),
            4: (20, 20, 0, 0, "calm", "pest", 0),
            5: (30, 40, 0, 0, "signs", "malaria", 0),
            6: (40, 60, 0, 0, "warning", "malaria", 0),
            7: (50, 80, 0, 0, "warning", "malaria", 0),
            8: (60, 100, 3, 0, "crisis", "malaria", 1),
            9: (60, 100, 2, 0, "crisis", "malaria", 1),
            10: (60, 100, 1, 0, "crisis", "malaria", 1),
            11: (60, 0, 0, 3, "recovery", "malaria", 1),
            12: (60, 0, 0, 2, "recovery", "malaria", 1),
            13: (60, 0, 0, 1, "recovery", "malaria", 1),
            14: (60, 0, 0, 0, "warning", "pest", 1),
            15: (70, 20, 0, 0, "warning", "pest", 1),
            16: (80, 40, 0, 0, "warning", "pest", 1),
            17: (90, 50, 0, 0, "warning", "pest", 1),
            18: (100, 60, 3, 0, "crisis", "pest", 2),
        }
        for rnd, values in expected.items():
            w["round"] = rnd
            t["pop"] = 1
            disease.tick(w, t)
            self.assertEqual((s["risk"]["pest"], s["risk"]["malaria"], s["remaining"],
                              s["recovery"], s["phase"], s["focus"], s["crises"]),
                             values, f"Runde {rnd}")
        self.assertEqual(s["risk"]["cholera"], 0)

    def test_missing_field_is_filled_on_first_tick(self):
        w = new_hex(19, disease=True)
        for town in w["cities"].values():
            del town["disease"]
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        self.assertEqual(disease.state(t), disease.initial())
        finish(w, "A")
        self.assertEqual(t["disease"], {**disease.initial(), "grace": rules.GRACE_TURNS - 1})


class DiseaseEconomy(unittest.TestCase):
    def setUp(self):
        self.w = new_hex(19, disease=True)
        self.t = next(town for town in self.w["cities"].values() if town["c"] == "A")
        self.t["pop"] = 4
        self.t["disease"]["grace"] = 0

    def crisis(self, key, remaining=1):
        self.t["disease"].update(remaining=remaining, focus=key, phase="crisis")
        return self.t

    def test_crisis_deducts_real_yields_clamped_at_zero(self):
        base = healthy_income(self.w, self.t)
        self.assertEqual(income(self.w, self.t, base=True), base)
        for key, cut in rules.LOSSES.items():
            self.crisis(key)
            self.assertEqual(disease.deduction(self.w, self.t), cut)
            self.assertEqual(income(self.w, self.t),
                             [max(0, value - loss) for value, loss in zip(base, cut)])
        self.crisis("pest")
        self.assertEqual(disease.adjust(self.w, self.t, [1, 3, 0, 1]), [1, 1, 0, 1])
        self.assertEqual(disease.adjust(self.w, self.t, [0, 1, 0, 0]), [0, 0, 0, 0])
        self.t["disease"]["remaining"] = 0
        self.assertEqual(disease.deduction(self.w, self.t), (0, 0, 0, 0))
        self.assertEqual(income(self.w, self.t), base)

    def test_work_breakdown_shows_disease_line_in_culture_games(self):
        w = new_hex(19, culture=True, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        t["disease"].update(grace=0, remaining=2, focus="pest", phase="crisis")
        healthy = healthy_income(w, t)[1]
        sick = income(w, t)[1]
        factors = work_breakdown(w, t)
        self.assertEqual(factors["disease"], sick - healthy)
        self.assertEqual(factors["total"], sick)
        self.assertEqual(healthy - sick, rules.LOSSES["pest"][1])
        t["disease"]["remaining"] = 0
        self.assertEqual(work_breakdown(w, t)["disease"], 0)
        self.assertEqual(income(w, t)[1], healthy)


class DiseasePersistence(unittest.TestCase):
    def test_new_city_starts_clean_with_protected_turns(self):
        w = new_hex(19, disease=True)
        land = borders(w)
        free = next(p for p in range(len(w["tiles"]))
                    if p not in land and passable(w, p)
                    and p not in {u["p"] for u in w["units"].values()})
        city(w, "A", free)
        self.assertEqual(w["cities"][str(free)]["disease"], disease.initial())

    def test_conquest_keeps_state_and_ticks_only_on_the_new_owner_turn(self):
        w = new_hex(19, disease=True)
        target = w["cities"]["47"]
        self.assertEqual(target["c"], "B")
        w["wars"] = ["AB"]
        spot = next(p for p in neighbors(w, target["p"]) if passable(w, p))
        w["tiles"][spot] = "Wüste"
        w["units"]["A1"]["p"] = spot
        del w["units"]["B1"]
        target["hp"] = 3
        state = target["disease"]
        state.update(grace=0, remaining=2, recovery=0, focus="malaria", phase="crisis", crises=1)
        state["risk"].update(malaria=100, pest=30)
        before = deepcopy(state)
        captured = ActionValidator.run(
            w, "A", [dict(type="ATTACK", unit="A1", target="cities:47")], complete=False)
        self.assertEqual(captured["cities"]["47"]["c"], "A")
        self.assertEqual(captured["cities"]["47"]["disease"], before)
        after = ActionValidator.run(captured, "A", [END])
        self.assertEqual(after["cities"]["47"]["disease"]["remaining"], 1)
        self.assertEqual(after["cities"]["47"]["disease"]["risk"]["malaria"], 100)

    def test_legacy_world_without_disease_stays_untouched(self):
        legacy = new_hex(19)
        self.assertNotIn("disease_version", legacy)
        self.assertNotIn("Sumpf", legacy["tiles"])
        for _ in range(4):
            legacy = ActionValidator.run(legacy, legacy["active"], [END])
        town = next(iter(legacy["cities"].values()))
        self.assertFalse(disease.enabled(legacy))
        self.assertTrue(all("disease" not in town for town in legacy["cities"].values()))
        self.assertEqual(disease.deduction(legacy, town), (0, 0, 0, 0))
        self.assertEqual(income(legacy, town),
                         income(legacy, dict(town, disease=disease.initial())))

    def test_new_game_endpoint_switches_disease_before_the_start(self):
        from fastapi.testclient import TestClient
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "seuchen.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                off = client.post("/new?seed=19").json()
                on = client.post("/new?seed=19&disease=true").json()
                self.assertNotIn(rules.SUMP, app.load(off["game"])[2]["tiles"])
                self.assertIsNone(off["v"]["cities"]["37"].get("disease"))
                world = app.load(on["game"])[2]
                self.assertTrue(disease.enabled(world))
                self.assertEqual(world["tiles"].count(rules.SUMP), rules.SUMP_SITES)
                self.assertEqual(on["v"]["cities"]["37"]["disease"], disease.initial())
                url = "/step?game=" + on["game"] + "&n=0"
                self.assertEqual(client.post(url, json=[]).status_code, 200)
                self.assertEqual(verify(on["game"]), 1)
                self.assertEqual(app.load(on["game"])[2]["cities"]["37"]["disease"]["grace"],
                                 rules.GRACE_TURNS - 1)

    def test_state_is_json_safe_and_replayable(self):
        w = new_hex(19, culture=True, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        t["disease"].update(grace=0, remaining=3, focus="cholera", phase="crisis")
        restored = json.loads(json.dumps(w))
        self.assertEqual(restored["cities"][str(t["p"])]["disease"], t["disease"])
        self.assertEqual(ActionValidator.run(deepcopy(w), "A", [END]),
                         ActionValidator.run(deepcopy(w), "A", [END]))


class DiseaseRounds(unittest.TestCase):
    def test_full_turns_deduct_only_during_the_three_crisis_turns(self):
        w = new_hex(19, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        cells = owned_cells(w, t)
        set_pasture(w, cells[0])
        seen = {}
        while w["round"] <= 12:
            actor = w["active"]
            if actor == "A":
                town = w["cities"][str(t["p"])]
                s = town["disease"]
                seen[w["round"]] = (dict(s["risk"]), s["remaining"], s["recovery"], s["phase"],
                                    s["crises"], s["grace"])
                base = healthy_income(w, town)
                cut = rules.LOSSES["pest"] if s["remaining"] else (0, 0, 0, 0)
                loss = [b - v for b, v in zip(base, income(w, town))]
                self.assertEqual(loss, [min(b, c) for b, c in zip(base, cut)],
                                 f"Runde {w['round']}")
            w = ActionValidator.run(w, actor, [END])
        self.assertEqual([seen[r][5] for r in (1, 2, 3)], [2, 1, 0])
        self.assertEqual(seen[3][0], {"pest": 0, "malaria": 0, "cholera": 0})
        self.assertEqual(seen[4][0]["pest"], 20)
        self.assertEqual((seen[5][0]["pest"], seen[5][3]), (40, "signs"))
        self.assertEqual((seen[6][0]["pest"], seen[6][3]), (60, "warning"))
        self.assertEqual((seen[7][0]["pest"], seen[7][0]["cholera"]), (80, 10))
        self.assertEqual((seen[8][0]["pest"], seen[8][1], seen[8][3], seen[8][4]),
                         (100, 3, "crisis", 1))
        self.assertEqual([seen[r][1] for r in (9, 10)], [2, 1])
        self.assertEqual((seen[11][0]["pest"], seen[11][0]["cholera"], seen[11][1],
                          seen[11][2], seen[11][3]), (0, 20, 0, 3, "recovery"))
        self.assertEqual(seen[12][2], 2)
