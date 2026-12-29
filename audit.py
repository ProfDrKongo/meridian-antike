"""Recompute every stored turn without calling Ollama."""
import sys
from app import load
from engine.game import (
    ActionValidator, apply_diplomacy_chat_outcome,
    execute_diplomacy_interaction, resolve_diplomacy_proposal,
)
from engine.strategy import apply_plan

_MISSING = object()


def normalize(state):
    # Backfill fields omitted by pre-0.2 / pre-0.4 / pre-expansion frames for deterministic comparisons.
    state.setdefault("trades", {})
    state.setdefault("wonders_built", {})
    for town in state["cities"].values():
        town.setdefault("buildings", [])
        town.setdefault("wonders", [])
    for faction in state.get("civs", {}).values():
        faction.setdefault("lastActions", [])
        faction.setdefault("explored", [])
        # Earlier frames did not serialize the inactive bankruptcy state.
        # Never infer a penalty level or overwrite a recorded value.
        if "upkeep_version" not in state and not faction.get("deficit_streak", 0):
            faction.setdefault("deficit_rounds", 0)
            faction.setdefault("bankruptcy_level", 0)
            faction.setdefault("last_bankruptcy_action", "")
    return state


def _first_difference(left, right, path):
    if left is _MISSING or right is _MISSING:
        return path
    if type(left) is not type(right):
        return path
    if isinstance(left, dict):
        for key in sorted(set(left) | set(right), key=str):
            if key not in left or key not in right:
                return f"{path}.{key}"
            difference = _first_difference(left[key], right[key], f"{path}.{key}")
            if difference:
                return difference
        return None
    if isinstance(left, list):
        if len(left) != len(right):
            return path
        for index, (left_item, right_item) in enumerate(zip(left, right)):
            difference = _first_difference(left_item, right_item, f"{path}[{index}]")
            if difference:
                return difference
        return None
    return None if left == right else path


def _check_difficulty_snapshot(initial, frame, turn):
    initial_snapshot = initial.get("difficulty_snapshot", _MISSING)
    frame_snapshot = frame.get("difficulty_snapshot", _MISSING)
    if initial_snapshot is _MISSING and frame_snapshot is _MISSING:
        return
    if initial_snapshot is _MISSING or frame_snapshot is _MISSING:
        raise ValueError(
            f"difficulty snapshot mismatch at turn {turn}: difficulty_snapshot missing"
        )
    if not isinstance(initial_snapshot, dict) or not isinstance(frame_snapshot, dict):
        raise ValueError(
            f"difficulty snapshot mismatch at turn {turn}: difficulty_snapshot must be an object"
        )

    difference = _first_difference(initial_snapshot, frame_snapshot, "difficulty_snapshot")
    if difference:
        raise ValueError(f"difficulty snapshot mismatch at turn {turn}: {difference}")

    snapshot_rules = frame_snapshot.get("civ_rules", _MISSING)
    world_rules = frame.get("civ_rules", _MISSING)
    difference = _first_difference(world_rules, snapshot_rules, "civ_rules")
    if difference:
        raise ValueError(f"difficulty snapshot mismatch at turn {turn}: {difference}")


def verify(game):
    head = load(game)[0]
    state = normalize(load(game,0)[2])
    initial = state
    _check_difficulty_snapshot(initial, state, 0)
    for i in range(1,head+1):
        _,_,expected,event = load(game,i)
        actor = event["actor"]
        if "strategy" in event:
            plan = event["strategy"]
            if event.get("source") == "Engine-Routine" and plan != state.get("plans", {}).get(actor):
                raise ValueError(f"Abweichender Routineplan bei Zug {i}")
            state = apply_plan(state, actor, plan, event["actions"])
        elif "diplomacy_direct" in event:
            info = event["diplomacy_direct"]
            state, _ = execute_diplomacy_interaction(
                state, info["player"], info["other"], info["action"]
            )
        elif "diplomacy_chat" in event:
            info = event["diplomacy_chat"]
            state, _ = apply_diplomacy_chat_outcome(
                state, info["player"], info["other"],
                info.get("relation_delta", 0), info.get("triggered_action"),
                summary=info.get("summary"),
            )
        elif "diplomacy_proposal" in event:
            info = event["diplomacy_proposal"]
            state, _, _ = resolve_diplomacy_proposal(
                state, info["player"], info["other"], info["action"], info["accept"]
            )
        else:
            state = ActionValidator.run(state, actor, event["actions"])
        expected = normalize(expected)
        _check_difficulty_snapshot(initial, state, i)
        _check_difficulty_snapshot(initial, expected, i)
        if state!=expected:
            raise ValueError(f"Abweichung bei Zug {i}")
    return head

if __name__=="__main__":
    print(verify(sys.argv[1]),"Züge identisch")
