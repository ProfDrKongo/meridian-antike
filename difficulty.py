import hashlib
import json
import math
from copy import deepcopy
from pathlib import Path


CONFIG_PATH = Path(__file__).resolve().parent / "rules" / "difficulty.json"
LEVEL_NAMES = ("serf", "knight", "duke", "king", "emperor")
RULE_FIELDS = (
    "upkeep_mult",
    "upkeep_enabled",
    "happiness_offset",
    "heal_mult",
    "bonus_heal_enabled",
    "barb_rate",
    "war_cooldown",
)
AI_FIELDS = ("aggression_weight", "diplomacy_strictness", "trade_leniency")


def _fail(source, path, message):
    raise ValueError(f"{source}: {path}: {message}")


def _mapping(value, source, path):
    if not isinstance(value, dict):
        _fail(source, path, "expected an object")
    return value


def _number(value, source, path, minimum=None, maximum=None):
    if (isinstance(value, bool) or not isinstance(value, (int, float))
            or (isinstance(value, float) and not math.isfinite(value))):
        _fail(source, path, "expected a finite number")
    if minimum is not None and value < minimum:
        _fail(source, path, f"must be at least {minimum}")
    if maximum is not None and value > maximum:
        _fail(source, path, f"must be at most {maximum}")


def _integer(value, source, path, minimum=None, maximum=None):
    if isinstance(value, bool) or not isinstance(value, int):
        _fail(source, path, "expected an integer")
    if minimum is not None and value < minimum:
        _fail(source, path, f"must be at least {minimum}")
    if maximum is not None and value > maximum:
        _fail(source, path, f"must be at most {maximum}")


def _required(mapping, fields, source, path):
    for field in fields:
        if field not in mapping:
            _fail(source, f"{path}.{field}", "required field is missing")


def _validate(config, source):
    root = _mapping(config, source, "$")
    _required(root, ("schema_version", "default_level", "field_scopes", "levels"), source, "$")
    _integer(root["schema_version"], source, "$.schema_version", minimum=1, maximum=1)
    if not isinstance(root["default_level"], str):
        _fail(source, "$.default_level", "expected a level name")

    levels = _mapping(root["levels"], source, "$.levels")
    for level in LEVEL_NAMES:
        if level not in levels:
            _fail(source, f"$.levels.{level}", "required difficulty level is missing")
    for level in levels:
        if level not in LEVEL_NAMES:
            _fail(source, f"$.levels.{level}", "unknown difficulty level")
    if root["default_level"] not in levels:
        _fail(source, "$.default_level", "must name a level in $.levels")

    scopes = _mapping(root["field_scopes"], source, "$.field_scopes")
    expected_scopes = {
        "happiness_offset": (["player"], "reserved"),
        "aggression_weight": (["ai"], "reserved"),
        "diplomacy_strictness": (["ai"], "reserved"),
        "trade_leniency": (["ai"], "reserved"),
    }
    _required(scopes, expected_scopes, source, "$.field_scopes")
    for field, (applies_to, status) in expected_scopes.items():
        entry = _mapping(scopes[field], source, f"$.field_scopes.{field}")
        _required(entry, ("applies_to", "status"), source, f"$.field_scopes.{field}")
        if entry["applies_to"] != applies_to:
            _fail(source, f"$.field_scopes.{field}.applies_to", f"must be {applies_to!r}")
        if entry["status"] != status:
            _fail(source, f"$.field_scopes.{field}.status", f"must be {status!r}")

    for level in LEVEL_NAMES:
        path = f"$.levels.{level}"
        level_config = _mapping(levels[level], source, path)
        _required(level_config, ("rules", "player", "ai", "pacing"), source, path)

        rules_path = f"{path}.rules"
        rules = _mapping(level_config["rules"], source, rules_path)
        _required(rules, RULE_FIELDS, source, rules_path)
        _number(rules["upkeep_mult"], source, f"{rules_path}.upkeep_mult", minimum=0.000001)
        _number(rules["heal_mult"], source, f"{rules_path}.heal_mult", minimum=0.000001)
        for flag in ("upkeep_enabled", "bonus_heal_enabled"):
            if not isinstance(rules[flag], bool):
                _fail(source, f"{rules_path}.{flag}", "expected a boolean")
        _integer(rules["happiness_offset"], source, f"{rules_path}.happiness_offset", -10, 10)
        _number(rules["barb_rate"], source, f"{rules_path}.barb_rate", 0, 1)
        _integer(rules["war_cooldown"], source, f"{rules_path}.war_cooldown", minimum=0)

        player_path = f"{path}.player"
        player = _mapping(level_config["player"], source, player_path)
        _required(player, ("happiness_offset",), source, player_path)
        _integer(player["happiness_offset"], source, f"{player_path}.happiness_offset", -10, 10)

        ai_path = f"{path}.ai"
        ai = _mapping(level_config["ai"], source, ai_path)
        _required(ai, AI_FIELDS, source, ai_path)
        for field in AI_FIELDS:
            _number(ai[field], source, f"{ai_path}.{field}", 0, 1)

        pacing_path = f"{path}.pacing"
        pacing = _mapping(level_config["pacing"], source, pacing_path)
        _required(pacing, ("turn_limit",), source, pacing_path)
        _integer(pacing["turn_limit"], source, f"{pacing_path}.turn_limit", minimum=1)


def load_difficulty_config(path=CONFIG_PATH):
    source = Path(path).resolve()
    try:
        raw = source.read_bytes()
    except OSError as exc:
        raise ValueError(f"{source}: could not read difficulty configuration: {exc}") from exc
    try:
        config = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ValueError(f"{source}: invalid JSON: {exc}") from exc
    _validate(config, source)
    return config, hashlib.sha256(raw).hexdigest()


CONFIG, CONFIG_SHA256 = load_difficulty_config()
DEFAULT_LEVEL = CONFIG["default_level"]
HARDEST_LEVEL = LEVEL_NAMES[-1]
LEVELS = CONFIG["levels"]
DEFAULT_RULES = deepcopy(LEVELS["knight"]["rules"])


def get_level_config(level):
    if not isinstance(level, str) or level not in LEVELS:
        raise ValueError(f"{CONFIG_PATH}: $.levels.{level}: unknown difficulty level")
    return deepcopy(LEVELS[level])


def make_civ_rules(level, civs, human_player):
    level_config = get_level_config(level)
    if human_player is not None and human_player not in civs:
        raise ValueError(f"unknown human player: {human_player}")

    result = {}
    for civ in civs:
        scope = "player" if civ == human_player else "ai"
        result[civ] = {
            "scope": scope,
            "rules": deepcopy(level_config["rules"]),
            "player": deepcopy(level_config["player"]) if scope == "player" else {},
            "ai": deepcopy(level_config["ai"]) if scope == "ai" else {},
        }
    return result
