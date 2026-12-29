"""Tests for the deterministic civilizations, buildings, wonders, and asset expansion."""
import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine.game import ActionValidator, city_max_hp, finish, income, legal, new_hex
from rules.antike import (
    BASIC_BUILDINGS, SPECIAL, UNIQUE_BUILDINGS, WONDERS, catalog,
    foreign_unique_units, unique_units_for,
)
from rules.catalog import END, UNITS


class CivContentTests(unittest.TestCase):
    def test_unique_units_and_buildings_are_exclusive_per_civ(self):
        for civ in ("A", "B", "C", "D"):
            own_units = unique_units_for(civ)
            self.assertGreaterEqual(len(own_units), 2)
            own_catalog = catalog(civ)
            for unit in own_units:
                self.assertIn(unit, own_catalog)
            for foreign in foreign_unique_units(civ):
                self.assertNotIn(foreign, own_catalog)

            world = new_hex(19)
            world["active"] = civ
            world["civs"][civ]["gold"] = 50
            world["civs"][civ]["tech"] = [SPECIAL[civ]["tech"], "Bogen", "Maurer", "Optik", "Reiterei"]
            opts = legal(world, civ)
            produce_items = {a["item"] for a in opts if a["type"] == "PRODUCE"}
            own_building = SPECIAL[civ]["building"]
            self.assertIn(own_building, produce_items)
            for other_civ, other_special in SPECIAL.items():
                if other_civ != civ:
                    self.assertNotIn(other_special["building"], produce_items)
                    for other_unit in unique_units_for(other_civ):
                        self.assertNotIn(other_unit, produce_items)

    def test_basic_buildings_affect_income_hp_defense_and_recruits(self):
        world = new_hex(19)
        city_id, city = next((cid, c) for cid, c in world["cities"].items() if c["c"] == "A")
        base_income = income(world, city)
        base_max_hp = city_max_hp(world, city)

        city["buildings"] = ["Kornspeicher", "Bibliothek", "Markt", "Aquädukt", "Stadtmauer"]
        boosted = income(world, city)
        self.assertEqual(boosted[0], base_income[0] + 5)  # Kornspeicher +2, Aquädukt +3
        self.assertEqual(boosted[2], base_income[2] + 2)  # Markt +2
        self.assertEqual(boosted[3], base_income[3] + 2)  # Bibliothek +2
        self.assertEqual(city_max_hp(world, city), base_max_hp + 6)  # Stadtmauer +6

        # Kaserne grants +2 bonus HP to newly recruited units
        city["buildings"].append("Kaserne")
        city["build"] = "Wache"
        city["work"] = 20
        finish(world, "A")
        recruited = max(
            (uid for uid, u in world["units"].items() if u["c"] == "A"),
            key=lambda uid: int(uid[1:]),
        )
        self.assertEqual(world["units"][recruited]["bonus_hp"], 2)
        self.assertEqual(world["units"][recruited]["hp"], 10)

    def test_world_wonders_are_globally_unique_and_cancel_rivals(self):
        world = new_hex(19)
        self.assertGreaterEqual(len(WONDERS), 8)
        city_a_id = next(cid for cid, c in world["cities"].items() if c["c"] == "A")
        city_b_id = next(cid for cid, c in world["cities"].items() if c["c"] == "B")
        wonder = "Große Pyramiden"
        world["civs"]["A"]["tech"].append("Maurer")
        world["civs"]["B"]["tech"].append("Maurer")
        world["civs"]["A"]["gold"] = 30
        world["civs"]["B"]["gold"] = 30
        world["cities"][city_a_id].update(build=wonder, work=WONDERS[wonder][0] - 1)
        world["cities"][city_b_id].update(build=wonder, work=15)

        gold_b_before = world["civs"]["B"]["gold"]
        finish(world, "A")

        self.assertIn(wonder, world["wonders_built"])
        self.assertEqual(world["wonders_built"][wonder]["civ"], "A")
        self.assertIn(wonder, world["cities"][city_a_id]["wonders"])
        # Rival city build was canceled without gold refund (build orders cost work only)
        self.assertIsNone(world["cities"][city_b_id]["build"])
        self.assertEqual(world["cities"][city_b_id]["work"], 0)
        self.assertEqual(world["civs"]["B"]["gold"], gold_b_before)
        # Second completion is no longer legal for B
        b_opts = legal(world, "B")
        self.assertFalse(any(a.get("item") == wonder for a in b_opts if a["type"] == "PRODUCE"))

    def test_asset_resolver_has_no_dead_image_paths(self):
        root = Path(__file__).resolve().parents[1]
        js = (root / "ui" / "meridian_screens.js").read_text(encoding="utf-8")
        paths = re.findall(r"/assets/images/[^'\"]+", js)
        self.assertTrue(paths)
        for rel in paths:
            disk_path = root / rel.lstrip("/")
            self.assertTrue(disk_path.exists(), f"Missing image asset: {rel}")
        # Every unit in rules/catalog.py has an icon fallback in UNIT_ICONS
        for unit_name in UNITS:
            self.assertIn(unit_name, js)

    def test_json_roundtrip_and_audit_verify_stay_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/civ-content.db"
        ):
            world = new_hex(19)
            app.save("civ-content", 0, "arena", world, {})
            produce_granary = next(
                a for a in legal(world, "A")
                if a["type"] == "PRODUCE" and a["item"] == "Kornspeicher"
            )
            stepped = ActionValidator.run(world, "A", [produce_granary, END])
            self.assertEqual(json.loads(json.dumps(stepped)), stepped)
            app.save(
                "civ-content", 1, "arena", stepped,
                dict(actor="A", actions=[produce_granary, END]),
            )
            self.assertEqual(verify("civ-content"), 1)

    def test_balance_adjustments_nilometer_lighthouse_and_pioneer(self):
        world = new_hex(19)
        city_id, city = next((cid, c) for cid, c in world["cities"].items() if c["c"] == "A")
        base = income(world, city)
        city["buildings"].append("Nilometer")
        boosted = income(world, city)
        self.assertEqual(boosted[1], base[1] + 2)
        self.assertEqual(boosted[3], base[3] + 1)

        # Großer Leuchtturm gives +1 global gold per turn
        world["wonders_built"]["Großer Leuchtturm"] = dict(civ="A", city=city_id, round=1)
        world["civs"]["A"]["gold"] = 10
        city_gold = sum(income(world, c)[2] for c in world["cities"].values() if c["c"] == "A")
        from engine.game import economy_summary
        upkeep = economy_summary(world, "A")["upkeep"]["total"]
        finish(world, "A")
        self.assertEqual(world["civs"]["A"]["gold"], 10 + city_gold + 1 - upkeep)


if __name__ == "__main__":
    unittest.main()
