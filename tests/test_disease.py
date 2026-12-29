import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine import disease
from engine.game import (ActionValidator, borders, build_cost, city, distance_on, finish, income,
                         legal, neighbors, new_hex, passable, production_cost, tile_yields,
                         work_breakdown)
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


def measure(city_id, name, **extra):
    return dict(type="MEASURE", city=str(city_id), measure=name, **extra)


def to_active(w, civ):
    """Beendet Züge, bis das Reich am Zug ist."""
    while w["active"] != civ:
        w = ActionValidator.run(w, w["active"], [END])
    return w


def scout(w, civ, unit, near):
    """Stellt einen Boten neben eine Stadt, damit sie für das Reich sichtbar ist."""
    spot = next(q for q in neighbors(w, near) if passable(w, q)
                and q not in {u["p"] for u in w["units"].values()})
    w["units"][unit] = dict(c=civ, p=spot, k="Bote", hp=8, used=False, fortified=False)
    return spot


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
                view = on["v"]["cities"]["37"]["disease"]
                self.assertEqual(view, dict(phase="calm", focus="pest",
                                            risk={"pest": 0, "malaria": 0, "cholera": 0},
                                            triggers={"pest": 0, "malaria": 0, "cholera": 0},
                                            change={"pest": 0, "malaria": 0, "cholera": 0},
                                            loss=[0, 0, 0, 0], remaining=0, recovery=0,
                                            grace=rules.GRACE_TURNS, shield={}, paused=False,
                                            helped=False, measure=None))
                self.assertNotIn("spy", view)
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


class DiseaseMeasures(unittest.TestCase):
    def setUp(self):
        self.w = new_hex(19, disease=True)
        self.t = next(town for town in self.w["cities"].values() if town["c"] == "A")
        self.city_id = str(self.t["p"])
        self.w["civs"]["A"]["gold"] = 10
        self.t["disease"]["grace"] = 0

    def warn(self, pest=60):
        self.t["disease"].update(risk=dict(pest=pest, malaria=0, cholera=0),
                                 warned=dict(pest=1, malaria=0, cholera=0),
                                 focus="pest", phase="warning")

    def crisis(self, remaining=3):
        self.t["disease"].update(risk=dict(pest=100, malaria=0, cholera=0), focus="pest",
                                 phase="crisis", remaining=remaining, crises=1)

    def test_vorsorge_costs_four_gold_cuts_35_and_shields_four_own_turns(self):
        self.warn(60)
        action = measure(self.city_id, "vorsorge", bar="pest")
        self.assertIn(action, legal(self.w, "A"))
        control = ActionValidator.run(self.w, "A", [END])
        after = ActionValidator.run(self.w, "A", [action, END])
        self.assertEqual(control["civs"]["A"]["gold"] - after["civs"]["A"]["gold"], rules.VORSORGE_COST)
        state = after["cities"][self.city_id]["disease"]
        self.assertEqual((state["risk"]["pest"], state["shield"]["pest"], state["phase"]),
                         (15, 3, "calm"))
        current = after
        for pest, shield in ((5, 2), (0, 1), (0, 0)):
            current = ActionValidator.run(to_active(current, "A"), "A", [END])
            state = current["cities"][self.city_id]["disease"]
            self.assertEqual((state["risk"]["pest"], state["shield"]["pest"]), (pest, shield))

    def test_action_can_be_withdrawn_until_the_turn_ends(self):
        self.warn(60)
        action = measure(self.city_id, "vorsorge", bar="pest")
        preview = ActionValidator.run(self.w, "A", [action], complete=False)
        self.assertEqual(preview["civs"]["A"]["gold"], 6)
        self.assertEqual(self.w["civs"]["A"]["gold"], 10)  # Vorschau arbeitet auf einer Kopie
        committed = ActionValidator.run(self.w, "A", [END])  # Aktion zurückgenommen
        done = ActionValidator.run(self.w, "A", [action, END])
        self.assertEqual(committed["civs"]["A"]["gold"] - done["civs"]["A"]["gold"], rules.VORSORGE_COST)
        self.assertEqual(committed["cities"][self.city_id]["disease"]["shield"],
                         dict.fromkeys(rules.KEYS, 0))
        self.assertEqual(committed["cities"][self.city_id]["disease"]["risk"]["pest"], 50)
        self.assertEqual(done["cities"][self.city_id]["disease"]["risk"]["pest"], 15)

    def test_only_one_measure_per_city_and_turn(self):
        set_pasture(self.w, owned_cells(self.w, self.t)[0])
        free = next(p for p in range(len(self.w["tiles"]))
                    if p not in borders(self.w) and passable(self.w, p)
                    and p not in {u["p"] for u in self.w["units"].values()})
        city(self.w, "A", free)
        pause = measure(self.city_id, "weide")
        self.assertIn(pause, legal(self.w, "A"))
        spent = ActionValidator.run(self.w, "A", [measure(self.city_id, "vorsorge", bar="pest")],
                                    complete=False)
        self.assertEqual([a for a in legal(spent, "A") if a.get("city") == self.city_id
                          and a["type"] in ("MEASURE", "HELP", "ACCEPT_HELP")], [])
        self.assertIn(measure(free, "vorsorge", bar="pest"), legal(spent, "A"))
        ended = ActionValidator.run(spent, "A", [END])
        self.assertNotIn("disease_measure", ended["cities"][self.city_id])
        self.assertIn(pause, legal(to_active(ended, "A"), "A"))


    def test_nothilfe_uses_the_build_turn_and_skips_one_crisis_turn(self):
        self.crisis(3)
        self.w["civs"]["A"]["gold"] = 0
        aid = measure(self.city_id, "nothilfe")
        self.assertNotIn(aid, legal(self.w, "A"))  # ohne Bauauftrag gibt es keinen Bauzug
        order = dict(type="PRODUCE", city=self.city_id, item="Kaserne")
        self.assertIn(aid, legal(ActionValidator.run(self.w, "A", [order], complete=False), "A"))
        paid = ActionValidator.run(self.w, "A", [order, aid, END])
        after = paid["cities"][self.city_id]
        self.assertEqual(after["build"], "Kaserne")  # Der Bauauftrag bleibt erhalten.
        self.assertEqual(after["work"], 0)  # Der Bauzug ist verbraucht.
        self.assertEqual(after["disease"]["remaining"], 1)  # 3 - 1 Zug - 1 Nothilfe
        self.assertEqual(paid["civs"]["A"]["gold"], ActionValidator.run(self.w, "A", [order, END])["civs"]["A"]["gold"])
        control = ActionValidator.run(self.w, "A", [order, END])["cities"][self.city_id]
        self.assertEqual(control["disease"]["remaining"], 2)
        self.assertGreater(control["work"], 0)
        self.t["disease"]["remaining"] = 2
        quick = ActionValidator.run(self.w, "A", [order, aid, END])["cities"][self.city_id]["disease"]
        self.assertEqual((quick["remaining"], quick["recovery"], quick["risk"]["pest"]), (0, 3, 0))
        self.t["disease"]["remaining"] = 1
        self.assertNotIn(aid, legal(self.w, "A"))  # Bei nur einem Restzug ausgeblendet.

    def test_weide_pauses_trigger_and_yield_bonus_until_reactivated(self):
        set_pasture(self.w, owned_cells(self.w, self.t)[0])
        pause = measure(self.city_id, "weide")
        self.assertIn(pause, legal(self.w, "A"))
        self.assertEqual(disease.triggers(self.w, self.t)["pest"], 10)
        paused = ActionValidator.run(self.w, "A", [pause, END])
        town = paused["cities"][self.city_id]
        self.assertTrue(town["disease"]["paused"])
        self.assertEqual(disease.triggers(paused, town)["pest"], 0)
        self.assertEqual(town["disease"]["risk"]["pest"], 0)
        healthy = income(paused, dict(town, disease=disease.initial()))
        self.assertEqual([a - b for a, b in zip(healthy, income(paused, town))], [1, 1, 0, 0])
        nxt = to_active(paused, "A")
        self.assertIn(pause, legal(nxt, "A"))  # Reaktivierung
        active = ActionValidator.run(nxt, "A", [pause, END])
        town = active["cities"][self.city_id]
        self.assertFalse(town["disease"]["paused"])
        self.assertEqual(disease.triggers(active, town)["pest"], 10)
        self.assertEqual(income(active, town), income(active, dict(town, disease=disease.initial())))

    def test_nachbarschaftshilfe_requires_acceptance_and_pays_three_gold(self):
        self.crisis(3)
        self.t["build"] = "Große Pyramiden"
        self.t["work"] = 0
        self.w["civs"]["B"]["gold"] = 10
        scout(self.w, "B", "B98", self.t["p"])
        helper = next(j for j, v in self.w["cities"].items() if v["c"] == "B")
        offer = dict(type="HELP", city=helper, target=self.city_id)
        accept = dict(type="ACCEPT_HELP", city=self.city_id, other="B")
        start = ActionValidator.run(self.w, "A", [END])  # A: Krisenzug, remaining 3 -> 2
        self.assertIn(offer, legal(start, "B"))
        war = deepcopy(start)
        war["wars"] = ["AB"]
        self.assertNotIn(offer, legal(war, "B"))
        offered = ActionValidator.run(start, "B", [offer, END])
        self.assertEqual(offered["disease_offers"], [["B", self.city_id]])
        self.assertEqual(offered["civs"]["B"]["gold"], ActionValidator.run(start, "B", [END])["civs"]["B"]["gold"])  # zahlt bei Annahme
        waiting = to_active(offered, "A")
        self.assertNotIn(accept, legal(start, "A"))  # ohne Annahme keine Wirkung
        self.assertIn(accept, legal(waiting, "A"))
        already = deepcopy(waiting)
        already["cities"][self.city_id]["disease"]["helped"] = 1
        self.assertNotIn(accept, legal(already, "A"))  # höchstens einmal pro Krise
        before = waiting["civs"]["B"]["gold"]
        accepted = ActionValidator.run(waiting, "A", [accept, END])
        town = accepted["cities"][self.city_id]
        self.assertEqual(accepted["civs"]["B"]["gold"], before - rules.HELP_COST)
        self.assertEqual(town["disease"]["helped"], 1)
        self.assertEqual((town["disease"]["remaining"], town["disease"]["recovery"]), (0, 3))
        self.assertEqual(town["build"], "Große Pyramiden")
        self.assertGreater(town["work"], 0)  # Nothilfe ohne Baupause
        self.assertEqual(accepted["disease_offers"], [])
        self.assertEqual(accepted["disease_events"][-1][0], "A")



class DiseaseBuildings(unittest.TestCase):
    def items(self, w):
        return {a["item"] for a in legal(w, "A") if a["type"] in ("PRODUCE", "QUEUE")}

    def test_buildings_are_offered_only_with_disease_and_need_a_well(self):
        off, on = new_hex(19), new_hex(19, disease=True)
        names = {"Speicherhof", "Entwässerung", "Brunnen", "Abwasserkanal"}
        self.assertFalse(names & self.items(off))
        self.assertTrue({"Speicherhof", "Entwässerung", "Brunnen"} <= self.items(on))
        self.assertNotIn("Abwasserkanal", self.items(on))
        town = next(t for t in on["cities"].values() if t["c"] == "A")
        town["buildings"].append("Brunnen")
        self.assertIn("Abwasserkanal", self.items(on))
        self.assertEqual([build_cost(on, "A", n) for n in
                          ("Speicherhof", "Entwässerung", "Brunnen", "Abwasserkanal")],
                         [12, 12, 10, 16])
        self.assertEqual([build_cost(new_hex(19, culture=True, disease=True), "A", n) for n in
                          ("Speicherhof", "Brunnen")], [12, 12])
        self.assertEqual(production_cost("A", "Speicherhof"), [12, 3])
        self.assertEqual(production_cost("A", "Abwasserkanal"), [16, 4])

    def test_store_and_drain_cut_triggers_and_swamp_food(self):
        w = new_hex(19, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        t["disease"]["grace"] = 0
        cells = owned_cells(w, t)
        set_pasture(w, cells[0])
        w["tiles"][cells[1]] = "Sumpf"
        t["pop"] = 3
        w["round"] = 1
        self.assertEqual(disease.triggers(w, t), {"pest": 20, "malaria": 10, "cholera": 0})
        t["buildings"] = ["Speicherhof"]
        self.assertEqual(disease.triggers(w, t)["pest"], 10)
        t["buildings"] = ["Speicherhof", "Entwässerung"]
        self.assertEqual(disease.triggers(w, t)["malaria"], 0)  # normaler Rückgang
        w["round"] = 5  # Regenzeit
        self.assertEqual(disease.triggers(w, t)["malaria"], 10)
        t["pop"] = 1
        self.assertEqual(disease.triggers(w, t)["pest"], 0)
        healthy = income(w, dict(t, buildings=[]))
        drained = income(w, t)
        self.assertEqual(healthy[0] - drained[0], 1)  # Sumpf liefert dauerhaft 1 Nahrung weniger
        self.assertEqual(healthy[1:], drained[1:])

    def test_completed_building_acts_from_the_next_turn(self):
        w = new_hex(19, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        t["pop"] = 4  # Hygiene 40: Choleraauslöser 10
        t["disease"]["grace"] = 0
        t["build"] = "Brunnen"
        t["work"] = 10  # in diesem Zug fertig
        after = ActionValidator.run(w, "A", [END])
        town = after["cities"][str(t["p"])]
        self.assertIn("Brunnen", town["buildings"])
        self.assertEqual(town["disease"]["risk"]["cholera"], 10)  # wirkte in diesem Zug noch nicht
        self.assertEqual(disease.hygiene(town), 65)
        self.assertEqual(disease.triggers(after, town)["cholera"], 0)
        nxt = ActionValidator.run(to_active(after, "A"), "A", [END])
        self.assertEqual(nxt["cities"][str(t["p"])]["disease"]["risk"]["cholera"], 0)

    def test_health_buildings_finish_as_buildings_and_follow_the_build_plan(self):
        w = new_hex(19, disease=True)
        t = next(town for town in w["cities"].values() if town["c"] == "A")
        order = dict(type="PRODUCE", city=str(t["p"]), item="Speicherhof")
        self.assertIn(order, legal(w, "A"))
        planned = ActionValidator.run(w, "A", [order], complete=False)
        self.assertEqual(planned["cities"][str(t["p"])]["build"], "Speicherhof")
        t["build"] = "Abwasserkanal"
        t["buildings"] = ["Brunnen"]
        t["work"] = 16
        after = ActionValidator.run(w, "A", [END])
        town = after["cities"][str(t["p"])]
        self.assertIn("Abwasserkanal", town["buildings"])
        self.assertEqual(town["build"], None)
        self.assertEqual(disease.hygiene(town), 100)
        self.assertEqual(town["buildings"].count("Abwasserkanal"), 1)
        self.assertEqual(set(after["units"]), set(w["units"]))  # Bau, keine Einheit
        self.assertNotIn("Abwasserkanal", {u["k"] for u in after["units"].values()})



class DiseaseSpionage(unittest.TestCase):
    def setUp(self):
        self.w = new_hex(19, disease=True)
        self.w["round"] = rules.SPY_ROUND
        self.w["wars"] = ["AB"]
        self.w["civs"]["B"]["gold"] = 20
        self.w["civs"]["A"]["gold"] = 20
        self.target = "37"
        self.town = self.w["cities"][self.target]
        self.town["disease"]["grace"] = 0
        scout(self.w, "B", "B98", self.town["p"])
        self.w = ActionValidator.run(self.w, "A", [END])  # B ist am Zug

    def test_spy_blocked_in_debt_with_other_requirements_met(self):
        mission = dict(type="SPY", target=self.target)
        self.assertIn(mission, legal(self.w, "B"))
        self.w["civs"]["B"]["gold"] = -1
        self.assertNotIn(mission, legal(self.w, "B"))
        with self.assertRaises(ValueError):
            ActionValidator.run(self.w, "B", [mission], complete=False)

    def test_mission_costs_eight_gold_sets_pest_60_and_imposes_embargo(self):
        mission = dict(type="SPY", target=self.target)
        self.assertIn(mission, legal(self.w, "B"))
        control = ActionValidator.run(self.w, "B", [END])
        after = ActionValidator.run(self.w, "B", [mission, END])
        self.assertEqual(control["civs"]["B"]["gold"] - after["civs"]["B"]["gold"], rules.SPY_COST)
        state = after["cities"][self.target]["disease"]
        self.assertEqual(state["risk"]["pest"], rules.SPY_PEST)
        self.assertEqual(state["spy"], dict(attacker="B", round=rules.SPY_ROUND, state="exposed"))
        self.assertEqual((state["phase"], state["focus"]), ("warning", "pest"))
        until = rules.SPY_ROUND + rules.SPY_EMBARGO
        self.assertEqual(after["trades"]["AB"], until)
        self.assertEqual(after["diplomacy"]["A|B"]["trade_until"], until)
        self.assertTrue(disease.embargo(after, "A", "B"))
        self.assertIn("Memphis", after["disease_events"][-1][1])
        self.assertEqual(after["disease_missions"],
                         [dict(attacker="B", target="A", city=self.target, round=rules.SPY_ROUND)])
        peace = deepcopy(after)
        peace.update(active="B", wars=[], round=until - 1)
        self.assertFalse(any(a["type"] == "DIPLOMACY" and a.get("mode") == "TRADE"
                             for a in legal(peace, "B")))
        self.assertNotIn(dict(type="TRADE_PACT", other="A"), legal(peace, "B"))
        self.assertTrue(disease.embargo(peace, "A", "B"))
        peace["round"] = until
        self.assertFalse(disease.embargo(peace, "A", "B"))
        self.assertIn(dict(type="TRADE_PACT", other="A"), legal(peace, "B"))

    def test_mission_needs_war_round_15_sight_and_a_healthy_target(self):
        mission = dict(type="SPY", target=self.target)
        early = deepcopy(self.w)
        early["round"] = rules.SPY_ROUND - 1
        self.assertNotIn(mission, legal(early, "B"))
        peace = deepcopy(self.w)
        peace["wars"] = []
        self.assertNotIn(mission, legal(peace, "B"))
        hidden = deepcopy(self.w)
        hidden["units"].pop("B98")
        self.assertNotIn(mission, legal(hidden, "B"))
        crisis = deepcopy(self.w)
        crisis["cities"][self.target]["disease"].update(remaining=2, focus="pest",
                                                        phase="crisis", crises=1)
        self.assertNotIn(mission, legal(crisis, "B"))
        recovering = deepcopy(self.w)
        recovering["cities"][self.target]["disease"]["recovery"] = 2
        self.assertNotIn(mission, legal(recovering, "B"))
        poor = deepcopy(self.w)
        poor["civs"]["B"]["gold"] = rules.SPY_COST - 1
        self.assertNotIn(mission, legal(poor, "B"))

    def test_mission_is_allowed_once_per_war(self):
        mission = dict(type="SPY", target=self.target)
        used = ActionValidator.run(self.w, "B", [mission, END])
        again = deepcopy(used)
        again.update(active="B", round=rules.SPY_ROUND + 1)
        again["cities"][self.target]["disease"]["spy"]["state"] = "survived"
        self.assertNotIn(mission, legal(again, "B"))
        again["war_peace"] = {"AB": rules.SPY_ROUND + 1}
        again["round"] = rules.SPY_ROUND + 2
        self.assertIn(mission, legal(again, "B"))

    def test_all_four_realms_can_run_the_mission(self):
        for attacker, victim in (("A", "B"), ("B", "C"), ("C", "D"), ("D", "A")):
            with self.subTest(attacker=attacker, victim=victim):
                w = new_hex(19, disease=True)
                w["round"] = rules.SPY_ROUND
                link = "".join(sorted((attacker, victim)))
                w["wars"] = [link]
                w["civs"][attacker]["gold"] = 20
                target = next(j for j, v in w["cities"].items() if v["c"] == victim)
                w["cities"][target]["disease"]["grace"] = 0
                scout(w, attacker, attacker + "98", w["cities"][target]["p"])
                w = to_active(w, attacker)
                mission = dict(type="SPY", target=target)
                self.assertIn(mission, legal(w, attacker))
                control = ActionValidator.run(w, attacker, [END])
                done = ActionValidator.run(w, attacker, [mission, END])
                state = done["cities"][target]["disease"]
                self.assertEqual(state["spy"]["attacker"], attacker)
                self.assertEqual(state["risk"]["pest"], rules.SPY_PEST)
                self.assertEqual(control["civs"][attacker]["gold"] - done["civs"][attacker]["gold"],
                                 rules.SPY_COST)
                self.assertEqual(done["trades"][link], rules.SPY_ROUND + rules.SPY_EMBARGO)


    def test_guard_catches_the_spy_and_vorsorge_prevents_the_outbreak(self):
        sent = ActionValidator.run(self.w, "B", [dict(type="SPY", target=self.target), END])
        guard = measure(self.target, "wache")
        waiting = to_active(sent, "A")
        self.assertNotIn(guard, legal(waiting, "A"))  # ohne Bauauftrag kein Bauzug
        waiting["cities"][self.target]["build"] = "Kaserne"
        waiting["cities"][self.target]["work"] = 0
        self.assertIn(guard, legal(waiting, "A"))
        caught = ActionValidator.run(waiting, "A", [guard, END])
        town = caught["cities"][self.target]
        self.assertEqual((town["disease"]["risk"]["pest"], town["disease"]["spy"]["state"]),
                         (0, "caught"))
        self.assertEqual((town["work"], town["build"]), (0, "Kaserne"))
        self.assertIn("Stadtwache", caught["disease_events"][-1][1])
        vorsorge = measure(self.target, "vorsorge", bar="pest")
        self.assertIn(vorsorge, legal(waiting, "A"))
        prevented = ActionValidator.run(waiting, "A", [vorsorge, END])
        self.assertEqual(prevented["cities"][self.target]["disease"]["risk"]["pest"], 15)
        second = ActionValidator.run(to_active(prevented, "A"), "A", [END])
        self.assertEqual(second["cities"][self.target]["disease"]["risk"]["pest"], 5)
        third = ActionValidator.run(to_active(second, "A"), "A", [END])
        state = third["cities"][self.target]["disease"]
        self.assertEqual((state["risk"]["pest"], state["spy"]["state"]), (0, "prevented"))
        self.assertIn("verhindert", third["disease_events"][-1][1])

    def test_two_waits_lead_to_crisis_and_nothilfe_ends_the_mission(self):
        sent = ActionValidator.run(self.w, "B", [dict(type="SPY", target=self.target), END])
        waiting = to_active(sent, "A")
        waiting["cities"][self.target]["build"] = "Kaserne"
        first = ActionValidator.run(waiting, "A", [END])
        self.assertEqual(first["cities"][self.target]["disease"]["risk"]["pest"], 80)
        second = ActionValidator.run(to_active(first, "A"), "A", [END])
        state = second["cities"][self.target]["disease"]
        self.assertEqual((state["risk"]["pest"], state["remaining"], state["crises"]), (100, 3, 1))
        third = to_active(second, "A")
        third["cities"][self.target]["build"] = "Kaserne"
        third["civs"]["A"]["gold"] = 0
        aid = measure(self.target, "nothilfe")
        control = ActionValidator.run(third, "A", [END])["cities"][self.target]["disease"]
        self.assertEqual(control["remaining"], 2)
        healed = ActionValidator.run(third, "A", [aid, END])
        self.assertEqual(healed["cities"][self.target]["disease"]["remaining"], 1)
        over = ActionValidator.run(to_active(healed, "A"), "A", [END])
        state = over["cities"][self.target]["disease"]
        self.assertEqual((state["remaining"], state["recovery"], state["risk"]["pest"],
                          state["spy"]["state"]), (0, 3, 0, "survived"))
        self.assertIn("überstanden", over["disease_events"][-1][1])


class DiseaseTurnSchema(unittest.TestCase):
    def test_all_legal_disease_actions_pass_the_turn_schema(self):
        from ai.ollama.client import check
        w = new_hex(19, disease=True)
        w["round"] = rules.SPY_ROUND
        w["wars"] = ["AB"]
        w["civs"]["A"]["gold"] = 20
        w["civs"]["B"]["gold"] = 20
        town = w["cities"]["37"]
        town["disease"].update(grace=0, remaining=3, focus="pest", phase="crisis", crises=1)
        town["build"] = "Kaserne"
        w["disease_offers"] = [["B", "37"]]
        scout(w, "B", "B98", town["p"])
        for action in legal(w, "A") + legal(ActionValidator.run(w, "A", [END]), "B"):
            check(dict(reason="Test", actions=[action]))
        for action in (measure("37", "vorsorge", bar="pest"), dict(type="SPY", target="37"),
                       dict(type="HELP", city="47", target="37"),
                       dict(type="ACCEPT_HELP", city="37", other="B")):
            check(dict(reason="Test", actions=[action, END]))
        for item in ("Speicherhof", "Entwässerung", "Brunnen", "Abwasserkanal"):
            check(dict(reason="Test", actions=[dict(type="PRODUCE", city="37", item=item), END]))
        with self.assertRaises(ValueError):
            check(dict(reason="Test", actions=[measure("37", "wunder"), END]))

    def test_new_game_endpoint_exposes_measures_and_buildings(self):
        from fastapi.testclient import TestClient
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "seuchen.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                frame = client.post("/new?seed=19&disease=true").json()
                self.assertIn("Speicherhof", frame["basicBuildings"])
                self.assertIn("Abwasserkanal", frame["buildingEffects"])
                vorsorge = next(a for a in frame["v"]["options"]
                                if a["type"] == "MEASURE" and a["measure"] == "vorsorge"
                                and a["bar"] == "pest")
                url = "/step?game=" + frame["game"] + "&n=0"
                answer = client.post(url, json=[vorsorge])
                self.assertEqual(answer.status_code, 200)
                world = app.load(frame["game"])[2]
                self.assertEqual(world["cities"]["37"]["disease"]["shield"]["pest"],
                                 rules.VORSORGE_TURNS)
                self.assertEqual(world["cities"]["37"]["disease"]["grace"], rules.GRACE_TURNS - 1)
                self.assertNotIn("disease_measure", world["cities"]["37"])


class DiseaseVisibility(unittest.TestCase):
    def test_snapshot_filters_own_disease_and_never_leaks_enemy_spies(self):
        from ai.state import StateSerializer
        w = new_hex(19, disease=True)
        w["round"] = rules.SPY_ROUND
        w["wars"] = ["AB"]
        w["civs"]["A"]["gold"] = 20
        w["civs"]["B"]["gold"] = 20
        target = "37"
        town = w["cities"][target]
        self.assertEqual(town["c"], "A")
        town["disease"]["grace"] = 0
        scout(w, "B", "B98", town["p"])
        w = ActionValidator.run(w, "A", [END])  # B ist am Zug
        sent = ActionValidator.run(w, "B", [dict(type="SPY", target=target), END])

        own = StateSerializer.snapshot(sent, "A")["cities"][target]["disease"]
        self.assertEqual(set(own), {"phase", "focus", "risk", "triggers", "change", "loss",
                                    "remaining", "recovery", "grace", "shield", "paused",
                                    "helped", "measure"})
        self.assertEqual((own["phase"], own["focus"]), ("warning", "pest"))
        self.assertEqual(own["risk"]["pest"], rules.SPY_PEST)
        self.assertEqual((own["triggers"]["pest"], own["change"]["pest"]),
                         (rules.SPY_TRIGGER, rules.SPY_TRIGGER))
        self.assertNotIn("spy", own)

        # Der Angreifer sieht weder fremde Städte noch Mission, Spion oder Angebote.
        enemy = StateSerializer.snapshot(sent, "B")
        self.assertEqual(set(enemy["cities"]),
                         {j for j, t in sent["cities"].items() if t["c"] == "B"})
        leaked = json.dumps(enemy, ensure_ascii=False)
        for hidden in ("disease_missions", "disease_offers", "exposed"):
            self.assertNotIn(hidden, leaked)
        city_view = json.dumps(enemy["cities"], ensure_ascii=False)
        for hidden in ("spy", "attacker"):
            self.assertNotIn(hidden, city_view)
        # Nur der öffentliche Chronikeintrag der Enttarnung erscheint beim Angreifer.
        self.assertEqual(enemy["diseaseChronicle"],
                         [dict(kind="spy", round=rules.SPY_ROUND, attacker="B",
                               city="Memphis", embargo=rules.SPY_EMBARGO)])
        # Auch die gefilterte Sicht der eigenen Stadt enthält keine interne Buchführung.
        victim = json.dumps(StateSerializer.snapshot(sent, "A")["cities"][target], ensure_ascii=False)
        for hidden in ("disease_missions", "disease_offers", "warned", "crises", "attacker"):
            self.assertNotIn(hidden, victim)

    def test_snapshot_reports_measures_crisis_deduction_and_rest_turns(self):
        from ai.state import StateSerializer
        w = new_hex(19, disease=True)
        w["civs"]["A"]["gold"] = 20
        w = to_active(w, "A")
        town = w["cities"]["37"]
        town["disease"].update(grace=0, risk={"pest": 45, "malaria": 0, "cholera": 0},
                               focus="pest", phase="signs")
        planned = ActionValidator.run(w, "A", [measure("37", "vorsorge", bar="pest")],
                                      complete=False)
        snapshot = StateSerializer.snapshot(planned, "A")["cities"]["37"]
        self.assertNotIn("disease_measure", snapshot)
        view = snapshot["disease"]
        self.assertEqual(view["measure"], rules.VORSORGE)
        self.assertEqual(view["shield"], {"pest": rules.VORSORGE_TURNS})
        self.assertEqual(view["phase"], "calm")
        self.assertEqual((view["risk"]["pest"], view["change"]["pest"]), (10, -rules.STEP))
        self.assertEqual(view["remaining"], 0)

        crisis = deepcopy(w)
        crisis["cities"]["37"]["disease"].update(
            remaining=3, focus="malaria", phase="crisis", crises=2, risk={"pest": 0, "malaria": 100, "cholera": 0})
        view = StateSerializer.snapshot(crisis, "A")["cities"]["37"]["disease"]
        self.assertEqual((view["phase"], view["focus"], view["remaining"]), ("crisis", "malaria", 3))
        self.assertEqual(view["loss"], list(rules.LOSSES["malaria"]))
        self.assertEqual(view["risk"]["malaria"], 100)
        self.assertEqual(view["change"], dict.fromkeys(rules.KEYS, 0))
        self.assertNotIn("crises", view)


class DiseasePrompt(unittest.IsolatedAsyncioTestCase):
    async def test_model_sees_filtered_disease_and_measure_hints(self):
        import httpx
        from ai.ollama.client import decide_actions, disease_prompt
        self.assertEqual(disease_prompt(new_hex(19)), "")
        w = new_hex(19, disease=True)
        w["civs"]["A"]["gold"] = 20
        w = to_active(w, "A")
        town = w["cities"]["37"]
        town["disease"].update(grace=0, risk={"pest": 45, "malaria": 0, "cholera": 0},
                               focus="pest", phase="signs")
        calls = []

        def answer(request):
            data = json.loads(request.content)
            calls.append(data)
            options = json.loads(data["messages"][1]["content"])["options"]
            index = next(i for i, item in enumerate(options)
                         if item.get("type") == "MEASURE" and item.get("measure") == "vorsorge"
                         and item.get("bar") == "pest")
            plan = dict(reason="Vorsorge gegen Pest", actions=[options[index], END])
            return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(plan))))

        async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
            after, event = await decide_actions(w, client)
        self.assertEqual(event["source"], "Ollama")
        system = calls[0]["messages"][0]["content"]
        for word in ("MEASURE", "HELP", "ACCEPT_HELP", "SPY", "vorsorge", "ab Runde 15"):
            self.assertIn(word, system)
        user = json.loads(calls[0]["messages"][1]["content"])
        disease = user["cities"]["37"]["disease"]
        self.assertEqual((disease["phase"], disease["risk"]["pest"]), ("signs", 45))
        self.assertTrue({"risk", "triggers", "change", "shield", "remaining"} <= set(disease))
        self.assertNotIn("spy", disease)
        self.assertEqual(after["cities"]["37"]["disease"]["shield"]["pest"], rules.VORSORGE_TURNS - 1)


class DiseaseBalance(unittest.TestCase):
    """Die Messung aus balance_seuchen.py bleibt deterministisch und plausibel."""

    def test_scripted_measurement_is_repeatable_and_shows_prevention_effect(self):
        import balance_seuchen
        passive = balance_seuchen.search([19], "base", "passiv")
        again = balance_seuchen.search([19], "base", "passiv")
        self.assertEqual(passive, again)
        self.assertEqual(passive["city_turns"], 134)  # Mittel mit festen Rohstoffbudgets, B gewinnt in Runde 34
        self.assertEqual(passive["city_turns"],
                         sum(row["city_turns"] for row in passive["by_civ"].values()))
        self.assertLessEqual(passive["crisis_turns"], passive["city_turns"])
        self.assertGreater(passive["crisis_turns"], 0)
        self.assertEqual(passive["loss"]["work"], 0)  # ohne Weide nur Choleraausfälle

        careful = balance_seuchen.search([19], "base", "umsichtig")
        self.assertEqual(careful["crisis_turns"], 0)
        self.assertEqual(dict(careful["built"]), {"Brunnen": 4, "Abwasserkanal": 4})
        self.assertEqual(careful["loss"], dict.fromkeys(balance_seuchen.LEVELS, 0))
        self.assertTrue(careful["crises_in_corridor"] is False)

    def test_weide_scenario_adds_the_pest_trigger(self):
        import balance_seuchen
        base_world, base = balance_seuchen.play(19, "base", "massnahmen")
        pasture_world, pasture = balance_seuchen.play(19, "weide", "massnahmen")
        self.assertEqual(base["crisis_turns"], 0)
        self.assertGreater(pasture["crisis_turns"], 0)
        for key, town in pasture_world["cities"].items():
            self.assertEqual(disease.triggers(base_world, base_world["cities"][key])["pest"], 0)
            self.assertGreater(disease.triggers(pasture_world, town)["pest"], 0)
        self.assertGreater(pasture["measures"]["vorsorge"], 0)


def chronicle(world, civ):
    from ai.state import StateSerializer
    return StateSerializer.snapshot(world, civ)["diseaseChronicle"]


class DiseaseChronicle(unittest.TestCase):
    def test_legacy_world_has_no_chronicle(self):
        from ai.state import StateSerializer
        self.assertNotIn("diseaseChronicle", StateSerializer.snapshot(new_hex(19), "A"))

    def test_own_measures_are_structured_and_private(self):
        w = new_hex(19, disease=True)
        w["civs"]["A"]["gold"] = 10
        w = to_active(w, "A")
        w["cities"]["37"]["disease"].update(grace=0, risk=dict(pest=60, malaria=0, cholera=0),
                                           focus="pest", phase="warning")
        after = ActionValidator.run(w, "A", [measure("37", "vorsorge", bar="pest"), END])
        entry = after["disease_events"][-1]
        self.assertEqual(entry[0], "A")
        self.assertIn("Speicher sichern", entry[1])
        self.assertEqual(entry[2], dict(kind="vorsorge", round=1, city="Memphis", bar="pest",
                                        name="Speicher sichern"))
        self.assertEqual(chronicle(after, "A"), [entry[2]])
        self.assertEqual(chronicle(after, "B"), [])

    def test_outbreak_recovery_nothilfe_and_guard_entries(self):
        w = new_hex(19, disease=True)
        t = w["cities"]["37"]
        set_pasture(w, owned_cells(w, t)[0])
        t["disease"].update(grace=0, risk=dict(pest=90, malaria=0, cholera=0),
                            focus="pest", phase="warning")
        started = ActionValidator.run(w, "A", [END])  # 90 + 10 = 100: Ausbruch
        self.assertEqual(started["cities"]["37"]["disease"]["remaining"], rules.CRISIS_TURNS)
        self.assertEqual(chronicle(started, "A")[-1],
                         dict(kind="outbreak", round=1, city="Memphis", bar="pest"))
        self.assertEqual(chronicle(started, "B"), [])  # fremde Stadt bleibt privat
        healed = deepcopy(started)
        healed["active"] = "A"
        healed["cities"]["37"]["build"] = "Kaserne"
        healed["cities"]["37"]["work"] = 0
        healed = ActionValidator.run(healed, "A", [measure("37", "nothilfe"), END])
        self.assertEqual(healed["cities"]["37"]["disease"]["remaining"], 1)
        self.assertEqual(chronicle(healed, "A")[-1], dict(kind="nothilfe", round=1, city="Memphis"))
        over = ActionValidator.run(to_active(healed, "A"), "A", [END])
        self.assertEqual(chronicle(over, "A")[-1],
                         dict(kind="recovery", round=over["round"], city="Memphis"))
        guard = deepcopy(started)
        guard["active"] = "A"
        guard["cities"]["37"]["disease"].update(
            remaining=0, risk=dict(pest=60, malaria=0, cholera=0), focus="pest", phase="warning",
            spy=dict(attacker="B", round=1, state="exposed"))
        guard["cities"]["37"]["build"] = "Kaserne"
        guard["cities"]["37"]["work"] = 0
        caught = ActionValidator.run(guard, "A", [measure("37", "wache"), END])
        self.assertEqual(chronicle(caught, "A")[-1], dict(kind="wache", round=1, city="Memphis"))

    def test_public_spy_entry_and_private_enemy_entries(self):
        w = new_hex(19, disease=True)
        w["round"] = rules.SPY_ROUND
        w["wars"] = ["AB"]
        w["civs"]["A"]["gold"] = 20
        w["civs"]["B"]["gold"] = 20
        w["cities"]["37"]["disease"]["grace"] = 0
        scout(w, "B", "B98", w["cities"]["37"]["p"])
        sent = ActionValidator.run(w, "A", [END])  # B ist am Zug
        sent = ActionValidator.run(sent, "B", [dict(type="SPY", target="37"), END])
        public = dict(kind="spy", round=rules.SPY_ROUND, attacker="B", city="Memphis",
                      embargo=rules.SPY_EMBARGO)
        self.assertEqual(chronicle(sent, "A"), [public])
        self.assertEqual(chronicle(sent, "B"), [public])
        self.assertEqual(chronicle(sent, "C"), [public])
        # Eigene private Einträge bleiben beim fremden Reich verborgen.
        other = new_hex(19, disease=True)
        other["civs"]["B"]["gold"] = 10
        other = to_active(other, "B")
        other["cities"]["47"]["disease"].update(grace=0, risk=dict(pest=60, malaria=0, cholera=0),
                                               focus="pest", phase="warning")
        done = ActionValidator.run(other, "B", [measure("47", "vorsorge", bar="pest"), END])
        self.assertEqual(chronicle(done, "B"), [dict(kind="vorsorge", round=1, city="Susa",
                                                     bar="pest", name="Speicher sichern")])
        self.assertEqual(chronicle(done, "A"), [])

    def test_entries_without_kind_fall_back_to_their_text(self):
        w = new_hex(19, disease=True)
        w["disease_events"] = [["B", "Runde 1 · Susa · Alte Meldung"], [None, "Runde 2 · öffentlich"]]
        self.assertEqual(chronicle(w, "A"), [dict(kind="text", text="Runde 2 · öffentlich")])
        self.assertEqual(chronicle(w, "B"), [dict(kind="text", text="Runde 1 · Susa · Alte Meldung"),
                                             dict(kind="text", text="Runde 2 · öffentlich")])

    def test_api_delivers_the_filtered_chronicle(self):
        from fastapi.testclient import TestClient
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "chronik.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                frame = client.post("/new?seed=19&disease=true").json()
                self.assertEqual(frame["v"]["diseaseChronicle"], [])
                action = next(a for a in frame["v"]["options"]
                              if a["type"] == "MEASURE" and a["measure"] == "vorsorge"
                              and a["bar"] == "pest")
                answer = client.post("/step?game=" + frame["game"] + "&n=0", json=[action])
                self.assertEqual(answer.status_code, 200)
                self.assertEqual(answer.json()["v"]["diseaseChronicle"],
                                 [dict(kind="vorsorge", round=1, city="Memphis",
                                       bar="pest", name="Speicher sichern")])


class DiseaseRoutine(unittest.TestCase):
    """Die Routine in ai/ollama/client.py entscheidet ohne Modell und ohne Zufall."""

    def setUp(self):
        self.w = new_hex(19, disease=True)
        self.t = self.w["cities"]["37"]
        self.t["disease"]["grace"] = 0
        self.w["civs"]["A"]["gold"] = 10

    def level(self, pest, gold=10):
        self.w["civs"]["A"]["gold"] = gold
        self.t["disease"].update(risk=dict(pest=pest, malaria=0, cholera=0),
                                 focus="pest", phase=disease.level(pest))

    def crisis(self, remaining=3):
        self.w["civs"]["A"]["gold"] = 0
        self.t["disease"].update(risk=dict(pest=100, malaria=0, cholera=0), focus="pest",
                                 phase="crisis", remaining=remaining, crises=1)

    def routine(self, civ="A"):
        from ai.ollama.client import disease_routine
        actions = disease_routine(self.w, civ, [END])
        ActionValidator.run(self.w, civ, actions)  # jede Rückgabe ist legal
        self.assertEqual(actions, disease_routine(self.w, civ, [END]))  # deterministisch
        return actions

    def test_vorsorge_from_warning_and_only_with_reserve_on_signs(self):
        self.level(60, gold=4)
        self.assertEqual(self.routine(), [measure("37", "vorsorge", bar="pest"), END])
        self.level(60, gold=3)
        self.assertEqual(self.routine(), [END])
        self.level(45, gold=8)
        self.assertEqual(self.routine(), [END])
        self.level(45, gold=12)
        self.assertEqual(self.routine(), [measure("37", "vorsorge", bar="pest"), END])
        self.level(0, gold=20)
        self.assertEqual(self.routine(), [END])

    def test_pasture_rests_at_signs_and_wakes_below_signs(self):
        set_pasture(self.w, owned_cells(self.w, self.t)[0])
        self.level(45, gold=0)
        self.assertEqual(self.routine(), [measure("37", "weide"), END])
        self.t["disease"]["paused"] = True
        self.level(20, gold=0)
        self.assertEqual(self.routine(), [measure("37", "weide"), END])
        self.level(60, gold=0)
        self.assertEqual(self.routine(), [END])

    def test_nothilfe_skips_only_a_build_that_will_not_finish(self):
        self.crisis()
        self.t["build"] = "Kaserne"
        self.t["work"] = 0
        self.assertEqual(self.routine(), [measure("37", "nothilfe"), END])
        self.t["work"] = build_cost(self.w, "A", "Kaserne")
        self.assertEqual(self.routine(), [END])

    def test_guard_takes_priority_over_vorsorge(self):
        self.t["disease"]["spy"] = dict(attacker="B", round=rules.SPY_ROUND, state="exposed")
        self.level(60, gold=10)
        self.t["build"] = "Kaserne"
        self.t["work"] = 0
        self.assertEqual(self.routine(), [measure("37", "wache"), END])
        self.t["build"] = None
        self.assertEqual(self.routine(), [measure("37", "vorsorge", bar="pest"), END])
        self.level(60, gold=0)
        self.assertEqual(self.routine(), [END])

    def test_accept_help_comes_before_nothilfe(self):
        self.crisis()
        self.w["civs"]["B"]["gold"] = 10
        self.w["disease_offers"] = [["B", "37"]]
        self.t["build"] = "Kaserne"
        self.t["work"] = 0
        self.assertEqual(self.routine(), [dict(type="ACCEPT_HELP", city="37", other="B"), END])
        self.w["disease_offers"] = []
        self.assertEqual(self.routine(), [measure("37", "nothilfe"), END])

    def test_mission_needs_war_round_sight_and_a_reserve(self):
        from ai.ollama.client import disease_routine
        w = new_hex(19, disease=True)
        w["round"] = rules.SPY_ROUND
        w["wars"] = ["AB"]
        w["civs"]["A"]["gold"] = 20
        scout(w, "A", "A98", w["cities"]["47"]["p"])
        w = to_active(w, "A")
        mission = dict(type="SPY", target="47")
        self.assertEqual(disease_routine(w, "A", [END]), [mission, END])
        ActionValidator.run(w, "A", [mission, END])  # legal und vollständig
        for label, change in (
                ("zu wenig Gold", lambda x: x["civs"]["A"].update(gold=11)),
                ("zu früh", lambda x: x.update(round=rules.SPY_ROUND - 1)),
                ("kein Krieg", lambda x: x.update(wars=[])),
                ("Ziel unsichtbar", lambda x: x["units"].pop("A98")),
                ("eigene Krise", lambda x: x["cities"]["37"]["disease"].update(
                    remaining=2, focus="pest", phase="crisis", crises=1))):
            with self.subTest(label):
                case = deepcopy(w)
                change(case)
                self.assertEqual(disease_routine(case, "A", [END]), [END])

    def test_help_offer_needs_surplus_and_a_visible_city_in_crisis(self):
        from ai.ollama.client import disease_routine
        w = new_hex(19, disease=True)
        w["civs"]["A"]["gold"] = 20
        w["civs"]["B"]["gold"] = 10
        w["cities"]["47"]["disease"].update(grace=0, risk=dict(pest=100, malaria=0, cholera=0),
                                            focus="pest", phase="crisis", remaining=3, crises=1)
        scout(w, "A", "A98", w["cities"]["47"]["p"])
        w = to_active(w, "A")
        offer = dict(type="HELP", city="37", target="47")
        self.assertEqual(disease_routine(w, "A", [END]), [offer, END])
        ActionValidator.run(w, "A", [offer, END])
        w["civs"]["A"]["gold"] = 11
        self.assertEqual(disease_routine(w, "A", [END]), [END])
        w["civs"]["A"]["gold"] = 20
        w["units"].pop("A98")
        self.assertEqual(disease_routine(w, "A", [END]), [END])


class DiseasePlanRoutine(unittest.IsolatedAsyncioTestCase):
    """Gezielte Tests für die deterministische Seuchenroutine in _plan."""

    async def _run_plan(self, w, civ="A", *, fail=True, mode="DEFEND", target=None):
        import httpx
        from ai.ollama.client import _plan

        def transport(request):
            if fail:
                raise httpx.ConnectError("offline", request=request)
            payload = dict(reason="Strategieplan", mode=mode, target=target)
            return httpx.Response(
                200, json=dict(done=True, message=dict(content=json.dumps(payload)))
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
            return await _plan(w, civ, client, timeout=5, model="test-model")

    async def test_plan_vorsorge_on_signs_and_warning_respects_gold_and_upkeep(self):
        w = new_hex(19, disease=True)
        t = w["cities"]["37"]
        t["disease"].update(grace=0, risk=dict(pest=45, malaria=0, cholera=0),
                            focus="pest", phase="signs")
        # Bei signs und knappem Gold kein vorsorge.
        w["civs"]["A"]["gold"] = 8
        _, low = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(low["actions"], [END])

        # Bei signs und ausreichender Reserve: vorsorge auf Leit-Leiste.
        w["civs"]["A"]["gold"] = 12
        after, ok = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(ok["actions"], [measure("37", "vorsorge", bar="pest"), END])
        self.assertEqual(after["cities"]["37"]["disease"]["shield"]["pest"], rules.VORSORGE_TURNS - 1)

        # Bei warning und laufendem Defizit wird das letzte Gold für Unterhalt geschont;
        # mit aktiver Weide-Last greift stattdessen weide.
        deficit_world = new_hex(19, disease=True)
        deficit_world["rules"] = {**deficit_world.get("rules", {}), "upkeep_enabled": True, "upkeep_mult": 1.0}
        deficit_world["cities"]["37"]["disease"].update(
            grace=0, risk=dict(pest=60, malaria=0, cholera=0), focus="pest", phase="warning"
        )
        set_pasture(deficit_world, owned_cells(deficit_world, deficit_world["cities"]["37"])[0])
        for idx in range(8):
            deficit_world["units"][f"A9{idx}"] = dict(
                c="A", p=100 + idx, k="Wache", hp=8, used=True, fortified=False
            )
        deficit_world["civs"]["A"]["gold"] = 5
        _, tight = await self._run_plan(deepcopy(deficit_world), "A", fail=True)
        self.assertEqual(tight["actions"], [measure("37", "weide"), END])

    async def test_plan_crisis_uses_accept_help_or_nothilfe(self):
        w = new_hex(19, disease=True)
        t = w["cities"]["37"]
        t["disease"].update(grace=0, risk=dict(pest=100, malaria=0, cholera=0),
                            focus="pest", phase="crisis", remaining=3, crises=1)
        t["build"] = "Kaserne"
        t["work"] = 0
        w["civs"]["A"]["gold"] = 0
        w["civs"]["B"]["gold"] = 10
        w["disease_offers"] = [["B", "37"]]

        _, accepted = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(accepted["actions"], [dict(type="ACCEPT_HELP", city="37", other="B"), END])

        w["disease_offers"] = []
        _, aided = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(aided["actions"], [measure("37", "nothilfe"), END])

    async def test_plan_counters_exposed_spy_with_wache(self):
        w = new_hex(19, disease=True)
        t = w["cities"]["37"]
        t["disease"].update(
            grace=0, risk=dict(pest=60, malaria=0, cholera=0),
            focus="pest", phase="warning",
            spy=dict(attacker="B", round=rules.SPY_ROUND, state="exposed"),
        )
        t["build"] = "Kaserne"
        t["work"] = 0
        w["civs"]["A"]["gold"] = 15

        after, event = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(event["actions"], [measure("37", "wache"), END])
        self.assertEqual(after["cities"]["37"]["disease"]["spy"]["state"], "caught")

        # Auch im regulären Modell-Strategiepfad wird wache deterministisch ausgeführt.
        after_model, model_event = await self._run_plan(deepcopy(w), "A", fail=False, mode="DEFEND")
        self.assertIn(measure("37", "wache"), model_event["actions"])
        self.assertEqual(after_model["cities"]["37"]["disease"]["spy"]["state"], "caught")

    async def test_plan_respects_visibility_filter_and_friendly_help_guard(self):
        w = new_hex(19, disease=True)
        w["round"] = rules.SPY_ROUND
        w["wars"] = ["AB"]
        w["civs"]["A"]["gold"] = 20
        # Fremde Stadt ist NICHT sichtbar -> SPY darf nicht ausgelöst werden,
        # auch wenn intern risk/spy-Felder in der fremden Stadt gesetzt wären.
        w["cities"]["47"]["disease"].update(
            grace=0, risk=dict(pest=40, malaria=0, cholera=0),
            focus="pest", phase="signs",
            spy=dict(attacker="C", round=14, state="hidden"),
        )
        _, hidden_event = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(hidden_event["actions"], [END])

        # HELP: Bei Frieden & neutral/freundlicher Beziehung erlaubt, bei Krieg oder
        # negativer Beziehung blockiert.
        friendly = new_hex(19, disease=True)
        friendly["civs"]["A"]["gold"] = 20
        friendly["cities"]["47"]["disease"].update(
            grace=0, risk=dict(pest=100, malaria=0, cholera=0),
            focus="pest", phase="crisis", remaining=3, crises=1,
        )
        scout(friendly, "A", "A98", friendly["cities"]["47"]["p"])
        _, ok_help = await self._run_plan(deepcopy(friendly), "A", fail=True)
        self.assertEqual(ok_help["actions"], [dict(type="HELP", city="37", target="47"), END])

        hostile = deepcopy(friendly)
        hostile.setdefault("diplomacy", {})["A|B"] = dict(relation=-10, met=True, status="PEACE")
        _, no_help_hostile = await self._run_plan(hostile, "A", fail=True)
        self.assertEqual(no_help_hostile["actions"], [END])

        at_war = deepcopy(friendly)
        at_war["wars"] = ["AC"]  # Im Krieg (auch mit drittem Reich) keine fremde Hilfe anbieten.
        _, no_help_war = await self._run_plan(at_war, "A", fail=True)
        self.assertEqual(no_help_war["actions"], [END])

    async def test_plan_emits_at_most_one_disease_measure_per_city_per_turn(self):
        w = new_hex(19, disease=True)
        w["civs"]["A"]["gold"] = 30
        t1 = w["cities"]["37"]
        set_pasture(w, owned_cells(w, t1)[0])
        t1["build"] = "Kaserne"
        t1["work"] = 0
        t1["disease"].update(
            grace=0, risk=dict(pest=60, malaria=0, cholera=0),
            focus="pest", phase="warning",
            spy=dict(attacker="B", round=rules.SPY_ROUND, state="exposed"),
        )
        # Zweite eigene Stadt ebenfalls mit Warnung -> jede Stadt höchstens 1 Maßnahme.
        free = next(p for p in range(len(w["tiles"]))
                    if p not in borders(w) and passable(w, p)
                    and p not in {u["p"] for u in w["units"].values()})
        city(w, "A", free)
        city2 = str(free)
        w["cities"][city2]["disease"].update(
            grace=0, risk=dict(pest=65, malaria=0, cholera=0), focus="pest", phase="warning"
        )

        _, event = await self._run_plan(deepcopy(w), "A", fail=True)
        city_measures = [a["city"] for a in event["actions"] if a["type"] in disease.ACTIONS and "city" in a]
        self.assertEqual(len(city_measures), len(set(city_measures)))
        self.assertIn(measure("37", "wache"), event["actions"])
        self.assertIn(measure(city2, "vorsorge", bar="pest"), event["actions"])

    async def test_plan_is_unchanged_when_disease_is_disabled_and_passes_audit(self):
        from engine.strategy import expand
        w = new_hex(19, disease=False)
        self.assertFalse(disease.enabled(w))
        _, fb = await self._run_plan(deepcopy(w), "A", fail=True)
        self.assertEqual(fb["actions"], [END])

        plan = dict(mode="DEFEND", target=None, expires_turn=w["round"] + 8)
        expected = expand(w, "A", plan)
        after, event = await self._run_plan(deepcopy(w), "A", fail=False, mode="DEFEND")
        self.assertEqual(event["actions"], expected)

        # Save/Load + audit.verify() auf einer Seuchenpartie nach _plan-Zug.
        w_dis = new_hex(19, disease=True)
        w_dis["civs"]["A"]["gold"] = 15
        w_dis["cities"]["37"]["disease"].update(
            grace=0, risk=dict(pest=60, malaria=0, cholera=0), focus="pest", phase="warning"
        )
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "plan_audit.db"):
            app.save("plan-audit", 0, "human", w_dis, {})
            after_dis, ev_dis = await self._run_plan(deepcopy(w_dis), "A", fail=True)
            app.save("plan-audit", 1, "human", after_dis, dict(ev_dis, actor="A"))
            self.assertEqual(verify("plan-audit"), 1)



class DiseaseRoutineTurns(unittest.IsolatedAsyncioTestCase):
    def world(self):
        w = new_hex(19, disease=True)
        w["civs"]["A"]["gold"] = 10
        w["cities"]["37"]["disease"].update(grace=0, risk=dict(pest=60, malaria=0, cholera=0),
                                           focus="pest", phase="warning")
        return w

    def expected(self):
        return [measure("37", "vorsorge", bar="pest"), END]

    async def test_engine_routine_acts_without_model_or_http(self):
        from ai.ollama import client as ai
        w = self.world()
        control = ActionValidator.run(w, "A", [END])
        w["plans"] = {"A": dict(mode="IDLE", target=None, expires_turn=5)}
        with patch.object(ai.httpx, "AsyncClient", side_effect=AssertionError("HTTP")):
            after, event = await ai.decide(w)
        self.assertEqual(event["source"], "Engine-Routine")
        self.assertEqual(event["actions"], self.expected())
        self.assertEqual(after["cities"]["37"]["disease"]["shield"]["pest"], rules.VORSORGE_TURNS - 1)
        self.assertEqual(after["civs"]["A"]["gold"],
                         control["civs"]["A"]["gold"] - rules.VORSORGE_COST)
        self.assertEqual(chronicle(after, "A")[-1]["kind"], "vorsorge")

    async def test_model_plan_and_fallback_get_the_same_routine(self):
        import httpx
        from ai.ollama import client as ai

        def reply(mode):
            plan = dict(reason="Wissen", mode=mode, target=None)
            return httpx.Response(200, json=dict(done=True, message=dict(content=json.dumps(plan))))

        control = ActionValidator.run(self.world(), "A", [END])
        for source, mode in (("Ollama", "IDLE"), ("Fallback", "UNSUPPORTED")):
            with self.subTest(source):
                transport = httpx.MockTransport(lambda request: reply(mode))
                async with httpx.AsyncClient(transport=transport) as client:
                    after, event = await ai.decide(self.world(), client, model_name="plain")
                self.assertEqual(event["source"], source)
                self.assertEqual(event["actions"], self.expected())
                self.assertEqual(after["cities"]["37"]["disease"]["shield"]["pest"],
                                 rules.VORSORGE_TURNS - 1)
                self.assertEqual(after["civs"]["A"]["gold"],
                                 control["civs"]["A"]["gold"] - rules.VORSORGE_COST)
                self.assertEqual(chronicle(after, "A")[-1]["kind"], "vorsorge")


class DiseaseRealmVariants(unittest.IsolatedAsyncioTestCase):
    """Tests für alle vier Reichsvarianten (Ägypten, Persien, China, Israel) und _plan."""

    def test_egypt_nilometer_nothilfe_uses_food_and_keeps_work_running(self):
        w = new_hex(19, disease=True)
        t = w["cities"]["37"]
        t["buildings"].append("Nilometer")
        t["food"] = 6
        t["build"] = "Kaserne"
        t["work"] = 0
        t["disease"].update(grace=0, risk=dict(pest=100, malaria=0, cholera=0),
                            focus="pest", phase="crisis", remaining=3, crises=1)
        aid = measure("37", "nothilfe")
        self.assertIn(aid, legal(w, "A"))
        after = ActionValidator.run(w, "A", [aid, END])
        town = after["cities"]["37"]
        self.assertEqual(town["disease"]["remaining"], 1)
        self.assertGreater(town["work"], 0)  # Bauauftrag läuft weiter!
        self.assertEqual(after["disease_variant_used"]["A"], 1)
        self.assertEqual(disease.variant_cooldown(after, "A"), rules.VARIANT_COOLDOWN)
        # Ohne Nahrung (food < 4) bleibt der reguläre Bauzug-Ausweg ohne Gold erreichbar.
        no_food = deepcopy(w)
        no_food["cities"]["37"]["food"] = 0
        no_food["civs"]["A"]["gold"] = 0
        self.assertIsNone(disease.nothilfe_variant(no_food, no_food["cities"]["37"]))
        self.assertIn(aid, legal(no_food, "A"))
        after_std = ActionValidator.run(no_food, "A", [aid, END])
        self.assertEqual(after_std["cities"]["37"]["work"], 0)

    def test_persia_satrapenpalast_help_costs_one_gold_and_never_goes_negative(self):
        w = new_hex(19, disease=True)
        w["cities"]["37"]["disease"].update(grace=0, risk=dict(pest=100, malaria=0, cholera=0),
                                            focus="pest", phase="crisis", remaining=3, crises=1)
        w["cities"]["47"]["buildings"].append("Satrapenpalast")
        scout(w, "B", "B98", w["cities"]["37"]["p"])
        start = ActionValidator.run(w, "A", [END])  # B am Zug, Memphis remaining=2
        offer = dict(type="HELP", city="47", target="37")
        # Bei 0 Gold illegal -> keine negative Goldbilanz möglich.
        broke = deepcopy(start)
        broke["civs"]["B"]["gold"] = 0
        self.assertNotIn(offer, legal(broke, "B"))
        # Bei 1 Gold legal (statt 3 Gold) und kostet bei Annahme exakt 1 Gold.
        start["civs"]["B"]["gold"] = 1
        self.assertIn(offer, legal(start, "B"))
        offered = ActionValidator.run(start, "B", [offer, END])
        self.assertEqual(offered["disease_offers"], [["B", "37", 1]])
        self.assertEqual(offered["disease_variant_used"]["B"], start["round"])
        waiting = to_active(offered, "A")
        before_gold = waiting["civs"]["B"]["gold"]
        accepted = ActionValidator.run(waiting, "A", [dict(type="ACCEPT_HELP", city="37", other="B"), END])
        self.assertEqual(accepted["civs"]["B"]["gold"], before_gold - 1)
        self.assertGreaterEqual(accepted["civs"]["B"]["gold"], 0)

    def test_china_akademie_vorsorge_costs_two_gold_and_pauses_academy_science(self):
        w = new_hex(19, disease=True)
        w = to_active(w, "C")
        city_id = next(j for j, t in w["cities"].items() if t["c"] == "C")
        t = w["cities"][city_id]
        t["buildings"].append("Akademie")
        t["disease"].update(grace=0, risk=dict(pest=60, malaria=0, cholera=0),
                            focus="pest", phase="warning")
        action = measure(city_id, "vorsorge", bar="pest")
        # Bei 1 Gold illegal (keine negative Goldbilanz).
        w["civs"]["C"]["gold"] = 1
        self.assertNotIn(action, legal(w, "C"))
        # Bei 2 Gold legal, kostet exakt 2 Gold und pausiert 1 Wissen der Akademie in diesem Zug.
        w["civs"]["C"]["gold"] = 2
        self.assertIn(action, legal(w, "C"))
        base_sci = income(w, t)[3]
        preview = ActionValidator.run(w, "C", [action], complete=False)
        self.assertEqual(preview["civs"]["C"]["gold"], 0)
        self.assertEqual(income(preview, preview["cities"][city_id])[3], max(0, base_sci - 1))
        after = ActionValidator.run(w, "C", [action, END])
        self.assertEqual(after["disease_variant_used"]["C"], w["round"])
        self.assertNotIn("disease_science_pause", after["cities"][city_id])

    def test_israel_lehrhaus_nothilfe_costs_one_gold_and_falls_back_at_zero_gold(self):
        w = new_hex(19, disease=True)
        w = to_active(w, "D")
        city_id = next(j for j, t in w["cities"].items() if t["c"] == "D")
        t = w["cities"][city_id]
        t["buildings"].append("Lehrhaus")
        t["build"] = "Kaserne"
        t["work"] = 0
        t["disease"].update(grace=0, risk=dict(pest=100, malaria=0, cholera=0),
                            focus="pest", phase="crisis", remaining=3, crises=1)
        aid = measure(city_id, "nothilfe")
        # Mit 1 Gold: Lehrhaus-Nothilfe (Bau läuft weiter, 1 Gold abgezogen).
        w["civs"]["D"]["gold"] = 1
        self.assertIn(aid, legal(w, "D"))
        preview = ActionValidator.run(w, "D", [aid], complete=False)
        self.assertEqual(preview["civs"]["D"]["gold"], 0)
        after = ActionValidator.run(w, "D", [aid, END])
        self.assertGreater(after["cities"][city_id]["work"], 0)
        self.assertEqual(after["disease_variant_used"]["D"], w["round"])
        # Ohne Gold (0 Gold): regulärer Bauzug-Ausweg bleibt legal und frei von Goldkosten.
        broke = deepcopy(w)
        broke["civs"]["D"]["gold"] = 0
        self.assertIsNone(disease.nothilfe_variant(broke, broke["cities"][city_id]))
        self.assertIn(aid, legal(broke, "D"))
        after_broke = ActionValidator.run(broke, "D", [aid, END])
        self.assertEqual(after_broke["cities"][city_id]["work"], 0)

    async def test_plan_uses_discounted_costs_visibility_and_passes_audit(self):
        import httpx
        from ai.ollama.client import _plan
        from ai.state import StateSerializer

        w = new_hex(19, disease=True)
        w = to_active(w, "C")
        city_id = next(j for j, t in w["cities"].items() if t["c"] == "C")
        w["cities"][city_id]["buildings"].append("Akademie")
        w["cities"][city_id]["disease"].update(
            grace=0, risk=dict(pest=60, malaria=0, cholera=0), focus="pest", phase="warning"
        )
        w["civs"]["C"]["gold"] = 3  # 2 für Vorsorge, 1 für zusätzlichen Unterhalt

        # Snapshot zeigt variant für eigene Stadt, aber niemals fremde spy-Daten.
        snap = StateSerializer.snapshot(w, "C")
        self.assertEqual(snap["cities"][city_id]["disease"]["variant"]["id"], "akademie_vorsorge")
        self.assertEqual(snap["cities"][city_id]["disease"]["variant"]["cost"], 2)
        self.assertNotIn("spy", snap["cities"][city_id]["disease"])

        def offline(request):
            raise httpx.ConnectError("offline", request=request)

        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "variant_audit.db"):
            app.save("variant-audit", 0, "human", w, {})
            async with httpx.AsyncClient(transport=httpx.MockTransport(offline)) as client:
                after, event = await _plan(deepcopy(w), "C", client, timeout=5, model="test-model")
            self.assertEqual(event["actions"], [measure(city_id, "vorsorge", bar="pest"), END])
            app.save("variant-audit", 1, "human", after, dict(event, actor="C"))
            self.assertEqual(verify("variant-audit"), 1)


