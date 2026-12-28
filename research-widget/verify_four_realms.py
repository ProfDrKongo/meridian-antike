"""Read-only preflight of the four-realm engine and schema, on a fresh world.
Run from the root of the current Meridian project:
    python path/to/verify_four_realms.py
No Ollama calls and no changes to saves.
"""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path.cwd()))

from engine.game import new_hex, ActionValidator, legal
from ai.state import StateSerializer
from ai.ollama.client import check
from rules.antike import catalog, tech_catalog, SPECIAL

END = {"type":"END_TURN"}

def main():
    root = Path.cwd()
    profiles = json.loads((root / "rules/personas.json").read_text(encoding="utf-8-sig"))
    assert set("ABCD") <= set(profiles), "Vier Profile fehlen"
    w = new_hex(7)
    assert set(w["civs"]) == set("ABCD"), "Vier Reiche im neuen Spiel fehlen"
    assert len({c["p"] for c in w["cities"].values()}) == 4, "Vier Hauptstadtfelder fehlen"
    assert len(w["cities"]) == 4
    for side in "ABCD":
        assert w["active"] == side, "Zugfolge"
        snapshot = StateSerializer.snapshot(w, side)
        assert all(u["c"] == side for u in snapshot["units"].values()), "Fremde Einheit in eigener Liste"
        assert all(t["c"] == side for t in snapshot["cities"].values()), "Fremde Stadt in eigener Liste"
        for a in legal(w, side):
            check({"reason": "Vertragsprüfung", "actions": [a] if a == END else [a, END]})
        assert SPECIAL[side]["tech"] in tech_catalog(side)
        assert SPECIAL[side]["unit"] in catalog(side)
        for other in set("ABCD") - {side}:
            assert SPECIAL[other]["tech"] not in tech_catalog(side)
            assert SPECIAL[other]["unit"] not in catalog(side)
        print(f"{side}: {profiles[side]['name']} · {len(snapshot['tiles'])} sichtbare Felder · JSON-Schema OK")
        next_w = ActionValidator.run(w, side, [END])
        assert next_w == ActionValidator.run(w, side, [END]), "Nicht deterministisch"
        w = next_w
    assert (w["active"], w["round"]) == ("A", 2)
    # Check the structural contract separately: initial fog can hide other realms.
    for source in "ABCD":
        for target in set("ABCD") - {source}:
            check({"reason":"Diplomatie-Schema", "actions":[{"type":"DIPLOMACY","other":target,"mode":"TRADE"},END]})
    print("Vierer-Zugfolge, Fog-Snapshot, Spezialkataloge, Schema und Determinismus: OK")
    print("Kein Live-Ollama-Test und kein vollständiger Balancetest.")

if __name__ == "__main__":
    main()
