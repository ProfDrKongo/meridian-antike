"""Land units at war enter enemy territory; blocked moves name the exact reason."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from engine import game
from rules.catalog import END

FRONT = 48  # Hügel in Persiens Hoheitsgebiet, Nachbar der Stadt 31
START = 47  # neutrales Aue-Feld davor


def holkan_world(*, war):
    w = game.new_hex(19, human_player="E", culture=True)
    w.update(active="E", player="E")
    game.spawn(w, "E", START, "Holkan")
    unit = "E" + str(w["civs"]["E"]["serial"])
    if war:
        w["wars"] = [game.pair("B", "E")]
    return w, unit


class WarTerritory(unittest.TestCase):
    def test_holkan_enters_enemy_territory_and_attacks(self):
        w, unit = holkan_world(war=True)
        move = dict(type="MOVE", unit=unit, to=FRONT)
        self.assertIn(move, game.legal(w, "E"))
        moved = game.ActionValidator.run(w, "E", [move], complete=False)
        self.assertEqual(moved["units"][unit]["p"], FRONT)
        self.assertEqual(game.borders(moved)[FRONT], (31, "B"))

        # Frischer Befehl am selben Feld: Angriff auf Persiens Wache in der Stadt.
        moved["units"][unit]["used"] = False
        attack = dict(type="ATTACK", unit=unit, target="units:B1")
        self.assertIn(attack, game.legal(moved, "E"))
        struck = game.ActionValidator.run(moved, "E", [attack, END])
        # Holkan 4 Schaden + 1 aus dem Waldhügel gegen eine frische Wache (8 LP).
        self.assertEqual(struck["units"]["B1"]["hp"], 3)

    def test_peace_blocks_entry_with_exact_reason(self):
        w, unit = holkan_world(war=False)
        move = dict(type="MOVE", unit=unit, to=FRONT)
        self.assertNotIn(move, game.legal(w, "E"))
        with self.assertRaises(ValueError) as caught:
            game.ActionValidator.run(w, "E", [move, END])
        self.assertIn("Fremdes Hoheitsgebiet", str(caught.exception))
        self.assertIn("offene Grenzen", str(caught.exception))

    def test_step_api_surfaces_the_blocking_reason(self):
        w, unit = holkan_world(war=False)
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp)/"saves/game.db"):
            app.save("territory", 0, "human", w, {})
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                response = client.post(
                    "/step?game=territory&n=0",
                    json=[dict(type="MOVE", unit=unit, to=FRONT)],
                )
        self.assertEqual(response.status_code, 422)
        self.assertIn("Fremdes Hoheitsgebiet", response.json()["detail"])


if __name__ == "__main__":
    unittest.main()
