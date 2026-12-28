import copy
import hashlib
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from difficulty import (
    CONFIG,
    CONFIG_PATH,
    CONFIG_SHA256,
    DEFAULT_LEVEL,
    DEFAULT_RULES,
    HARDEST_LEVEL,
    LEVEL_NAMES,
    LEVELS,
)
from engine.game import ActionValidator, END, income, new, new_hex


class DifficultyTests(unittest.TestCase):
    def test_knight_defaults_are_neutral_and_derived_from_config(self):
        self.assertEqual(DEFAULT_LEVEL, "knight")
        self.assertEqual(DEFAULT_RULES, LEVELS["knight"]["rules"])
        self.assertEqual(
            CONFIG_SHA256,
            hashlib.sha256(CONFIG_PATH.read_bytes()).hexdigest(),
        )
        for name, value in DEFAULT_RULES.items():
            if name.endswith("_mult"):
                self.assertEqual(value, 1.0)
            elif name.endswith("_offset"):
                self.assertEqual(value, 0)

    def test_ai_scope_fields_are_present_and_valid_for_every_level(self):
        ai_fields = ("aggression_weight", "diplomacy_strictness", "trade_leniency")
        for field in ai_fields:
            self.assertEqual(CONFIG["field_scopes"][field]["applies_to"], ["ai"])
            self.assertEqual(CONFIG["field_scopes"][field]["status"], "reserved")
        self.assertEqual(CONFIG["field_scopes"]["happiness_offset"]["applies_to"], ["player"])
        self.assertEqual(CONFIG["field_scopes"]["happiness_offset"]["status"], "reserved")
        for level in LEVEL_NAMES:
            with self.subTest(level=level):
                ai_rules = LEVELS[level]["ai"]
                for field in ai_fields:
                    value = ai_rules[field]
                    self.assertIsInstance(value, (int, float))
                    self.assertGreaterEqual(value, 0.0)
                    self.assertLessEqual(value, 1.0)

    def test_difficulty_snapshot_is_a_deep_copy(self):
        world = new_hex(7, difficulty="serf", human_player="B")
        snapshot_rules = copy.deepcopy(world["difficulty_snapshot"]["civ_rules"])
        self.assertEqual(world["difficulty_snapshot"]["level"], "serf")
        self.assertEqual(world["difficulty_snapshot"]["config_sha256"], CONFIG_SHA256)
        self.assertEqual(world["difficulty_snapshot"]["civ_rules"], world["civ_rules"])
        self.assertEqual(world["difficulty_snapshot"]["pacing"], LEVELS["serf"]["pacing"])
        self.assertEqual(world["civ_rules"]["B"]["scope"], "player")
        self.assertEqual(world["civ_rules"]["A"]["scope"], "ai")

        world["civ_rules"]["A"]["ai"]["aggression_weight"] += 0.1

        self.assertEqual(world["difficulty_snapshot"]["civ_rules"], snapshot_rules)

    def test_legacy_world_generator_stores_difficulty_snapshot(self):
        world = new(9, difficulty="duke", human_player="C")

        self.assertEqual(world["difficulty_snapshot"]["level"], "duke")
        self.assertEqual(world["civ_rules"]["C"]["scope"], "player")
        self.assertEqual(world["civ_rules"]["A"]["scope"], "ai")
        self.assertEqual(world["difficulty_snapshot"]["civ_rules"], world["civ_rules"])

    def test_audit_rejects_tampered_difficulty_state_with_path(self):
        initial = new_hex(11)
        tampered = ActionValidator.run(initial, "A", [END])
        tampered["civ_rules"]["B"]["ai"]["aggression_weight"] += 0.1

        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/difficulty-audit.db"
        ):
            app.save("difficulty-audit", 0, "arena", initial, {})
            app.save(
                "difficulty-audit",
                1,
                "arena",
                tampered,
                dict(actor="A", actions=[END]),
            )
            with self.assertRaisesRegex(
                ValueError,
                r"difficulty snapshot mismatch at turn 1: civ_rules\.B\.ai\.aggression_weight",
            ):
                verify("difficulty-audit")

    def test_invalid_difficulty_config_fails_during_module_import(self):
        source_module = Path(__file__).resolve().parents[1] / "difficulty.py"
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copyfile(source_module, root / "difficulty.py")
            rules_dir = root / "rules"
            rules_dir.mkdir()
            config_path = rules_dir / "difficulty.json"
            config_path.write_text('{"schema_version": 1}', encoding="utf-8")

            result = subprocess.run(
                [sys.executable, "-c", "import difficulty"],
                cwd=root,
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertNotEqual(result.returncode, 0)
            self.assertIn("ValueError", result.stderr)
            self.assertIn(str(config_path.resolve()), result.stderr)
            self.assertIn("$.default_level", result.stderr)

    def test_start_screen_defaults_to_lowest_difficulty_named_knecht(self):
        lowest = LEVEL_NAMES[0]
        ui = Path(__file__).resolve().parents[1] / "ui"
        index_html = (ui / "index.html").read_text(encoding="utf-8")
        screens = (ui / "meridian_screens.js").read_text(encoding="utf-8")
        game = (ui / "game.js").read_text(encoding="utf-8")

        self.assertEqual(lowest, "serf")
        self.assertIn(f'<option value="{lowest}" selected>Knecht (Leicht)</option>', index_html)
        self.assertIn(f'<option value="{lowest}" selected>Knecht</option>', index_html)
        self.assertNotIn(f'value="{HARDEST_LEVEL}" selected', index_html)
        self.assertNotIn("Leibeigener", index_html)
        self.assertNotIn("Leibeigener", screens)

        self.assertIn(f"const LOWEST_DIFFICULTY = '{lowest}'", screens)
        self.assertIn("difficulty.value = LOWEST_DIFFICULTY", screens)
        self.assertIn(": LOWEST_DIFFICULTY", screens)
        self.assertIn("'Knecht · Leicht:", screens)
        self.assertIn(f"const difficulty = $('difficulty')?.value || '{lowest}'", game)
        self.assertIn(f"selection.difficulty || '{lowest}'", game)
        self.assertIn(f"difficulty: $('difficulty')?.value || '{lowest}'", game)

    def test_start_screen_and_api_default_to_hardest_difficulty(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/difficulty-api.db"
        ):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                html = client.get("/")
                self.assertEqual(html.status_code, 200)
                self.assertIn('id="start-difficulty"', html.text)
                self.assertIn('id="start-difficulty-hint"', html.text)
                self.assertIn(f'value="{LEVEL_NAMES[0]}" selected>Knecht (Leicht)', html.text)

                default_frame = client.post("/new?mode=human&player=A&seed=19").json()
                self.assertEqual(default_frame["difficulty"], HARDEST_LEVEL)
                _, _, default_world, _ = app.load(default_frame["game"])
                self.assertEqual(default_world["difficulty"], HARDEST_LEVEL)
                self.assertEqual(default_world["difficulty_snapshot"]["level"], HARDEST_LEVEL)
                self.assertEqual(verify(default_frame["game"]), 0)

                serf_frame = client.post("/new?mode=human&player=A&seed=19&difficulty=serf").json()
                self.assertEqual(serf_frame["difficulty"], "serf")
                _, _, serf_world, _ = app.load(serf_frame["game"])
                self.assertEqual(serf_world["difficulty"], "serf")
                self.assertEqual(verify(serf_frame["game"]), 0)

                player_city_default = next(c for c in default_world["cities"].values() if c["c"] == "A")
                player_city_serf = next(c for c in serf_world["cities"].values() if c["c"] == "A")
                self.assertGreaterEqual(
                    sum(income(serf_world, player_city_serf)[1:]),
                    sum(income(default_world, player_city_default)[1:]),
                )


if __name__ == "__main__":
    unittest.main()
