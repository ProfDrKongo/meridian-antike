import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from balance import expansion_benchmark
from balance_audit import (
    assert_world_invariants,
    randomized_stress_game,
    remap_realms_by_start_position,
    run_audit,
    summarize_family,
    write_report,
)
from engine.game import new_hex
from rules.antike import city_hp


class BalanceAuditTests(unittest.TestCase):
    def test_realm_remapping_changes_identity_not_start_positions(self):
        world = new_hex(19)
        world["civ_models"] = {realm: f"model-{realm.lower()}" for realm in world["civs"]}
        world["economy_events"]["D"]["trade"] = 2
        world["diplomacy"]["A|D"]["met"] = True
        world["diplomacy_queue"].append({"recipient": "A", "other_civ": "D"})
        world["civs"]["D"]["known"] = ["A"]
        world["wars"] = ["DX"]
        world["offers"] = [["D", "A", "TRADE"]]
        world["trades"] = {"CD": 5}
        world["war_peace"] = {"BD": 2}
        world["player"] = "D"
        world["winner"] = "D"
        original = copy.deepcopy(world)
        positions = sorted(city["p"] for city in world["cities"].values())

        swapped = remap_realms_by_start_position(world, ("B", "C", "D", "A"))

        self.assertEqual(world, original)
        self.assertEqual(
            {city["c"]: city["p"] for city in swapped["cities"].values()},
            dict(zip(("B", "C", "D", "A"), positions)),
        )
        for city in swapped["cities"].values():
            self.assertEqual(city["hp"], city_hp(city["c"]))
        self.assertEqual(swapped["active"], "B")
        self.assertEqual(
            swapped["civ_models"],
            {"B": "model-a", "C": "model-b", "D": "model-c", "A": "model-d"},
        )
        self.assertEqual(swapped["civ_rules"]["B"]["scope"], "player")
        self.assertEqual(
            swapped["difficulty_snapshot"]["civ_rules"],
            swapped["civ_rules"],
        )
        self.assertEqual(swapped["economy_events"]["A"]["trade"], 2)
        self.assertTrue(swapped["diplomacy"]["A|B"]["met"])
        self.assertEqual(swapped["diplomacy_queue"], [{"recipient": "B", "other_civ": "A"}])
        self.assertEqual(swapped["civs"]["A"]["known"], ["B"])
        self.assertEqual(swapped["wars"], ["AX"])
        self.assertEqual(swapped["offers"], [["A", "B", "TRADE"]])
        self.assertEqual(swapped["trades"], {"AD": 5})
        self.assertEqual(swapped["war_peace"], {"AC": 2})
        self.assertEqual(swapped["player"], "A")
        self.assertEqual(swapped["winner"], "A")
        assert_world_invariants(swapped)

    def test_remapping_requires_a_permutation_of_all_active_realms(self):
        world = new_hex(19)
        for order in ("ABC", "ABCC"):
            with self.subTest(order=order), self.assertRaises(ValueError):
                remap_realms_by_start_position(world, order)

    def test_expansion_benchmark_does_not_mutate_provided_world(self):
        world = new_hex(7)
        original = copy.deepcopy(world)

        result = expansion_benchmark("A", seed=7, world=world)

        self.assertEqual(world, original)
        self.assertEqual(result["winner"], "A")

    def test_randomized_stress_game_is_reproducible_and_replayable(self):
        first = randomized_stress_game(31)
        second = randomized_stress_game(31)

        self.assertEqual(first, second)
        self.assertTrue(first["replay_verified"])
        self.assertGreater(first["turns"], 0)

    def test_small_audit_reports_all_requested_scenarios(self):
        report = run_audit(5, seeds=1, stress_games=1, max_seconds=180, progress=False)

        self.assertTrue(report["metadata"]["complete"])
        self.assertEqual(report["metadata"]["seeds_processed"], 1)
        self.assertEqual(report["metadata"]["expected_balance_scenarios"], 114)
        self.assertEqual(report["metadata"]["balance_scenarios_processed"], 114)
        self.assertEqual(report["metadata"]["scenarios_processed"], 115)
        self.assertEqual(set(report["hex"]), set("ABCD"))
        self.assertEqual(set(report["legacy_square"]), set("ABC"))
        for realm_summary in report["hex"].values():
            self.assertEqual(realm_summary["scenarios"], 24)
            self.assertEqual(
                [position["scenarios"] for position in realm_summary["by_start_position"].values()],
                [6, 6, 6, 6],
            )
        for realm_summary in report["legacy_square"].values():
            self.assertEqual(realm_summary["scenarios"], 6)
        self.assertIn("D", report["stress"]["winner_counts"])
        self.assertEqual(report["stress"]["replay_verified_games"], 1)

    def test_partial_audit_retains_realms_without_counting_an_incomplete_seed(self):
        clock = iter((0, 0, 0, 0))
        with patch("balance_audit.time.monotonic", side_effect=lambda: next(clock, 2)):
            report = run_audit(5, seeds=1, stress_games=1, max_seconds=1, progress=False)

        self.assertFalse(report["metadata"]["complete"])
        self.assertEqual(report["metadata"]["seeds_processed"], 0)
        self.assertEqual(report["metadata"]["expected_balance_scenarios"], 114)
        self.assertEqual(report["metadata"]["balance_scenarios_processed"], 1)
        self.assertEqual(report["hex"]["D"]["scenarios"], 0)
        self.assertEqual(report["legacy_square"]["C"]["scenarios"], 0)

    def test_summary_omits_win_metrics_when_not_collected(self):
        summary = summarize_family(
            [{"realm": "A", "position": 10, "signal_round": 5}],
            ("signal_round",),
        )

        self.assertNotIn("wins", summary["A"])
        self.assertNotIn("win_rate", summary["A"])
        position = summary["A"]["by_start_position"]["10"]
        self.assertNotIn("wins", position)
        self.assertNotIn("win_rate", position)

    def test_report_refuses_overwrite_without_force(self):
        with tempfile.TemporaryDirectory() as tmp:
            report_path = Path(tmp) / "audit.json"
            write_report(report_path, {"run": 1})
            with self.assertRaises(FileExistsError):
                write_report(report_path, {"run": 2})
