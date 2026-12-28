import asyncio
import json
import unittest
from collections import Counter
from unittest.mock import patch

import httpx

from ai.ollama import client as ollama_client
from ai.ollama.client import difficulty_prompt_block
from ai_benchmark import (
    GameRecord,
    TurnRecord,
    build_report,
    parse_models,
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
        models = {"A": "model-a", "B": "model-b", "C": "model-c"}
        requests = []

        class DelayedTransport(httpx.AsyncBaseTransport):
            async def handle_async_request(self, request):
                await asyncio.sleep(0.005)
                payload = json.loads(request.content)
                view = json.loads(payload["messages"][1]["content"])
                requests.append((view["me"], payload["model"]))
                answer = {"reason": "Wait", "mode": "IDLE", "target": None}
                return httpx.Response(
                    200,
                    json={"done": True, "message": {"content": json.dumps(answer)}},
                    request=request,
                )

        async def run():
            with patch.object(ollama_client, "LIMIT", asyncio.Semaphore(18)):
                async with httpx.AsyncClient(transport=DelayedTransport()) as client:
                    return await run_head_to_head(
                        models, games=6, seed_start=19, client=client,
                        parallelism=6, max_turns=6,
                    )

        report = asyncio.run(run())

        expected = Counter(
            (civ, model)
            for civ in "ABC"
            for model in models.values()
            for _ in range(2)
        )
        self.assertEqual(Counter(requests), expected)
        self.assertEqual(report["metadata"]["games_completed"], 6)
        self.assertEqual(report["metrics"]["turns"], 36)
        self.assertEqual(report["metrics"]["ollama_calls"], len(requests))
        self.assertEqual(report["metrics"]["ollama_calls_per_game"], 3)
        self.assertEqual(report["metrics"]["turns_by_source"], {"Ollama": 18, "Engine-Routine": 18})
        for game in report["games"]:
            self.assertEqual([turn["attempts_made"] for turn in game["turns"]], [1, 1, 1, 0, 0, 0])


if __name__ == "__main__":
    unittest.main()
