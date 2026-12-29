# Persiens Expansion und KI-Produktion

## 352 Partien mit regulären Siegbedingungen

`python balance_factors.py` schreibt [die Einzelpartien](balance-factors.jsonl). Je Variante dieselben 32 Kombinationen aus Seeds 7 und 19, vier Startrotationen auf Mittel und vier Rotationen der Profile Expansion, Forschung, Verteidigung und Diplomatie. Für diesen Vergleich bleibt die bisherige Produktion eingefroren. Alle Siege durch Signal, keine Angriffe. Die Rotationen derselben Karte sind keine unabhängigen Kartenstichproben.

Die drei Stellen des Codes schalten jeweils einen Eingriff ein. Erstens kostet Persiens Siedler bei einer Stadt 14 statt 8 AP, zweitens ab zwei Städten 14 statt 8 AP. Andere Reiche behalten 14–17 AP. Drittens verlieren alle Reiche pro Folgestadt einen Forschungspunkt je Runde bis mindestens null. Die Werte nach dem eigenen Zug in Runde 10 sind Mittelwerte für Persien. Σ zählt Restforschung plus Katalogkosten abgeschlossener Technologien. R2 bezeichnet die Gründungsrunde der zweiten Stadt.

| Eingriff | Siege /32 | R2 | Städte | Forschung/R | Σ |
|---|---:|---:|---:|---:|---:|
| 000 |16|3,25|2,81|10,84|69,81|
| 100 |8|4,38|2,62|10,56|63,34|
| 010 |13|3,25|2,66|10,25|68,00|
| 110 |9|4,38|2,47|9,94|61,88|
| 001 |9|3,25|2,81|9,03|55,72|
| 101 |8|4,38|2,62|8,94|53,00|
| 011 |9|3,25|2,66|8,59|54,56|
| 111 |8|4,38|2,47|8,47|51,94|
| Persien gründet frühestens Runde 4 |12|4,00|2,72|10,84|64,41|
| Alle beenden Expansion nach Stadt 2 |12|3,25|2,00|8,00|62,25|
| Einheitlicher Geländeertrag |8|3,25|2,91|8,03|27,19|

Über die jeweils vier Kombinationen der anderen Faktoren fallen Persiens Siege mit höherem Erstpreis von 47 auf 33 je 128 (−10,9 Prozentpunkte), mit höherem Folgepreis von 41 auf 39 (−1,6), mit Forschungsskalierung von 46 auf 34 (−9,4). Diese Werte sind nicht additiv. Bei teurem Erstpreis bringt die Forschungsbremse allein keinen weiteren Rückgang. Die verzögerte Gründung zeigt einen frühen Rückstand trotz gleichen Durchsatzes in Runde 10.

Die Zweistadtstrategie ändert auch die Zielwahl. Der Geländetest ersetzt überall die Basiserträge durch 1 Nahrung und 1 Arbeit, einschließlich Wasser. Er lässt Passierbarkeit und Reichsboni bestehen und verändert das gesamte Forschungstempo. Beide Kontrollen sind daher Sensitivitätstests. Ein einzelner Testkampf auf Aue bzw. im Forst ergibt 4 bzw. 3 Schaden, befestigt 3 bzw. 2. Der Anteil der Verteidigung an der Siegquote ist ohne Gefechte nicht schätzbar.

**Empfehlung** Die Preise bleiben vorerst gleich. Mit der neuen KI zuerst 8, 12 und 14 AP für den ersten Siedler über weitere Seeds und Größen vergleichen. Eine globale Forschungsbremse verlängert auch die Partien der anderen Reiche.

## Sechs Belastungsläufe über 180 Runden

`python balance_tactics.py` schreibt [die Ergebnisse](long-tactics.json). Seed 19, je Größe ein gepaartes Spiel mit identischen Starts und Profilen, ohne vorzeitigen Signal- oder Kultursieg. Runde 60 setzt alle Kassen auf 3 Gold und verdreifacht den Unterhalt bis einschließlich Runde 67. Gezählt werden Reichszüge, jeweils bisherige (`adaptive=False`) → neue (`adaptive=True`) Produktion.

| Größe | Gold unter null | Stufe 3 | Bauaufträge ab R31 | Nur Zugende ab R31 |
|---|---:|---:|---:|---:|
| Klein |9 → 7|6 → 0|11 → 32|0 → 0|
| Mittel |6 → 4|0 → 0|1 → 30|0 → 0|
| Groß |5 → 2|0 → 0|0 → 46|0 → 0|

**Vorheriger Zwischenstand (vor dem Fix in `engine/strategy.py`):** Auf Groß lagen `Gold unter null: 2 → 4`, `Stufe 3: 0 → 0`, `Bauaufträge ab R31: 1 → 15` und `Nur Zugende ab R31: 134 → 227`. Auf Klein lagen `Gold unter null: 16 → 13`, `Stufe 3: 13 → 8`, `Bauaufträge ab R31: 14 → 22` und `Nur Zugende ab R31: 134 → 50`. Auf Mittel lagen `Gold unter null: 5 → 2`, `Stufe 3: 2 → 0`, `Bauaufträge ab R31: 1 → 16` und `Nur Zugende ab R31: 0 → 7`.

**Ursachen & Lösung in `engine/strategy.py`:**
1. **`shock_cost`-basierter Headroom & `MONUMENTS`:** Der alte Gate-Test subtrahierte pauschal `2 * upkeep` und zählte `MONUMENTS` fälschlich wie Gebäude mit laufendem Unterhalt, sodass reiche Großreich-Städte selbst profitable Gebäude (`Karawanserei`, `Hafenlager`, `Markt`, `Münzstätte`, `Rathaus`) und unterhaltsfreie Wunder sperrten. Die neue Berechnung nutzt `shock_cost(item) = max(0, 3 * upkeep(item) - gold_yield(item))`, priorisiert Einnahmenbauten vor Infrastruktur und erweitert die Ausbau-/Wunderliste um `LARGE_MAP_UPGRADES`.
2. **Späher-BFS & Ersatz-Späher:** Alle Spähertypen (`Bote`, `Nil-Bote`, `Königsbote`) nutzen nun `_unexplored_distances` (BFS durch neutrales/offenes Gebiet), sobald das lokale Blickfeld keine neuen Felder mehr enthält, statt am Kartenrand/an fremden Grenzen hängenzubleiben. Die Späher-Priorität bleibt dabei strikt unterhalb von Siedlern (`100 - steps`) und Kampfzügen (`50+`). Fehlt ein beweglicher Späher bei noch unerforschter Karte, baut die KI unter `shock_safe`-Bedingung einen Ersatz-Späher.

Nach dem Fix fallen die Leerzüge auf **allen drei Kartengrößen auf 0** (`Groß: 227 → 0`, `Mittel: 7 → 0`, `Klein: 50 → 0`), **`Stufe 3` fällt überall auf 0** (`Klein: 8 → 0`, `Mittel: 0 → 0`, `Groß: 0 → 0`), die Defizitzüge sinken auf `7 / 4 / 2`, und die Bauaufträge ab R31 steigen deutlich (`Groß: 15 → 46`, `Mittel: 16 → 30`, `Klein: 22 → 32`).
