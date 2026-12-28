import copy
import tempfile
import unittest
from pathlib import Path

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


class BalanceAuditTests(unittest.TestCase):
    def test_realm_remapping_changes_identity_not_start_positions(self):
        world = new_hex(19)
        world["civ_models"] = {"A": "model-a", "B": "model-b", "C": "model-c"}
        original = copy.deepcopy(world)
        positions = sorted(city["p"] for city in world["cities"].values())

        swapped = remap_realms_by_start_position(world, ("B", "C", "A"))

        self.assertEqual(world, original)
        self.assertEqual(
            {city["c"]: city["p"] for city in swapped["cities"].values()},
            {"B": positions[0], "C": positions[1], "A": positions[2]},
        )
        self.assertEqual(swapped["active"], "B")
        self.assertEqual(
            swapped["civ_models"],
            {"B": "model-a", "C": "model-b", "A": "model-c"},
        )
        self.assertEqual(swapped["civ_rules"]["B"]["scope"], "player")
        self.assertEqual(
            swapped["difficulty_snapshot"]["civ_rules"],
            swapped["civ_rules"],
        )
        assert_world_invariants(swapped)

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
        report = run_audit(5, seeds=1, stress_games=1, max_seconds=60, progress=False)

        self.assertTrue(report["metadata"]["complete"])
        self.assertEqual(report["metadata"]["balance_scenarios_processed"], 36)
        self.assertEqual(report["metadata"]["scenarios_processed"], 37)
        self.assertEqual(report["hex"]["A"]["scenarios"], 6)
        self.assertEqual(report["legacy_square"]["C"]["scenarios"], 6)
        self.assertEqual(report["stress"]["replay_verified_games"], 1)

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
