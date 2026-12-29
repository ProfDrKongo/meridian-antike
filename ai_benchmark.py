#!/usr/bin/env python3
"""Run a rotated, concurrent head-to-head benchmark against local Ollama models."""
import argparse
import asyncio
import json
import math
import time
from collections import Counter
from dataclasses import asdict, dataclass
from itertools import permutations
from pathlib import Path
from typing import Optional

import httpx

from ai.ollama.client import TIMEOUT, decide
from engine.game import new, new_hex


@dataclass(frozen=True)
class TurnRecord:
    turn: int
    civ: str
    model_name: str
    source: str
    attempts_made: int
    retry_used: bool
    retry_succeeded: bool
    timeout_errors: int
    schema_errors: int


@dataclass(frozen=True)
class GameRecord:
    game_index: int
    seed: int
    civ_models: dict[str, str]
    winner: Optional[str]
    winner_model: str
    elapsed_seconds: float
    turns: tuple[TurnRecord, ...]


def validate_models(models, seats=None):
    if not isinstance(models, dict) or len(models) < 2:
        raise ValueError("models must map at least two civilization IDs to model names")
    if seats is not None and set(models) != set(seats):
        raise ValueError(f"models must cover exactly these civilizations: {', '.join(seats)}")
    if any(not isinstance(model, str) or not model.strip() for model in models.values()):
        raise ValueError("model names must be non-empty strings")
    normalized = {civ: models[civ].strip() for civ in (models if seats is None else seats)}
    if len(set(normalized.values())) != len(normalized):
        raise ValueError("head-to-head requires a distinct model name for each civilization")
    return normalized


def parse_models(value):
    models = {}
    try:
        for assignment in value.split(","):
            civ, model_name = assignment.split("=", 1)
            civ = civ.strip()
            if not civ or civ in models:
                raise ValueError(f"empty or duplicate civilization ID: {civ!r}")
            models[civ] = model_name
        return validate_models(models)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(str(exc)) from exc


def rotated_model_assignments(models, games, seats=None):
    models = validate_models(models, seats)
    rotation_size = math.factorial(len(models))
    if (isinstance(games, bool) or not isinstance(games, int)
            or games < 1 or games % rotation_size):
        raise ValueError(f"games must be a positive multiple of {rotation_size} for full seat rotation")
    orders = tuple(permutations(models.values()))
    return [
        dict(zip(models, orders[index % rotation_size]))
        for index in range(games)
    ]


async def play_game(world, client, game_index=0, seed=0, max_turns=None,
                    timeout=TIMEOUT):
    if max_turns is None:
        max_turns = 60 * len(world["civs"])
    if isinstance(max_turns, bool) or not isinstance(max_turns, int) or max_turns < 1:
        raise ValueError("max_turns must be a positive integer")
    if (isinstance(timeout, bool) or not isinstance(timeout, (int, float))
            or not math.isfinite(timeout) or timeout <= 0):
        raise ValueError("timeout must be a finite positive number")
    started = time.monotonic()
    turn_records = []
    civ_models = validate_models(world.get("civ_models"), tuple(world["civs"]))

    while not world.get("winner") and len(turn_records) < max_turns:
        civ = world["active"]
        model_name = civ_models[civ]
        world, event = await decide(
            world, client, timeout=timeout, model_name=model_name
        )
        attempts = event.get("attempts", [])
        retry_used = len(attempts) > 1
        source = event.get("source", "Unknown")
        if not isinstance(source, str):
            raise TypeError("Expected a string for decision source")
        turn_records.append(TurnRecord(
            turn=len(turn_records) + 1,
            civ=civ,
            model_name=model_name,
            source=source,
            attempts_made=len(attempts),
            retry_used=retry_used,
            retry_succeeded=retry_used and event.get("source") == "Ollama",
            timeout_errors=sum(attempt.get("error_kind") == "timeout" for attempt in attempts),
            schema_errors=sum(attempt.get("error_kind") == "schema" for attempt in attempts),
        ))

    winner = world.get("winner")
    return GameRecord(
        game_index=game_index,
        seed=seed,
        civ_models=civ_models,
        winner=winner,
        winner_model=civ_models.get(winner, "") if winner in civ_models else "",
        elapsed_seconds=round(time.monotonic() - started, 6),
        turns=tuple(turn_records),
    )


def build_report(games, wall_clock_seconds, requested_games):
    turns = [turn for game in games for turn in game.turns]
    # Count model requests including retries, not local decisions or cache hits.
    calls = sum(turn.attempts_made for turn in turns)
    retry_turns = sum(turn.retry_used for turn in turns)
    retry_successes = sum(turn.retry_succeeded for turn in turns)
    metrics = {
        "turns": len(turns),
        "turns_by_source": dict(Counter(turn.source for turn in turns)),
        "ollama_calls": calls,
        "ollama_calls_per_game": round(calls / len(games), 4) if games else None,
        "retry_turns": retry_turns,
        "retry_rate": round(retry_turns / len(turns), 4) if turns else None,
        "retry_successes": retry_successes,
        "retry_success_rate": round(retry_successes / retry_turns, 4) if retry_turns else None,
        "timeout_errors": sum(turn.timeout_errors for turn in turns),
        "schema_errors": sum(turn.schema_errors for turn in turns),
    }
    model_names = sorted({
        model_name
        for game in games
        for model_name in game.civ_models.values()
    })
    model_results = {}
    for model_name in model_names:
        appearances = [game for game in games if model_name in game.civ_models.values()]
        wins = sum(game.winner_model == model_name for game in appearances)
        model_results[model_name] = {
            "games": len(appearances),
            "wins": wins,
            "win_rate": round(wins / len(appearances), 4) if appearances else None,
        }

    return {
        "metadata": {
            "games_requested": requested_games,
            "games_completed": len(games),
            "wall_clock_seconds": round(wall_clock_seconds, 3),
            "game_time_seconds_total": round(
                sum(game.elapsed_seconds for game in games), 3
            ),
        },
        "metrics": metrics,
        "models": model_results,
        "games": [
            {
                "game_index": game.game_index,
                "seed": game.seed,
                "civ_models": game.civ_models,
                "winner": game.winner,
                "winner_model": game.winner_model,
                "elapsed_seconds": game.elapsed_seconds,
                "ollama_calls": sum(turn.attempts_made for turn in game.turns),
                "turns": [asdict(turn) for turn in game.turns],
            }
            for game in games
        ],
    }


async def run_head_to_head(models, games, seed_start, client, parallelism=1,
                           max_turns=None, timeout=TIMEOUT, legacy=False):
    if isinstance(parallelism, bool) or not isinstance(parallelism, int) or parallelism < 1:
        raise ValueError("parallelism must be a positive integer")
    if max_turns is not None and (isinstance(max_turns, bool) or not isinstance(max_turns, int) or max_turns < 1):
        raise ValueError("max_turns must be a positive integer")
    if (isinstance(timeout, bool) or not isinstance(timeout, (int, float))
            or not math.isfinite(timeout) or timeout <= 0):
        raise ValueError("timeout must be a finite positive number")

    semaphore = asyncio.Semaphore(parallelism)
    started = time.monotonic()

    create_world = new if legacy else new_hex
    first_world = create_world(seed_start, human_player=None)
    seats = tuple(first_world["civs"])
    rotation_size = math.factorial(len(seats))
    if max_turns is None:
        max_turns = 60 * len(seats)
    if games is None:
        games = rotation_size
    assignments = rotated_model_assignments(models, games, seats)

    async def run_one(index, assignment):
        async with semaphore:
            seed = seed_start + index // rotation_size
            world = first_world if index == 0 else create_world(seed, human_player=None)
            world["civ_models"] = assignment
            return await play_game(
                world, client, game_index=index, seed=seed, max_turns=max_turns,
                timeout=timeout,
            )

    records = await asyncio.gather(*(
        run_one(index, assignment)
        for index, assignment in enumerate(assignments)
    ))
    return build_report(records, time.monotonic() - started, games)


def write_report(path, report, force=False):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w" if force else "x", encoding="utf-8") as stream:
        json.dump(report, stream, ensure_ascii=False, indent=2)


async def _run_cli(args):
    async with httpx.AsyncClient(timeout=None, trust_env=False) as client:
        return await run_head_to_head(
            args.models, args.games, args.seed, client,
            parallelism=args.parallelism, max_turns=args.max_turns,
            timeout=args.timeout, legacy=args.legacy,
        )


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Run a rotated head-to-head benchmark using the local Ollama API."
    )
    parser.add_argument("--models", type=parse_models, required=True,
                        help="Distinct model assignments for seats A, B, C, and D (A, B, and C with --legacy).")
    parser.add_argument("--games", type=int,
                        help="Number of games in full rotations. Defaults to one rotation (24 games, or 6 with --legacy).")
    parser.add_argument("--legacy", action="store_true",
                        help="Use the three-civilization 9×9 world.")
    parser.add_argument("--seed", type=int, default=19)
    parser.add_argument("--parallelism", type=int, default=1)
    parser.add_argument("--max-turns", type=int, help="Turn limit per game; defaults to 60 rounds for initial realm count.")
    parser.add_argument("--timeout", type=float, default=TIMEOUT)
    parser.add_argument("--out", help="Optional JSON report path; defaults to stdout.")
    parser.add_argument("--force", action="store_true",
                        help="Allow overwriting an existing report.")
    args = parser.parse_args(argv)
    if (args.parallelism < 1 or (args.max_turns is not None and args.max_turns < 1)
            or not math.isfinite(args.timeout) or args.timeout <= 0):
        parser.error("--parallelism, --max-turns, and --timeout must be positive and finite")
    if args.out and Path(args.out).exists() and not args.force:
        parser.error(f"{args.out} already exists; choose another path or pass --force")

    try:
        report = asyncio.run(_run_cli(args))
    except ValueError as exc:
        parser.error(str(exc))
    if args.out:
        write_report(args.out, report, force=args.force)
    else:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
