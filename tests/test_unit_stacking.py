import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from audit import verify
from engine.game import (
    ActionValidator,
    MAX_STACK_MOVE,
    legal,
    neighbors,
    new_hex,
    passable,
    stack_move_destinations,
)
from rules.catalog import END


class UnitStackingFortifyDisbandTests(unittest.TestCase):
    def test_unlimited_own_units_on_tile_and_city_and_stack_move_max_5(self):
        w = new_hex(19)
        city_cell = w["cities"]["37"]["p"]
        # 7 eigene Einheiten auf demselben Stadtfeld erlaubt (> 5)
        for idx in range(1, 8):
            w["units"][f"A9{idx}"] = dict(
                c="A", p=city_cell, k="Wache", hp=8, used=False, fortified=False
            )
        dest = next(
            q for q in neighbors(w, city_cell)
            if passable(w, q) and not any(u["c"] != "A" and u["p"] == q for u in w["units"].values())
        )
        # Einzelne eigene Einheit darf auf Feld mit bereits vorhandenen eigenen Einheiten ziehen
        w["units"]["A88"] = dict(c="A", p=dest, k="Wache", hp=8, used=False, fortified=False)
        self.assertIn({"type": "MOVE", "unit": "A91", "to": dest}, legal(w, "A"))

        # Stapelbewegung mit genau 5 Einheiten legal
        five = [f"A9{i}" for i in range(1, MAX_STACK_MOVE + 1)]
        self.assertIn(dest, stack_move_destinations(w, "A", five))
        moved = ActionValidator.run(w, "A", [{"type": "MOVE_STACK", "units": five, "to": dest}], complete=False)
        for uid in five:
            self.assertEqual(moved["units"][uid]["p"], dest)
            self.assertTrue(moved["units"][uid]["used"])
            self.assertFalse(moved["units"][uid]["fortified"])
        # Auf dem Zielfeld stehen nun 6 eigene Einheiten zusammen (A88 + 5)
        on_dest = [u for u in moved["units"].values() if u["c"] == "A" and u["p"] == dest]
        self.assertEqual(len(on_dest), 6)

        # Stapelbewegung mit 6 Einheiten (> 5) wird abgelehnt
        six = [f"A9{i}" for i in range(1, 7)]
        self.assertEqual(stack_move_destinations(w, "A", six), [])
        with self.assertRaises(ValueError):
            ActionValidator.run(w, "A", [{"type": "MOVE_STACK", "units": six, "to": dest}], complete=False)

    def test_stack_move_uses_common_range_and_respects_impassable_mountains(self):
        w = new_hex(19)
        start = w["cities"]["37"]["p"]
        w["units"]["A91"] = dict(c="A", p=start, k="Wache", hp=8, used=False, fortified=False)
        w["units"]["A92"] = dict(c="A", p=start, k="Reiter", hp=8, used=False, fortified=False)
        adj = neighbors(w, start)
        mountain = adj[0]
        w["tiles"][mountain] = "Gebirge"
        dests = stack_move_destinations(w, "A", ["A91", "A92"])
        self.assertNotIn(mountain, dests)
        # Gemeinsame Reichweite entspricht dem langsameren Mitglied (Wache: 1 Feld)
        for cell in dests:
            self.assertIn(cell, adj)

    def test_field_fortify_gives_defense_bonus_and_clears_on_move(self):
        w = new_hex(19)
        w["wars"] = ["AB"]
        field_cell = next(
            p for p in range(len(w["tiles"]))
            if p not in {c["p"] for c in w["cities"].values()}
            and w["tiles"][p] == "Aue"
            and any(passable(w, q) for q in neighbors(w, p))
        )
        attacker_cell = next(q for q in neighbors(w, field_cell) if passable(w, q))
        w["units"]["A91"] = dict(c="A", p=field_cell, k="Wache", hp=8, used=False, fortified=False)
        w["units"]["B91"] = dict(c="B", p=attacker_cell, k="Wache", hp=8, used=False, fortified=False)
        self.assertIn({"type": "FORTIFY", "unit": "A91"}, legal(w, "A"))
        fort = ActionValidator.run(w, "A", [{"type": "FORTIFY", "unit": "A91"}, END])
        self.assertTrue(fort["units"]["A91"]["fortified"])

        # B greift befestigte A91 im Feld an -> -1 Schaden (Wache base 4 -> 3 Schaden, 8 -> 5 LP)
        after_hit = ActionValidator.run(fort, "B", [{"type": "ATTACK", "unit": "B91", "target": "units:A91"}, END])
        self.assertEqual(after_hit["units"]["A91"]["hp"], 5)

        # Wenn A91 danach zieht, wird fortified wieder aufgehoben
        back_to_a = after_hit
        while back_to_a["active"] != "A":
            back_to_a = ActionValidator.run(back_to_a, back_to_a["active"], [END])
        move_action = next(
            a for a in legal(back_to_a, "A") if a["type"] == "MOVE" and a["unit"] == "A91"
        )
        moved = ActionValidator.run(back_to_a, "A", [move_action], complete=False)
        self.assertFalse(moved["units"]["A91"]["fortified"])

    def test_disband_removes_unit_and_passes_json_roundtrip_and_audit(self):
        w = new_hex(19)
        disband = {"type": "DISBAND", "unit": "A1"}
        self.assertIn(disband, legal(w, "A"))
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", Path(d) / "disband.db"):
            app.save("disband-test", 0, "human", w, {})
            after = ActionValidator.run(w, "A", [disband, END])
            self.assertNotIn("A1", after["units"])
            restored = json.loads(json.dumps(after))
            self.assertNotIn("A1", restored["units"])
            app.save("disband-test", 1, "human", after, {"actor": "A", "actions": [disband, END]})
            self.assertEqual(verify("disband-test"), 1)


if __name__ == "__main__":
    unittest.main()
