from pathlib import Path
from copy import deepcopy
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from engine.game import (
    ActionValidator,
    city,
    city_has_water_access,
    finish,
    legal,
    legal_admin,
    neighbors,
    new,
    new_hex,
    normalize_naval_units,
    spawn,
    stack_move_destinations,
    water_tile,
)
from rules.catalog import is_water_unit


class NavalUnitsTests(unittest.TestCase):
    def test_imported_trireme_and_mixed_stack_respect_both_domains(self):
        w, pos = self._water_world()
        with self.assertRaises(ValueError):
            spawn(w, "A", pos["hill"], "Trireme")
        city(w, "A", pos["hill"])
        spawn(w, "A", pos["river1"], "Trireme")
        spawn(w, "A", pos["river1"], "Wache")
        ship, guard = list(w["units"])
        destinations = {a["to"] for a in legal(w, "A") if a["type"] == "MOVE" and a["unit"] == ship}
        self.assertIn(pos["hill"], destinations)
        self.assertIn(pos["sea"], destinations)
        mixed = stack_move_destinations(w, "A", [ship, guard])
        self.assertIn(pos["river2"], mixed)
        self.assertNotIn(pos["sea"], mixed)
        self.assertNotIn(pos["desert"], mixed)
        w["tiles"][pos["river2"]] = "Wüste"
        self.assertNotIn(pos["sea"], stack_move_destinations(w, "A", [ship]))

    def test_foreign_river_city_cannot_be_a_launch_site(self):
        w, pos = self._water_world()
        w["tiles"] = ["Aue"] * len(w["tiles"])
        w["tiles"][pos["river1"]] = "Fluss"
        city(w, "A", pos["hill"])
        city(w, "B", pos["river1"])
        town = w["cities"][str(pos["hill"])]
        town.update(build="Nil-Bote", work=20)
        finish(w, "A")
        self.assertEqual(next(iter(w["units"].values()))["p"], pos["hill"])
        self.assertNotIn(pos["river1"], stack_move_destinations(w, "A", list(w["units"])))

    def test_legacy_inland_order_and_fleet_migration_preserves_progress(self):
        w = new(19)
        town = w["cities"]["10"]
        town.update(build="Nil-Bote", work=4, queue=["Wache", "Nil-Bote"], queueWork=[0, 3])
        w["units"]["A2"]["k"] = "Nil-Bote"
        normalize_naval_units(w)
        self.assertEqual(w["units"]["A2"]["k"], "Bote")
        self.assertEqual((town["build"], town["work"]), ("Bote", 4))
        self.assertEqual(town["queue"], ["Wache", "Bote"])
        self.assertEqual(town["queueWork"], [0, 3])
        w, pos = self._water_world()
        w["tiles"] = ["Aue"] * len(w["tiles"])
        w["tiles"][pos["river1"]] = "Fluss"
        city(w, "A", pos["hill"])
        spawn(w, "A", pos["river1"], "Nil-Bote", bonus_hp=2)
        ship = next(iter(w["units"].values()))
        ship["p"] = pos["desert"]
        normalize_naval_units(w)
        self.assertEqual((ship["p"], ship["hp"]), (pos["hill"], 10))
        saved = deepcopy(w)
        normalize_naval_units(w)
        self.assertEqual(saved, w)

    def _water_world(self):
        w = new_hex(19, culture=True, disease=True)
        w["player"] = "A"
        w["active"] = "A"
        w["civs"]["A"]["tech"] = ["Archiv", "Bogen", "Optik"]
        # Create a deterministic river + sea channel bordered by land tiles (Hügel, Wüste, Forst).
        width = int(w["grid"]["width"])
        # Pick row 4 cols 2..5:
        p_river1 = 4 * width + 2
        p_river2 = 4 * width + 3
        p_sea = 4 * width + 4
        p_hill = 3 * width + 2
        p_desert = 5 * width + 2
        p_forest = 4 * width + 1
        w["tiles"][p_river1] = "Fluss"
        w["tiles"][p_river2] = "Fluss"
        w["tiles"][p_sea] = "Meer"
        w["tiles"][p_hill] = "Hügel"
        w["tiles"][p_desert] = "Wüste"
        w["tiles"][p_forest] = "Forst"
        w["units"] = {}
        return w, dict(
            river1=p_river1, river2=p_river2, sea=p_sea,
            hill=p_hill, desert=p_desert, forest=p_forest,
        )

    def test_nil_bote_movement_restricted_to_water_and_port_cities(self):
        self.assertTrue(is_water_unit("Nil-Bote"))
        self.assertTrue(is_water_unit("Trireme"))
        self.assertFalse(is_water_unit("Bote"))

        w, pos = self._water_world()
        spawn(w, "A", pos["river1"], "Nil-Bote")
        uid = next(iter(w["units"]))
        moves = [a["to"] for a in legal(w, "A") if a["type"] == "MOVE" and a["unit"] == uid]

        # (a) No pure land tiles may be offered as MOVE destinations.
        for land_key in ("hill", "desert", "forest"):
            self.assertNotIn(pos[land_key], moves, f"Nil-Bote must not move onto {land_key}")
        for dest in moves:
            town = w["cities"].get(str(dest))
            self.assertTrue(
                water_tile(w, dest) or (town and town["c"] == "A" and city_has_water_access(w, town)),
                f"Illegal Nil-Bote destination {dest} ({w['tiles'][dest]})",
            )

        # (c) Water movement works across river and sea tiles (2-step fast water move).
        self.assertIn(pos["river2"], moves)
        self.assertIn(pos["sea"], moves)
        after = ActionValidator.run(w, "A", [{"type": "MOVE", "unit": uid, "to": pos["sea"]}, {"type": "END_TURN"}])
        self.assertEqual(after["units"][uid]["p"], pos["sea"])

        # (b) Moving onto a land tile (Hügel / Wüste) is rejected server-side.
        for land_key in ("hill", "desert"):
            with self.assertRaises(ValueError):
                ActionValidator.run(w, "A", [{"type": "MOVE", "unit": uid, "to": pos[land_key]}, {"type": "END_TURN"}])

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                app.save("naval_api", 0, "human", w, {})
                resp = client.post(
                    "/step?game=naval_api&n=0",
                    json=[{"type": "MOVE", "unit": uid, "to": pos["hill"]}, {"type": "END_TURN"}],
                )
                self.assertEqual(resp.status_code, 422)

    def test_nil_bote_build_requires_water_and_spawns_on_water_tile(self):
        w, pos = self._water_world()
        inland_id = next(k for k, v in w["cities"].items() if v["c"] == "A")
        inland = w["cities"][inland_id]
        # Ensure inland city Memphis has no water neighbors for this test.
        for q in [inland["p"], *neighbors(w, inland["p"])]:
            if water_tile(w, q):
                w["tiles"][q] = "Aue"
        inland["build"] = None
        self.assertFalse(city_has_water_access(w, inland))
        self.assertFalse(
            any(a.get("city") == inland_id and a.get("item") == "Nil-Bote" for a in legal(w, "A"))
        )
        self.assertFalse(
            any(a.get("city") == inland_id and a.get("item") == "Nil-Bote" for a in legal_admin(w, "A"))
        )

        # Place an Egyptian port city adjacent to river/sea tiles.
        port_pos = pos["hill"]
        port_id = str(port_pos)
        w["cities"][port_id] = dict(
            c="A", p=port_pos, name="Alexandria", hp=14, pop=2,
            food=0, work=0, build=None, buildings=[], wonders=[], culture=5,
        )
        self.assertTrue(city_has_water_access(w, w["cities"][port_id]))

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "saves/game.db"):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                app.save("naval_build", 0, "human", w, {})
                # Inland city rejects Nil-Bote via /api/manage (HTTP 422).
                bad = client.post(
                    "/api/manage",
                    json={"game": "naval_build", "actions": [{"type": "PRODUCE", "city": inland_id, "item": "Nil-Bote"}]},
                )
                self.assertEqual(bad.status_code, 422)

                # Port city accepts Nil-Bote (HTTP 200).
                ok = client.post(
                    "/api/manage",
                    json={"game": "naval_build", "actions": [{"type": "PRODUCE", "city": port_id, "item": "Nil-Bote"}]},
                )
                self.assertEqual(ok.status_code, 200)

                # Complete production and verify spawn lands strictly on a water tile (never land).
                cur_world = app.load("naval_build")[2]
                cur_world["cities"][port_id]["work"] = 20
                app.save("naval_spawn", 0, "human", cur_world, {})
                done = client.post("/step?game=naval_spawn&n=0", json=[])
                self.assertEqual(done.status_code, 200, done.text)
                data = done.json()
                nile_units = [u for u in data["v"]["units"].values() if u["c"] == "A" and u["k"] == "Nil-Bote"]
                self.assertEqual(len(nile_units), 1)
                spawn_pos = nile_units[0]["p"]
                self.assertTrue(
                    water_tile(cur_world, spawn_pos),
                    f"Nil-Bote spawned on non-water tile {spawn_pos} ({cur_world['tiles'][spawn_pos]})",
                )
                self.assertEqual(verify("naval_spawn"), data["n"])


if __name__ == "__main__":
    unittest.main()
