import asyncio
import json
import unittest
from collections import Counter
from contextvars import ContextVar
from unittest.mock import patch

import httpx

from ai.ollama import client as ollama_client
from ai.ollama.client import difficulty_prompt_block
from ai_benchmark import (
    GameRecord,
    TurnRecord,
    build_report,
    parse_models,
    play_game,
    rotated_model_assignments,
    run_head_to_head,
)
from engine.game import new_hex


class DifficultyPromptTests(unittest.TestCase):
    def test_knight_has_no_difficulty_prompt_block(self):
        world = new_hex(3, human_player=None)

        block, raw_values = difficulty_prompt_block(world, "B")

        self.assertEqual(block, "")
        self.assertEqual(raw_values, {})

    def test_weight_boundaries_map_to_verbal_rules_without_raw_values(self):
        world = new_hex(3, difficulty="duke", human_player=None)
        boundaries = {
            "aggression_weight": (
                (0.33, "Defensiv"),
                (0.34, "Ausgewogen"),
                (0.66, "Ausgewogen"),
                (0.67, "Offensiv"),
            ),
            "diplomacy_strictness": (
                (0.33, "Kompromissbereit"),
                (0.34, "Ausgewogen"),
                (0.66, "Ausgewogen"),
                (0.67, "Anspruchsvoll"),
            ),
            "trade_leniency": (
                (0.33, "Zurückhaltend"),
                (0.34, "Ausgewogen"),
                (0.66, "Ausgewogen"),
                (0.67, "Handelsfreudig"),
            ),
        }
        for field, cases in boundaries.items():
            for value, expected in cases:
                with self.subTest(field=field, value=value):
                    world["civ_rules"]["B"]["ai"].update({
                        name: 0.5 for name in boundaries
                    })
                    world["civ_rules"]["B"]["ai"][field] = value
                    block, raw_values = difficulty_prompt_block(world, "B")
                    self.assertIn(expected, block)
                    self.assertEqual(raw_values[field], value)
                    self.assertNotIn(str(value), block)
                    self.assertNotIn("0.5", block)


class BenchmarkTests(unittest.TestCase):
    def test_models_cli_value_maps_all_three_seats(self):
        self.assertEqual(
            parse_models("A=model-a,B=model-b,C=model-c"),
            {"A": "model-a", "B": "model-b", "C": "model-c"},
        )

    def test_four_seat_rotation_includes_every_assignment(self):
        models = parse_models("D=model-d,B=model-b,A=model-a,C=model-c")

        assignments = rotated_model_assignments(models, 48, tuple("ABCD"))

        self.assertEqual(len({tuple(assignment.values()) for assignment in assignments[:24]}), 24)
        self.assertEqual(assignments[:24], assignments[24:])
        with self.assertRaisesRegex(ValueError, "multiple of 24"):
            rotated_model_assignments(models, 6, tuple("ABCD"))

    def test_hex_world_rejects_missing_model_before_any_turn(self):
        models = parse_models("A=model-a,B=model-b,C=model-c")
        world = new_hex(19, human_player=None, civ_models=models)

        with self.assertRaisesRegex(ValueError, "A, B, C, D"):
            asyncio.run(play_game(world, None))

    def test_explicit_legacy_mode_runs_three_seat_rotation(self):
        models = parse_models("A=model-a,B=model-b,C=model-c")

        async def fake_decide(world, client, *, timeout, model_name):
            self.assertNotIn("grid", world)
            self.assertEqual(set(world["civs"]), set(models))
            self.assertEqual(world["civ_models"][world["active"]], model_name)
            return world, {"source": "Ollama"}

        with patch("ai_benchmark.decide", fake_decide):
            report = asyncio.run(run_head_to_head(
                models, games=None, seed_start=19, client=None,
                max_turns=1, legacy=True,
            ))

        self.assertEqual(report["metadata"]["games_completed"], 6)
        self.assertEqual({game["seed"] for game in report["games"]}, {19})

    def test_default_turn_budget_covers_sixty_rounds(self):
        for legacy, seats in ((False, "ABCD"), (True, "ABC")):
            models = {c: f"model-{c}" for c in seats}
            budgets = []

            async def fake_play(world, client, **kwargs):
                budgets.append(kwargs["max_turns"])
                return GameRecord(kwargs["game_index"], kwargs["seed"],
                                  world["civ_models"], None, "", 0, ())

            with patch("ai_benchmark.play_game", fake_play):
                asyncio.run(run_head_to_head(
                    models, games=None, seed_start=19, client=None, legacy=legacy))
            self.assertEqual(len(budgets), 6 if legacy else 24)
            self.assertEqual(set(budgets), {60 * len(seats)})

    def test_report_includes_retry_metrics_and_separate_elapsed_times(self):
        games = (
            GameRecord(
                game_index=0, seed=19, civ_models={"A": "m1", "B": "m2", "C": "m3"},
                winner="A", winner_model="m1", elapsed_seconds=1.1,
                turns=(
                    TurnRecord(1, "A", "m1", "Ollama", 2, True, True, 1, 0),
                    TurnRecord(2, "B", "m2", "Fallback", 2, True, False, 0, 1),
                ),
            ),
            GameRecord(
                game_index=1, seed=19, civ_models={"A": "m2", "B": "m1", "C": "m3"},
                winner=None, winner_model="", elapsed_seconds=0.9,
                turns=(TurnRecord(1, "A", "m2", "Ollama", 1, False, False, 0, 0),),
            ),
        )

        report = build_report(games, wall_clock_seconds=1.25, requested_games=2)

        self.assertEqual(report["metrics"]["ollama_calls"], 5)
        self.assertEqual(report["metrics"]["ollama_calls_per_game"], 2.5)
        self.assertEqual([game["ollama_calls"] for game in report["games"]], [4, 1])
        self.assertEqual(report["metrics"]["turns_by_source"], {"Ollama": 2, "Fallback": 1})
        self.assertEqual(report["metrics"]["retry_turns"], 2)
        self.assertEqual(report["metrics"]["retry_rate"], 0.6667)
        self.assertEqual(report["metrics"]["retry_success_rate"], 0.5)
        self.assertEqual(report["metrics"]["timeout_errors"], 1)
        self.assertEqual(report["metrics"]["schema_errors"], 1)
        self.assertEqual(report["metadata"]["wall_clock_seconds"], 1.25)
        self.assertEqual(report["metadata"]["game_time_seconds_total"], 2.0)

    def test_parallel_games_keep_rotated_model_assignments_isolated(self):
        models = parse_models("A=model-a,B=model-b,C=model-c,D=model-d")
        requests = []
        current_assignment = ContextVar("current_assignment")

        async def track_decision(world, client, **kwargs):
            token = current_assignment.set(world["civ_models"])
            try:
                return await ollama_client.decide(world, client, **kwargs)
            finally:
                current_assignment.reset(token)

        self_case = self

        class DelayedTransport(httpx.AsyncBaseTransport):
            async def handle_async_request(self, request):
                await asyncio.sleep(0.005)
                payload = json.loads(request.content)
                view = json.loads(payload["messages"][1]["content"])
                self_case.assertEqual(payload["model"], current_assignment.get()[view["me"]])
                requests.append((view["me"], payload["model"]))
                answer = {"reason": "Wait", "mode": "IDLE", "target": None}
                return httpx.Response(
                    200,
                    json={"done": True, "message": {"content": json.dumps(answer)}},
                    request=request,
                )

        async def run():
            with (patch.object(ollama_client, "LIMIT", asyncio.Semaphore(24)),
                  patch("ai_benchmark.decide", track_decision)):
                async with httpx.AsyncClient(transport=DelayedTransport()) as client:
                    return await run_head_to_head(
                        models, games=None, seed_start=19, client=client,
                        parallelism=6, max_turns=8,
                    )

        report = asyncio.run(run())

        expected = Counter(
            (civ, model)
            for civ in models
            for model in models.values()
            for _ in range(6)
        )
        self.assertEqual(Counter(requests), expected)
        self.assertEqual(report["metadata"]["games_completed"], 24)
        self.assertEqual(report["metrics"]["turns"], 192)
        self.assertEqual(report["metrics"]["ollama_calls"], len(requests))
        self.assertEqual(report["metrics"]["ollama_calls_per_game"], 4)
        self.assertEqual(report["metrics"]["turns_by_source"], {"Ollama": 96, "Engine-Routine": 96})
        for game in report["games"]:
            self.assertEqual([turn["attempts_made"] for turn in game["turns"]], [1, 1, 1, 1, 0, 0, 0, 0])


if __name__ == "__main__":
    unittest.main()
