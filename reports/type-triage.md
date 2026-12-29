# Typdiagnosen für Meridian – Antike

Pyright 1.1.414, Python 3.11.9, 73 Dateien. Der Lauf meldet **0 Fehler, 0 Warnungen, 0 Informationen** (vorher 41, ursprünglich 213) und endet mit Code 0.

`npx --offline pyright --pythonpath C:/Meridian/.venv/Scripts/python.exe`

- **P1 Engine und Regeln** 13 → 0. Gelände, Stapel, Reichsspezialitäten, Kulturfortschritt und `REALM_VARIANTS` (`rules/disease.py`: `RealmVariant(...)` statt `dict(...)`) haben präzise Verträge.
- **P2 API und KI** 44 → 0. Die Typen für Seuchenansicht, Strategie, Wirtschaft und API-Daten beschreiben die übergebenen Felder.
- **P3 Messungen und Tests** 156 → 0. Alle verbliebenen 41 Diagnosen in `ai_benchmark.py`, `balance_maps.py`, `balance_seuchen.py`, `balance_tactics.py`, `engine/game.py`, `rules/disease.py` und den 8 Testmodulen (inkl. `isinstance`-Narrowing für `before["37"]`/`after["37"]` in `tests/test_high_cultures.py`) sind sauber behoben, ohne Tests abzuschwächen.
- **Umgebung** Keine fehlenden Imports gemeldet. Keine Diagnose per Konfiguration abgeschaltet.
