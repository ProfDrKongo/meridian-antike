# Balance-Versuch: Persiens Siedlerkosten

`python balance_settlers.py` schreibt [settlers.jsonl](settlers.jsonl). Gemessen wurden **192 gepaarte Partien** über 3 Kartengrößen (`small`, `medium`, `large`), 4 neue Seeds (`31, 43, 59, 71`), alle 4 Startrotationen (`ABCD`, `BCDA`, `CDAB`, `DABC`) und 4 Arbeitskosten-Stufen für Persiens **ersten** Siedler (`8, 10, 12, 14` AP) bei finaler KI-Strategie (`engine/strategy.py`, `culture=True`, `disease=True`, regulärer Signalsieg).

Alle 192 Partien endeten durch **Signal** (`Attacks total: 0`, `Remis: 0`, durchschnittliches Defizit `0,00` bei allen vier Reichen).

## Gesamtergebnis nach AP-Stufe (je 48 Partien)

| AP (Persien, 1. Siedler) | A Siege | B Siege (Persien) | C Siege | D Siege | Ø Runden | B Siedler fertig | B R2 | Ø Städte B / ACD | Ø Gold B / ACD | Ø Krisen B |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 (vorher) | 9 (18,8 %) | **24 (50,0 %)** | 5 (10,4 %) | 10 (20,8 %) | 16,08 | 1,00 | **3,10** (48/48) | 3,17 / 2,97 | 153,29 / 127,94 | 0,52 |
| 10 | 9 (18,8 %) | **24 (50,0 %)** | 5 (10,4 %) | 10 (20,8 %) | 16,08 | 1,00 | **3,10** (48/48) | 3,17 / 2,97 | 153,29 / 127,94 | 0,52 |
| **12 (gewählt)** | **12 (25,0 %)** | **12 (25,0 %)** | **9 (18,8 %)** | **15 (31,2 %)** | 16,33 | 2,00 | **4,10** (48/48) | 3,12 / 3,00 | 145,85 / 133,96 | 0,46 |
| 14 | 12 (25,0 %) | 12 (25,0 %) | 9 (18,8 %) | 15 (31,2 %) | 16,33 | 2,00 | 4,10 (48/48) | 3,12 / 3,00 | 145,85 / 133,96 | 0,46 |

## Aufschlüsselung nach Kartengröße (je 16 Partien)

| Größe | AP | A | B | C | D | B R2 (gegründet) | Ø Städte B |
|---|---:|---:|---:|---:|---:|---:|---:|
| small | 8 / 10 | 3 | 8 | 3 | 2 | 3,19 (16/16) | 3,12 |
| small | **12 / 14** | **4** | **5** | **3** | **4** | 4,19 (16/16) | 3,06 |
| medium | 8 / 10 | 3 | 9 | 0 | 4 | 3,12 (16/16) | 3,19 |
| medium | **12 / 14** | **3** | **4** | **3** | **6** | 4,12 (16/16) | 3,19 |
| large | 8 / 10 | 3 | 7 | 2 | 4 | 3,00 (16/16) | 3,19 |
| large | **12 / 14** | **5** | **3** | **3** | **5** | 4,00 (16/16) | 3,12 |

## Vergleich aller vier Reiche (48 Partien)

| Szenario | Reich | Siege | R2 | Ø Städte | Ø Gold | Ø Defizit | Ø Krisen |
|---|---|---:|---:|---:|---:|---:|---:|
| AP = 8 | A (Ägypten) | 9 (18,8 %) | 4,10 | 3,00 | 131,69 | 0,00 | 0,48 |
| AP = 8 | B (Persien) | 24 (50,0 %) | 3,10 | 3,17 | 153,29 | 0,00 | 0,52 |
| AP = 8 | C (China) | 5 (10,4 %) | 4,10 | 2,92 | 118,08 | 0,00 | 0,35 |
| AP = 8 | D (Israel) | 10 (20,8 %) | 4,10 | 2,98 | 134,04 | 0,00 | 0,33 |
| **AP = 12** | A (Ägypten) | 12 (25,0 %) | 4,10 | 3,04 | 136,27 | 0,00 | 0,58 |
| **AP = 12** | B (Persien) | 12 (25,0 %) | 4,10 | 3,12 | 145,85 | 0,00 | 0,46 |
| **AP = 12** | C (China) | 9 (18,8 %) | 4,10 | 2,96 | 126,35 | 0,00 | 0,42 |
| **AP = 12** | D (Israel) | 15 (31,2 %) | 4,10 | 3,00 | 139,27 | 0,00 | 0,38 |

## Umgesetzte Einstellung & Begründung

**Persiens Siedlerkosten wurden in `rules/antike.py` von `8 AP` (`work -= 6`) auf `12 AP` (`work -= 2`) angepasst.**

1. **Fair-Share über alle Größen:** Bei `8` bzw. `10` AP gewinnt Persien **50,0 %** (`24/48`) aller Partien, während China auf `medium` **0/16** gewinnt. Bei **`12` AP** fällt Persien exakt auf den fairen Erwartungswert von **25,0 %** (`12/48`); alle drei Kartengrößen sind ausgeglichen (`small`: 4/5/3/4, `medium`: 3/4/3/6, `large`: 5/3/3/5).
2. **Kein Verlust der Reichsidentität:** Mit `12 AP` bleibt Persiens Siedler weiterhin günstiger als Ägypten (`14 AP`), Israel (`16 AP`) und China (`17 AP`). Persien führt auch nach der Anpassung noch bei **Ø Städten (`3,12`)** und **Ø Gold (`145,85`)**, verliert aber den unfairen 1-Runden-Vorsprung beim allerersten Siedler (`R2: 3,10 → 4,10`, wie bei A/C/D).
3. **Schwelleneffekt & Alt-Tests:** `10 AP` ändert nichts gegenüber `8 AP` (Fertigstellung in Runde 1), `14 AP` ist identisch zu `12 AP` (Fertigstellung in Runde 2). `12 AP` ist daher der kleinste wirksame Eingriff. `tests/test_antike.py::test_persia` wurde entsprechend auf den 2-Runden-Abschluss in der 9×9-Startstadt (`work = 8/12` nach Runde 1, fertig nach Runde 2) aktualisiert.
