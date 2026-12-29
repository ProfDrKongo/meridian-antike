# Typdiagnosen für Meridian – Antike

Pyright 1.1.414, Python 3.11.9, 70 Dateien. Der Lauf meldet 213 Fehler und endet mit Code 1. Die Prioritäten richten sich nach dem betroffenen Code. Die Meldungen sind keine bestätigten Laufzeitfehler.

`npx --offline pyright --pythonpath C:\Meridian\.venv\Scripts\python.exe --outputjson`

Der explizite Vertrag für DiseaseState und Exposure in engine/disease.py senkte die Zahl von 284 auf 213. Ohne installierten npx-Cache muss Pyright 1.1.414 zunächst bereitgestellt werden.

- **P1** Zuerst optionale Werte vor Gelände- und Stapelzugriffen prüfen. Für SPECIAL und die Kostenkataloge Zeichenketten als Schlüssel von Listen als Nutzdaten trennen. Die vier Meldungen zu nicht hashbaren Schlüsseln betreffen gemeinsam genutzte Katalogdaten.
- **P2** Form der Seuchenansicht und der API-Antworten präzisieren. ai/ollama/client.py:129,153,158 setzt gültige Restzeiten und Risikoleisten voraus. app.py:405 erwartet Texte für Begründung und Wirtschaftsmeldung.
- **P3** Messwerte und Test-Fixtures typisieren. balance.py:35 liest pop nach bedingter Initialisierung in Runde 12. Bei früherem Sieg könnte der Wert fehlen. Die Initialisierung in tests/test_hex_api.py:125 und tests/test_resources.py:39,69 prüfen.
- **Umgebung** Keine fehlenden Imports oder Stub-Diagnosen. Für die verbleibenden Fehler ist kein externer Stub als Ursache belegt. pytest fehlt optional und wird für unittest nicht benötigt. Keine Diagnose wurde per Konfiguration abgeschaltet.

Mehrere Diagnosen pro Zeile sind möglich. Die Zeilen beziehen sich auf den geprüften Stand.

## P1 Engine und Regeln (13)

| Datei | Anzahl | Zeilen |
|---|---:|---|
| engine/culture.py | 5 | 140, 141, 266, 269 |
| engine/game.py | 4 | 927, 1109, 1297 |
| rules/antike.py | 2 | 100, 155 |
| rules/catalog.py | 2 | 61 |

## P2 API und KI (44)

| Datei | Anzahl | Zeilen |
|---|---:|---|
| ai/ollama/client.py | 23 | 129, 153, 158, 347, 372, 374, 395, 489, 499, 516, 520, 523, 524, 525, 594, 602, 1016, 1018, 1057, 1058 |
| ai/state.py | 5 | 80, 107, 111, 115 |
| app.py | 16 | 147, 148, 153, 154, 155, 166, 168, 405 |

## P3 Messprogramme (63)

| Datei | Anzahl | Zeilen |
|---|---:|---|
| ai_benchmark.py | 3 | 109, 203, 215 |
| balance.py | 1 | 35 |
| balance_maps.py | 1 | 108 |
| balance_seuchen.py | 58 | 201, 202, 203, 204, 207, 208, 223, 225, 226, 227, 228, 229, 230, 232, 233, 234, 235, 236, 237, 239, 242, 319 |

## P3 Tests (93)

| Datei | Anzahl | Zeilen |
|---|---:|---|
| tests/test_ai_culture.py | 4 | 61 |
| tests/test_ai_economy.py | 37 | 42, 43, 45, 46, 55, 56, 86, 93, 94, 95 |
| tests/test_balance_maps.py | 1 | 43 |
| tests/test_diplomacy_chat.py | 2 | 412, 413 |
| tests/test_disease.py | 20 | 934, 935, 936, 937, 941, 950, 954 |
| tests/test_economy.py | 4 | 40, 152, 155, 288 |
| tests/test_hex_api.py | 1 | 125 |
| tests/test_high_cultures.py | 12 | 156, 252, 253, 254, 255 |
| tests/test_integration.py | 2 | 59, 61 |
| tests/test_mechanics.py | 1 | 68 |
| tests/test_resources.py | 6 | 39, 69, 102, 103, 144 |
| tests/test_roads_economy.py | 3 | 44, 58 |
