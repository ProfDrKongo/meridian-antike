"""Tests for the 4th civilization: Israel (Altertum, ID 'D')."""
import json
import tempfile
import unittest
from pathlib import Path
from urllib.parse import quote
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from ai.ollama.client import PROFILES, check
from audit import verify
from balance import expansion_benchmark
from engine.game import (
    ActionValidator, borders, city, city_max_hp, economy_summary,
    income, legal, neighbors, new_hex,
)
from rules.antike import CITY_NAMES, SPECIAL, catalog, costs, unique_units_for
from rules.catalog import END


class IsraelCivilizationTests(unittest.TestCase):
    def test_israel_is_placed_as_fourth_civ_on_hex_map_with_jerusalem(self):
        world = new_hex(19)
        self.assertEqual(set(world["civs"]), {"A", "B", "C", "D"})
        d_cities = [t for t in world["cities"].values() if t["c"] == "D"]
        self.assertEqual(len(d_cities), 1)
        jerusalem = d_cities[0]
        self.assertEqual(jerusalem["name"], "Jerusalem")
        self.assertEqual(jerusalem["hp"], 13)
        self.assertEqual(city_max_hp(world, jerusalem), 13)

        # Sequential historical city names
        used = {"Jerusalem"}
        for expected in ("Samaria", "Hebron", "Sichem", "Beerscheba", "Jericho"):
            self.assertIn(expected, CITY_NAMES["D"])

    def test_israel_strengths_weaknesses_and_unique_content(self):
        # Strengths: cheaper Wache (-1 work)
        self.assertEqual(costs("D", "Wache")[0], 8)
        # Weaknesses: costlier Siedler (+2 work, +1 gold) & Reiter (+1 gold)
        self.assertEqual(costs("D", "Siedler")[:2], [16, 6])
        self.assertEqual(costs("D", "Reiter")[1], 6)

        # Exclusive UUs & UB
        self.assertEqual(unique_units_for("D"), ["Schleuderer", "Makkabäer"])
        d_cat = catalog("D")
        self.assertIn("Schleuderer", d_cat)
        self.assertIn("Makkabäer", d_cat)
        for other in ("A", "B", "C"):
            other_cat = catalog(other)
            self.assertNotIn("Schleuderer", other_cat)
            self.assertNotIn("Makkabäer", other_cat)
        self.assertEqual(SPECIAL["D"]["building"], "Lehrhaus")
        self.assertEqual(PROFILES["D"]["name"], "Israel")
        self.assertEqual(PROFILES["D"]["capital"], "Jerusalem")

    def test_highland_trait_and_lehrhaus_synergy_and_economy_reconcile(self):
        world = new_hex(19)
        city_id, jerusalem = next((cid, c) for cid, c in world["cities"].items() if c["c"] == "D")
        ring = [q for q in neighbors(world, jerusalem["p"])]
        # Remove any existing hill/mountain first for clean baseline
        for q in [jerusalem["p"], *ring]:
            if world["tiles"][q] in ("Hügel", "Gebirge"):
                world["tiles"][q] = "Aue"
        base = income(world, jerusalem)

        # Place a hill on an Aue tile in Jerusalem's border: +1 Gold & +1 Science from highland trait
        aue_tile = next(q for q in ring if world["tiles"][q] == "Aue" and q not in world["ruins"])
        world["tiles"][aue_tile] = "Hügel"
        with_hill = income(world, jerusalem)
        self.assertEqual(with_hill[3], base[3] + 1)

        # Add Lehrhaus: +1 Gold, +1 Science, and +1 Work (with hill in border!)
        jerusalem["buildings"].append("Lehrhaus")
        with_lehrhaus = income(world, jerusalem)
        self.assertEqual(with_lehrhaus[1], with_hill[1] + 1)
        self.assertEqual(with_lehrhaus[2], with_hill[2] + 1)
        self.assertEqual(with_lehrhaus[3], with_hill[3] + 1)

        summary = economy_summary(world, "D")
        self.assertEqual(
            sum(summary["income"][k] for k in ("tiles", "buildings", "trade", "wonders", "loot")),
            summary["income"]["total"],
        )

    def test_schleuderer_and_makkabaeer_combat_and_mobility(self):
        world = new_hex(19)
        world["active"] = "D"
        jerusalem = next(c for c in world["cities"].values() if c["c"] == "D")
        p = jerusalem["p"]
        adj = neighbors(world, p)[0]
        world["tiles"][p] = "Hügel"
        world["units"]["D10"] = dict(c="D", p=p, k="Schleuderer", hp=8, used=False, fortified=False)
        world["units"]["D11"] = dict(c="D", p=adj, k="Makkabäer", hp=9, used=False, fortified=False)

        # Schleuderer on hill gets fast 2-tile movement & +1 damage (4 + 1 = 5)
        moves = [a["to"] for a in legal(world, "D") if a["type"] == "MOVE" and a["unit"] == "D10"]
        self.assertGreater(len(moves), len(neighbors(world, p)) - 1)

        enemy_pos = next(q for q in neighbors(world, adj) if q != p and q not in {u["p"] for u in world["units"].values()})
        world["units"]["B99"] = dict(c="B", p=enemy_pos, k="Wache", hp=8, used=False, fortified=False)
        world["tiles"][enemy_pos] = "Aue"
        world["wars"] = ["BD"]

        after_sling = ActionValidator.run(
            world, "D", [dict(type="ATTACK", unit="D10", target="units:B99")], complete=False
        )
        self.assertEqual(after_sling["units"]["B99"]["hp"], 3)  # 8 - (4 + 1 hill bonus) = 3

        # Makkabäer inside own territory deals 5 + 1 = 6 damage
        after_macc = ActionValidator.run(
            world, "D", [dict(type="ATTACK", unit="D11", target="units:B99")], complete=False
        )
        self.assertEqual(after_macc["units"]["B99"]["hp"], 2)  # 8 - (5 + 1 homeland bonus) = 2

    def test_api_ui_assets_diplomacy_schema_and_balance_benchmark(self):
        # Schema accepts D and Israel's units/buildings/tech
        check({"reason": "Test", "actions": [{"type": "RESEARCH", "tech": "Schriftrollen"}, END]})
        check({"reason": "Test", "actions": [{"type": "PRODUCE", "city": "200", "item": "Lehrhaus"}, END]})
        check({"reason": "Test", "actions": [{"type": "PRODUCE", "city": "200", "item": "Schleuderer"}, END]})
        check({"reason": "Test", "actions": [{"type": "PRODUCE", "city": "200", "item": "Makkabäer"}, END]})
        check({"reason": "Test", "actions": [{"type": "FLATTER", "other": "D"}, END]})

        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/israel.db"
        ):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                html = client.get("/")
                self.assertEqual(html.status_code, 200)
                self.assertIn('value="D">Salomon · Israel (Jerusalem)</option>', html.text)

                for asset in (
                    "König Salomo (Jerusalem).jpeg",
                    "Israel-Siedler.jpeg",
                    "Israel-Bauarbeiter.jpeg",
                    "Israel-Wache.jpeg",
                    "Israel-Bote.jpeg",
                    "Israel-Schleuderer.jpeg",
                ):
                    res = client.get("/assets/images/" + quote(asset, safe=""))
                    self.assertEqual(res.status_code, 200, asset)
                    self.assertTrue(res.content)

                frame = client.post("/new?mode=human&player=D&seed=19").json()
                self.assertEqual(frame["player"], "D")
                self.assertEqual(verify(frame["game"]), 0)

        # Balance benchmark: Israel finishes Signal in a competitive round window (30..42)
        bench = expansion_benchmark("D")
        self.assertEqual(bench["winner"], "D")
        self.assertGreaterEqual(bench["round"], 30)
        self.assertLessEqual(bench["round"], 42)

    def test_start_endpoint_accepts_israel_with_start_menu_query(self):
        """Das Startmenü sendet /new?mode=human&player=D&seed=19&difficulty=emperor."""
        with tempfile.TemporaryDirectory() as tmp, patch.object(
            app, "DB", Path(tmp) / "saves/israel-start.db"
        ):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                for civ in ("A", "B", "C", "D"):
                    res = client.post(
                        f"/new?mode=human&player={civ}&seed=19&difficulty=emperor"
                    )
                    self.assertEqual(res.status_code, 200, f"{civ}: {res.text}")

                res = client.post("/new?mode=human&player=D&seed=19&difficulty=emperor")
                self.assertEqual(res.status_code, 200, res.text)
                frame = res.json()
                self.assertEqual(frame["player"], "D")
                self.assertEqual(frame["mode"], "human")
                self.assertEqual(frame["difficulty"], "emperor")
                self.assertEqual(frame["active"], "A")
                self.assertEqual(verify(frame["game"]), 0)

                _, mode, world, _ = app.load(frame["game"])
                self.assertEqual(mode, "human")
                self.assertEqual(world["player"], "D")
                self.assertEqual(set(world["civs"]), {"A", "B", "C", "D"})
                self.assertEqual(world["civ_rules"]["D"]["scope"], "player")
                self.assertEqual(
                    {c: rule["scope"] for c, rule in world["civ_rules"].items() if c != "D"},
                    {"A": "ai", "B": "ai", "C": "ai"},
                )

                for bad in ("E", "israel", ""):
                    rejected = client.post(
                        f"/new?mode=human&player={bad}&seed=19&difficulty=emperor"
                    )
                    self.assertEqual(rejected.status_code, 400, bad)
                    self.assertIn("Unbekanntes Reich", rejected.json()["detail"])


if __name__ == "__main__":
    unittest.main()
