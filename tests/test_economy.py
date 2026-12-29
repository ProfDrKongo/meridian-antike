"""Deterministic treasury, upkeep, policy, and rush-buy tests."""
import json
import tempfile
import unittest
from copy import deepcopy
from importlib.util import find_spec
from pathlib import Path
from unittest.mock import patch

from ai.state import StateSerializer
from engine.game import (
    ActionValidator, borders, economy_advisor, economy_summary, finish, income,
    city, distance_on, legal, new_hex, passable, spawn, tile_work_parts, tile_yields, work_breakdown,
)
from rules.catalog import END


replay = unittest.skipUnless(all(find_spec(p) for p in ("fastapi", "httpx", "jsonschema")),
                             "Replay requires the application dependencies")


class EconomyTests(unittest.TestCase):
    def test_serf_distance_and_suspended_cost_rows(self):
        w = new_hex(19, difficulty="serf", culture=True)
        w["cities"]["37"]["buildings"].append("Markt")
        for radius in (2, 3):
            p = next(p for p in range(len(w["tiles"])) if passable(w, p)
                     and p not in borders(w) and distance_on(w, 37, p) == radius)
            for u in w["units"].values():
                if u["c"] == "A":
                    u["p"] = p
            costs = economy_summary(w, "A")["upkeep"]
            self.assertEqual(costs["units_overseas"], int(radius == 3))
            self.assertEqual(costs["units_civil"], 0)
        self.assertGreater(costs["buildings"], 0)
        w["civs"]["A"].update(gold=-5, bankruptcy_level=2, deficit_rounds=2)
        report = economy_summary(w, "A")
        self.assertEqual(report["upkeep"]["total"], 1)
        self.assertEqual(sum(row["upkeep"] for row in report["top_cost_units"]), 1)
        rows = economy_advisor(w, "A")["cities"]
        if not isinstance(rows, list):
            self.fail("Expected advisor city rows")
        self.assertEqual(rows[0]["upkeep"], 0)
        w["civs"]["A"]["gold"] = 0
        restored = economy_summary(w, "A")["upkeep"]
        self.assertEqual(restored, costs)

    @replay
    def test_bankruptcy_replay_protects_each_city_and_breaks_ties_by_id(self):
        import app
        from audit import verify
        w = new_hex(19, difficulty="serf")
        city(w, "A", 54)
        spawn(w, "A", 54, "Wache")
        for p in (36, 36, 37):
            spawn(w, "A", p, "Wache")
        w["civs"]["A"]["gold"] = -100
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d)/"stages.db"):
            app.save("stages", 0, "human", w, {})
            for turn in range(1, 26):
                c = w["active"]
                before = set(w["units"])
                w = ActionValidator.run(w, c, [END])
                app.save("stages", turn, "human", w, dict(actor=c, actions=[END]))
                if c == "A":
                    expected = {13: "A5", 17: "A6", 21: "A1"}.get(turn)
                    self.assertEqual(before - set(w["units"]), {expected} if expected else set())
            self.assertEqual(verify("stages"), 25)
        self.assertEqual({k for k in w["units"] if k.startswith("A")}, {"A2", "A3", "A4", "A7"})

    def test_distant_military_precedes_nearby_unit_and_recovery_restores_charges(self):
        w = new_hex(19, difficulty="serf")
        faction = w["civs"]["A"]
        faction.update(gold=-100, deficit_rounds=3, bankruptcy_level=2)
        for radius in (2, 3):
            p = next(p for p in range(len(w["tiles"])) if passable(w, p)
                     and p not in borders(w) and distance_on(w, 37, p) == radius)
            spawn(w, "A", p, "Wache")
        w["cities"]["37"]["buildings"].append("Markt")
        finish(w, "A")
        self.assertIn("A4", w["units"])
        self.assertNotIn("A5", w["units"])
        self.assertIn("A1", w["units"])
        self.assertEqual(economy_summary(w, "A")["upkeep"]["buildings"], 0)
        faction["gold"] = 0
        self.assertGreater(economy_summary(w, "A")["upkeep"]["buildings"], 0)
        # A new negative closing balance starts a fresh sequence.
        w["rules"].update(upkeep_enabled=True, upkeep_mult=100)
        finish(w, "A")
        self.assertEqual((faction["bankruptcy_level"], faction["deficit_rounds"]), (1, 1))
        self.assertIn("A4", w["units"])

    def test_rush_rejected_even_in_preview_until_funded(self):
        w = new_hex(19)
        w["cities"]["37"].update(build="Kaserne", work=11)
        rush = dict(type="RUSH_BUY", city="37")
        for gold in (-1, 0):
            w["civs"]["A"]["gold"] = gold
            self.assertNotIn(rush, legal(w, "A"))
            with self.assertRaises(ValueError):
                ActionValidator.run(w, "A", [rush], complete=False)
        w["civs"]["A"]["gold"] = 1
        self.assertIn(rush, legal(w, "A"))

    def test_income_upkeep_and_net_breakdown_reconcile(self):
        world = new_hex(19)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        world["civs"]["A"].update(
            gold=27, economy_policy="MERCANTILISM",
        )
        town["buildings"] = ["Markt"]
        world["economy_events"]["A"] = dict(trade=3, loot=6)

        summary = economy_summary(world, "A")
        city_gold = sum(
            income(world, city)[2]
            for city in world["cities"].values() if city["c"] == "A"
        )
        self.assertEqual(summary["treasury"], 27)
        self.assertEqual(summary["income"]["total"], city_gold + 9)
        self.assertEqual(
            sum(summary["income"][key] for key in (
                "tiles", "buildings", "trade", "wonders", "loot"
            )),
            summary["income"]["total"],
        )
        self.assertEqual(
            sum(summary["upkeep"][key] for key in (
                "buildings", "units_civil", "units_military",
                "units_overseas", "diplomacy",
            )),
            summary["upkeep"]["total"],
        )
        self.assertEqual(
            summary["net_per_turn"],
            summary["income"]["total"] - summary["upkeep"]["total"],
        )
        self.assertEqual(summary["top_cost_cities"][0]["id"], city_id)
        self.assertEqual(StateSerializer.snapshot(world, "A")["economySummary"], summary)

    def test_advisor_city_rows_and_deficit_projection(self):
        world = new_hex(19)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        town["buildings"] = ["Markt", "Kornspeicher"]
        town.update(build="Kornspeicher", work=2)
        before = deepcopy(world)
        summary = economy_summary(world, "A")
        advisor = economy_advisor(world, "A")
        rows = advisor["cities"]
        if not isinstance(rows, list):
            self.fail("Expected advisor city rows")
        self.assertEqual(world, before)
        self.assertEqual(
            sum(row["upkeep"] for row in rows),
            summary["upkeep"]["buildings"],
        )
        row = next(item for item in rows if item["id"] == city_id)
        self.assertEqual(row["gold_income"], income(world, town)[2])
        self.assertEqual(row["balance"], row["gold_income"] - row["upkeep"])
        self.assertEqual(row["project"], "Kornspeicher")
        self.assertEqual(row["rush_cost"], (row["work_remaining"] + 1) // 2)
        self.assertEqual(row["work_per_turn"], income(world, town)[1])
        self.assertEqual(row["work_factors"]["total"], row["work_per_turn"])
        self.assertEqual(
            row["rounds_remaining"],
            (row["work_remaining"] + row["work_per_turn"] - 1) // row["work_per_turn"],
        )
        self.assertEqual(advisor["rounds_to_zero"], 0)

        world["rules"].update(upkeep_enabled=True, upkeep_mult=100)
        world["civs"]["A"]["gold"] = 40
        deficit = economy_advisor(world, "A")
        net = economy_summary(world, "A")["net_per_turn"]
        self.assertLess(net, 0)
        self.assertEqual(deficit["rounds_to_zero"], (40 + -net - 1) // -net)
        world["civs"]["A"]["gold"] = 0
        self.assertEqual(economy_advisor(world, "A")["rounds_to_zero"], 0)

    def test_advisor_modal_and_treasury_hud_wired(self):
        root = Path(__file__).resolve().parents[1]
        html = (root / "ui" / "index.html").read_text(encoding="utf-8")
        js = (root / "ui" / "game.js").read_text(encoding="utf-8")
        css = (root / "ui" / "style.css").read_text(encoding="utf-8")
        self.assertIn("Wirtschaftsberater", html)
        self.assertIn('id="treasury-tip"', html)
        self.assertIn('id="finance-city-table"', html)
        self.assertNotIn("finance-cities", html)
        for label in (
            "Einnahmen: ", "Ausgaben: ", "Netto: ", "state.v.economyAdvisor",
            "Straßen-Handelsrouten", "Weltwunder & Sonderboni",
            "Plünderung & Einmaliges", "Gebäude-Unterhalt", "Zivile Einheiten",
            "Militärische Einheiten", "Diplomatie & Tribute", "Bevölkerung",
            "Bauprojekt", "event.key.toLowerCase() !== 'g'", "signedGold",
        ):
            with self.subTest(label=label):
                self.assertIn(label, js)
        for rule in (
            ".treasury-button.is-positive", ".treasury-button.is-neutral",
            ".treasury-button.is-negative", ".treasury-tip", ".finance-ledger",
            ".finance-table", ".city-work-factors",
        ):
            with self.subTest(rule=rule):
                self.assertIn(rule, css)

    def test_city_menu_shows_work_cost_rounds_and_rush_buy(self):
        root = Path(__file__).resolve().parents[1]
        js = (root / "ui" / "game.js").read_text(encoding="utf-8")
        self.assertNotIn("Zu wenig Gold", js)
        self.assertNotIn("definition[1]", js)
        for needle in (
            "cityWorkPerTurn(", "roundsText(", "Arbeit · ' + roundsText(rounds)",
            "'Beschleunigen · '", "RUSH_BUY", "kein Gold", "Arbeit/Runde",
            "work_factors", "workFactors(", "workBreakdownText(", "workBreakdownTitle(",
            "city-work-factors", "Geländeerträge", "Modernisierungen", "Rohstoffbonus",
            "Kriegswirtschaft: +", "Glück ×",
        ):
            with self.subTest(needle=needle):
                self.assertIn(needle, js)

    def test_work_only_build_orders_and_build_time_scaling(self):
        world = new_hex(19)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        world["civs"]["A"]["gold"] = 0
        world["civs"]["A"]["tech"] = ["Maurer"]
        action = {"type": "PRODUCE", "city": city_id, "item": "Große Pyramiden"}
        self.assertIn(action, legal(world, "A"))
        queued = ActionValidator.run(world, "A", [action], complete=False)
        self.assertEqual(queued["civs"]["A"]["gold"], 0)
        self.assertEqual(queued["cities"][city_id]["build"], "Große Pyramiden")

        def rounds_until_done(source):
            trial = deepcopy(source)
            trial["cities"][city_id].update(build="Große Pyramiden", work=0)
            for round_number in range(1, 40):
                finish(trial, "A")
                if not trial["cities"][city_id]["build"]:
                    return round_number
            raise AssertionError("Weltwunder wurde nicht fertiggestellt")

        def work_after_one_round(source):
            trial = deepcopy(source)
            trial["cities"][city_id].update(build="Große Pyramiden", work=0)
            finish(trial, "A")
            return trial["cities"][city_id]["work"]

        base_work = income(world, town)[1]
        base_rounds = rounds_until_done(world)

        # More productive fields shorten the deterministic build time.
        hills = deepcopy(world)
        for p, (center, _) in borders(hills).items():
            if center == town["p"] and p != town["p"]:
                hills["tiles"][p] = "Hügel"
        self.assertGreater(income(hills, hills["cities"][city_id])[1], base_work)
        self.assertGreater(work_after_one_round(hills), work_after_one_round(world))
        self.assertLess(rounds_until_done(hills), base_rounds)

        # A mine on an owned tile adds one work point each round.
        mined = deepcopy(world)
        tile = next(p for p, (center, _) in borders(mined).items() if center == town["p"])
        mined["improvements"][tile] = {"kind": "MINE", "built_round": 1}
        self.assertEqual(income(mined, mined["cities"][city_id])[1], base_work + 1)
        self.assertEqual(work_after_one_round(mined), work_after_one_round(world) + 1)

    def test_work_breakdown_reconciles_with_income_and_stays_view_only(self):
        for seed in (19, 23, 31):
            world = new_hex(seed)
            for town in world["cities"].values():
                factors = work_breakdown(world, town)
                self.assertEqual(factors["total"], income(world, town)[1])
                self.assertEqual(
                    factors["subtotal"],
                    factors["population"] + factors["terrain"] + factors["improvements"]
                    + factors["buildings"] + factors["wonders"] + factors["supply"],
                )
                self.assertEqual(
                    factors["scaled"], int(factors["subtotal"] * factors["happiness_mult"])
                )
                self.assertEqual(factors["total"], factors["scaled"] + factors["policy"])
                for p, (center, _) in borders(world).items():
                    if center == town["p"]:
                        terrain_part, improvement_part = tile_work_parts(world, p)
                        self.assertEqual(
                            terrain_part + improvement_part, tile_yields(world, p)[1]
                        )
        world = new_hex(19)
        for realm in "ABCD":
            rows = economy_advisor(world, realm)["cities"]
            if not isinstance(rows, list):
                self.fail("Expected advisor city rows")
            for row in rows:
                self.assertEqual(row["work_factors"]["total"], row["work_per_turn"])
        advisor = economy_advisor(world, "A")
        self.assertEqual(json.loads(json.dumps(advisor)), advisor)
        snapshot = json.dumps(StateSerializer.snapshot(world, "A"))
        self.assertNotIn("work_factors", snapshot)
        self.assertNotIn("workBreakdown", snapshot)

    def test_work_breakdown_names_each_acceleration_factor(self):
        world = new_hex(19)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        town["pop"] = 4
        base = work_breakdown(world, town)
        self.assertEqual(base["population"], 4)
        self.assertEqual(base["buildings"], 0)
        self.assertEqual(base["wonders"], 0)
        self.assertEqual(base["policy"], 0)
        self.assertEqual(base["total"], income(world, town)[1])

        tiles = sorted(
            p for p, (center, _) in borders(world).items() if center == town["p"]
        )
        self.assertGreaterEqual(len(tiles), 3)

        # Bergwerk, Steinbruch und Holzfällerlager erscheinen als Modernisierung.
        improved = deepcopy(world)
        improved["tiles"][tiles[2]] = "Forst"
        improved["improvements"][tiles[0]] = {"kind": "MINE", "built_round": 1}
        improved["improvements"][tiles[1]] = {"kind": "QUARRY", "built_round": 1}
        improved["improvements"][tiles[2]] = {"kind": "LUMBER_CAMP", "built_round": 1}
        factors = work_breakdown(improved, improved["cities"][city_id])
        self.assertEqual(factors["improvements"] - base["improvements"], 1 + 1 + 2)
        self.assertEqual(factors["total"], income(improved, improved["cities"][city_id])[1])

        # Nilometer bringt +2 Arbeit mit Aue/Fluss im Stadtgebiet.
        floodplain = deepcopy(world)
        floodplain["tiles"][tiles[0]] = "Aue"
        floodplain["cities"][city_id]["buildings"] = ["Nilometer"]
        factors = work_breakdown(floodplain, floodplain["cities"][city_id])
        self.assertEqual(factors["buildings"], 2)
        self.assertEqual(factors["total"], income(floodplain, floodplain["cities"][city_id])[1])

        # Große Pyramiden bringen +1 Arbeit je eigener Stadt.
        pyramid = deepcopy(world)
        pyramid["wonders_built"]["Große Pyramiden"] = dict(civ="A", city=city_id, round=1)
        factors = work_breakdown(pyramid, pyramid["cities"][city_id])
        self.assertEqual(factors["wonders"], 1)
        self.assertEqual(factors["total"], income(pyramid, pyramid["cities"][city_id])[1])

        # Projektbezogener Rohstoffbonus: Eisen aus einem Bergwerk für eine Wache.
        supply = deepcopy(world)
        supply["resources"][str(tiles[0])] = "Eisen"
        supply["improvements"][tiles[0]] = {"kind": "MINE", "built_round": 1}
        supply["cities"][city_id]["build"] = "Wache"
        factors = work_breakdown(supply, supply["cities"][city_id])
        self.assertEqual(factors["supply"], 1)
        self.assertEqual(factors["total"], income(supply, supply["cities"][city_id])[1])

        # Glück skaliert die Summe, Kriegswirtschaft kommt danach dazu.
        unhappy = deepcopy(world)
        unhappy["rules"]["happiness_offset"] = -4
        unhappy["civ_rules"] = {}
        factors = work_breakdown(unhappy, unhappy["cities"][city_id])
        self.assertEqual(factors["happiness_mult"], 0.5)
        self.assertEqual(factors["scaled"], int(factors["subtotal"] * 0.5))
        self.assertEqual(factors["total"], income(unhappy, unhappy["cities"][city_id])[1])

        policy = deepcopy(world)
        policy["civs"]["A"]["economy_policy"] = "WAR_ECONOMY"
        factors = work_breakdown(policy, policy["cities"][city_id])
        self.assertEqual(factors["policy"], 1)
        self.assertEqual(factors["total"], base["total"] + 1)

    def test_overseas_supply_and_two_turn_deficit_cascade(self):
        world = new_hex(23)
        territory = borders(world)
        city_pos = next(c["p"] for c in world["cities"].values() if c["c"] == "A")
        from engine.game import distance_on
        overseas = next(
            p for p in range(len(world["tiles"]))
            if p not in territory and distance_on(world, p, city_pos) > 2
        )
        baseline = economy_summary(world, "A")["upkeep"]["units_overseas"]
        world["units"]["A1"]["p"] = overseas
        self.assertEqual(
            economy_summary(world, "A")["upkeep"]["units_overseas"],
            baseline + 1,
        )

        world["civs"]["A"]["gold"] = 0
        world["rules"]["upkeep_enabled"] = True
        world["rules"]["upkeep_mult"] = 100
        world["units"]["A1"].update(hp=8, used=True)
        finish(world, "A")
        self.assertEqual(world["civs"]["A"]["deficit_streak"], 1)
        self.assertEqual(world["civs"]["A"]["bankruptcy_level"], 1)
        self.assertIn("Stufe 1", world["civs"]["A"]["economy_notice"])
        science_before = world["civs"]["A"]["science"]
        normal_science = sum(
            income(world, city)[3]
            for city in world["cities"].values() if city["c"] == "A"
        )
        finish(world, "A")
        self.assertEqual(world["civs"]["A"]["deficit_streak"], 2)
        self.assertEqual(world["civs"]["A"]["bankruptcy_level"], 2)
        self.assertEqual(
            world["civs"]["A"]["science"] - science_before,
            normal_science // 2,
        )
        self.assertIn("Forschung −50 %", world["civs"]["A"]["economy_notice"])

    @replay
    def test_rush_buy_and_policy_replay_after_json_roundtrip(self):
        import app
        from audit import verify
        world = new_hex(31)
        city_id, town = next(
            (key, city) for key, city in world["cities"].items() if city["c"] == "A"
        )
        world["civs"]["A"]["gold"] = 100
        town.update(build="Kornspeicher", work=0)
        actions = [
            {"type": "ECONOMY_POLICY", "policy": "MERCANTILISM"},
            {"type": "RUSH_BUY", "city": city_id},
            END,
        ]
        self.assertIn(actions[0], legal(world, "A"))
        self.assertIn(actions[1], legal(world, "A"))
        after_policy = ActionValidator.run(world, "A", actions[:1], complete=False)
        self.assertFalse(any(
            action["type"] == "ECONOMY_POLICY" for action in legal(after_policy, "A")
        ))
        result = ActionValidator.run(json.loads(json.dumps(world)), "A", actions)
        self.assertEqual(result["civs"]["A"]["economy_policy"], "MERCANTILISM")
        balanced = deepcopy(result)
        balanced["civs"]["A"]["economy_policy"] = "BALANCED"
        self.assertEqual(
            income(result, result["cities"][city_id])[2],
            income(balanced, balanced["cities"][city_id])[2] + 1,
        )
        self.assertEqual(
            income(result, result["cities"][city_id])[0],
            max(0, income(balanced, balanced["cities"][city_id])[0] - 1),
        )
        self.assertIn("Kornspeicher", result["cities"][city_id]["buildings"])
        self.assertIsNone(result["cities"][city_id]["build"])

        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/economy.db"
        ):
            app.save("economy", 0, "arena", world, {})
            app.save("economy", 1, "arena", result, dict(actor="A", actions=actions))
            self.assertEqual(verify("economy"), 1)

    def test_wonders_rebalanced_no_rush_buy_and_view_exposes_city_name(self):
        import app
        from rules.antike import WONDERS
        from rules.high_cultures import MONUMENTS
        for name, (work, *_) in WONDERS.items():
            self.assertGreaterEqual(work, 85, f"{name} too cheap: {work}")
        for name, (work, *_) in MONUMENTS.items():
            self.assertGreaterEqual(work, 115, f"{name} too cheap: {work}")

        world = new_hex(19, culture=True, disease=True)
        city_id = next(k for k, v in world["cities"].items() if v["c"] == "A")
        world["civs"]["A"]["tech"].append("Maurer")
        world["civs"]["A"]["gold"] = 500
        # Normal building still allows RUSH_BUY.
        world["cities"][city_id].update(build="Kaserne", work=1)
        self.assertTrue(any(a["type"] == "RUSH_BUY" and a["city"] == city_id for a in legal(world, "A")))
        # Classic wonder strictly blocks RUSH_BUY even with 500 gold.
        world["cities"][city_id].update(build="Große Pyramiden", work=1)
        self.assertFalse(any(a["type"] == "RUSH_BUY" and a["city"] == city_id for a in legal(world, "A")))
        # Culture monument strictly blocks RUSH_BUY.
        world["cities"][city_id].update(build="Tempel von Karnak", work=1)
        self.assertFalse(any(a["type"] == "RUSH_BUY" and a["city"] == city_id for a in legal(world, "A")))
        # app.view enriches wondersBuilt with cityName without mutating world.
        world["wonders_built"]["Große Pyramiden"] = dict(civ="A", city=city_id, round=12)
        frame = app.view("wonder_view", 0, "human", world, {})
        self.assertEqual(frame["wondersBuilt"]["Große Pyramiden"]["cityName"], world["cities"][city_id]["name"])
        self.assertNotIn("cityName", world["wonders_built"]["Große Pyramiden"])


if __name__ == "__main__":
    unittest.main()
