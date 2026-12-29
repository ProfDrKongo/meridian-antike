# Typdiagnosen für Meridian – Antike

Pyright 1.1.414, Python 3.11.9, 73 Dateien. Der Lauf meldet 41 Fehler (vorher 213), keine Warnungen und endet mit Code 1.

`npx --offline pyright --pythonpath C:/Meridian/.venv/Scripts/python.exe --outputjson`

- **P1 Engine und Regeln** 13 → 0. Gelände, Stapel, Reichsspezialitäten und Kulturfortschritt haben präzisere Verträge.
- **P2 API und KI** 44 → 0. Die Typen für Seuchenansicht, Strategie, Wirtschaft und API-Daten beschreiben die übergebenen Felder.
- **P3 Messungen und Tests** 156 → 41. Bei frühem Sieg verwendet balance.py die letzte verfügbare Bevölkerung. In balance_seuchen.py summiert Counter die zuvor überschriebenen Verluste über Seeds. Ältere Seuchenberichte wurden nicht neu erzeugt.
- **Umgebung** Keine fehlenden Imports gemeldet. Keine Diagnose per Konfiguration abgeschaltet.

## Offene Diagnosen

| Datei | Anzahl | Zeilen |
|---|---:|---|
| ai_benchmark.py | 3 | 109, 203, 215 |
| balance_maps.py | 1 | 108 |
| balance_seuchen.py | 6 | 238, 239, 371, 373, 374 |
| test_balance_maps.py | 1 | 43 |
| test_diplomacy_chat.py | 2 | 412, 413 |
| test_economy.py | 4 | 40, 152, 155, 288 |
| test_hex_api.py | 1 | 125 |
| test_high_cultures.py | 12 | 156, 252, 253, 254, 255 |
| test_integration.py | 2 | 59, 61 |
| test_resources.py | 6 | 39, 69, 102, 103, 144 |
| test_roads_economy.py | 3 | 44, 58 |
