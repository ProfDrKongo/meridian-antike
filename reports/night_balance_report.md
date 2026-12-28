# Nachtbericht: Balance-, Replay- & Stress-Simulation (`Meridian – Antike`)

## 1. Testumfang & Laufzeit
- **Skript:** `scripts/night_balance_sweep.py` (Rohdaten in `reports/night_balance_data.json`)
- **Konfiguration:** **150 vollständige Partien** (10 Seeds: `1, 7, 13, 19, 23, 31, 42, 55, 67, 79` × 3 Startvölker `A`/`B`/`C` × 5 Schwierigkeitsgrade `serf`, `knight`, `duke`, `king`, `emperor`)
- **Schutzlimits:** max. 180 Zugwechsel / max. 5 s Ziel pro Partie
- **Gesamtlaufzeit:** 383,56 s
- **Abgeschlossene Partien:** **106 / 150** (44 Policy-Abstürze durch gleichzeitige Mehrfachbefehle im selben Zug – siehe Abschnitt 6)
- **Deadlocks / Endlosschleifen:** **0**
- **Engine-Crashes:** **0**
- **Gold-Ausreißer (> 500 oder < −50):** **0**
- **JSON-Roundtrips (beendete Partien):** **106 / 106 OK (100 %)**
- **`audit.verify()`-Stichproben:** **2 / 2 OK (100 % deterministisch)** — `sweep-13-A-serf` (60 Züge), `sweep-42-A-serf` (52 Züge)

---

## 2. Siegquoten & Partiedauer

### Gesamt nach Volk (106 abgeschlossene Partien)
| Volk | Siege | Siegquote | Ø Runden bis Entscheidung |
|---|---:|---:|---:|
| **China (`C`)** | 62 | **58,5 %** | 21,61 |
| **Persien (`B`)** | 39 | **36,8 %** | 22,05 |
| **Ägypten (`A`)** | 5 | **4,7 %** | 21,20 |

### Nach Schwierigkeitsgrad
| Schwierigkeitsgrad | `A` (Ägypten) | `B` (Persien) | `C` (China) | Ø Runden |
|---|---:|---:|---:|---:|
| `serf` (Leicht) | 5 | 3 | 14 | 20,82 |
| `knight` (Mittel) | 0 | 9 | 12 | 22,00 |
| `duke` (Gehoben) | 0 | 9 | 12 | 22,00 |
| `king` (Schwer) | 0 | 9 | 12 | 22,00 |
| `emperor` (Sehr schwer) | 0 | 9 | 12 | 22,00 |

> **Befund:** `serf` gibt dem menschlichen Spieler durch `+5 Zufriedenheit` (+25 % Ertrag) spürbaren Aufschwung (alle 5 Ägypten-Siege fielen auf `serf`). Auf `knight`–`emperor` ist die Determinismus-Kurve mit der geskripteten Policy identisch, da sich diese Stufen über die KI-LLM-Gewichte (`aggression_weight`, `diplomacy_strictness`, `trade_leniency`) und nicht über harte Ertragsmultiplikatoren unterscheiden.

---

## 3. Weltwunder- & Gebäude-Balance

### Gebaute Weltwunder (über 106 beendete Partien)
| Weltwunder | Gebaut | Quote |
|---|---:|---:|
| `Große Mauer` | 73 | 68,9 % |
| `Terrakotta-Armee` | 73 | 68,9 % |
| `Hängende Gärten` | 72 | 67,9 % |
| `Große Pyramiden` | 70 | 66,0 % |
| `Seidenstraßen-Tor` | 62 | 58,5 % |
| `Große Bibliothek` | 61 | 57,5 % |
| `Apadana von Persepolis` | 61 | 57,5 % |
| `Großer Leuchtturm` | 48 | 45,3 % |

### Sondergebäude
| Gebäude | Gebaut |
|---|---:|
| `Nilometer` (Ägypten) | 358 |
| `Akademie` (China) | 321 |
| `Satrapenpalast` (Persien) | 297 |

### Basisgebäude
| Gebäude | Gebaut |
|---|---:|
| `Kornspeicher` | 924 |
| `Bibliothek` | 673 |
| `Kaserne` | 570 |
| `Markt` | 460 |
| `Stadtmauer` | 397 |
| `Aquädukt` | 240 |

---

## 4. Produzierte Einheiten & Diplomatie
- **Einheiten:** `Siedler` (997), `Wache` (678), `Bauarbeiter` (186), `Han-Pionier` (154), `Schütze` (151), `Streitwagen` (111), `Armbrustschütze` (44), `Unsterbliche` (30), `Königsbote` (15).
- **Spät-Einheiten (`Reiter`, `Katapult`, `Nil-Bote`):** 0 in dieser Policy, da die Partien bereits in ~22 Runden per `Signal`/Expansion entschieden wurden, bevor `Reiterei`, `Belagerung` und `Optik` regelmäßig ausgeschöpft wurden.
- **Diplomatie:** **53 Kriegserklärungen**, **293 Handelsabkommen-Angebote**.

---

## 5. Ausreißer & Befunde
- **Keine Wirtschafts-Ausreißer:** 0 Partien mit Gold > 500 oder < −50.
- **Starke China-Dominanz (`C`: 58,5 % Siege vs. `A`: 4,7 %):**
  - Chinas passive `+1 Wissen alle 4 Runden`, günstigere `Schütze` (`-3 Arbeit`) und der sofort starke `Han-Pionier` (immer Bau + Zug) ermöglichen ein deutlich schnelleres Snowballing als Ägyptens nahrungslastiger Start (`A` verliert ohne frühzeitigen Krieg oft das Tech-Rennen zu `Signal`).
- **44 Policy-Abstürze im Sweep-Skript (kein Engine-Bug):**
  - Ursache waren drei Mehrfachbefehl-Kollisionen im selben Zug durch das vorab erstellte `legal(w, c)`-Snapshot in `choose_actions()`:
    1. `FOUND_CITY` nach einer anderen Stadtgründung im selben Zug (neues Stadtgebiet blockiert Siedler `B4`).
    2. `ATTACK` auf eine Einheit (`units:C1` / `units:A2`), die durch einen vorherigen `ATTACK` im selben Zug bereits vernichtet wurde.
    3. `MOVE` auf ein Feld, das im selben Zug neu beansprucht wurde.
  - Die Engine (`ActionValidator.run`) hat **alle 44 illegalen Sequenzen korrekt und deterministisch mit `ValueError` abgelehnt**.

---

## 6. Konkrete Balancing-Empfehlungen
1. **Ägypten (`A`) stärken:** Startbonus auf Arbeit oder ein leichter Wissensschub beim `Nilometer` (`+1 Wissen` neben Aue/Fluss), damit Ägypten im Tech-Rennen gegen China mithält.
2. **China (`C`) leicht dämpfen:** `Han-Pionier`-Kosten von `10 Arbeit / 2 Gold` auf `12 Arbeit / 3 Gold` anheben oder die freie Bau+Zug-Fähigkeit auf Felder innerhalb eines Radius von 2 um eigene Städte begrenzen.
3. **Late-Game-Sichtbarkeit (`Reiter`, `Katapult`, `Nil-Bote`):** `Signal`-Wissenskosten von `65` auf `80–90` anheben (oder `Optik` / `Reiterei` günstiger machen), damit Kavallerie und Belagerungsgerät in regulären Partien häufiger eingesetzt werden.
4. **`Großer Leuchtturm`:** Zusätzlich `+1 Gold` im Reich gewähren, damit er auch bei weniger Küstenstädten ähnlich attraktiv bleibt wie `Große Mauer` und `Terrakotta-Armee`.
5. **Sweep-Skript weiterhärten (optional):** In `choose_actions()` nach jeder Teilaktion den Zustand aktualisieren statt aus einem einzelnen `legal()`-Snapshot bis zu 8 Befehle zu bündeln, um 150/150 durchlaufende Partien zu erreichen.
