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

`python balance_tactics.py` schreibt [die Ergebnisse](long-tactics.json). Seed 19, je Größe ein gepaartes Spiel mit identischen Starts und Profilen, ohne vorzeitigen Signal- oder Kultursieg. Runde 60 setzt alle Kassen auf 3 Gold und verdreifacht den Unterhalt bis einschließlich Runde 67. Gezählt werden Reichszüge, jeweils bisherige → neue Produktion.

| Größe | Gold unter null | Stufe 3 | Bauaufträge ab R31 | Nur Zugende ab R31 |
|---|---:|---:|---:|---:|
| Klein |16 → 13|13 → 8|14 → 22|134 → 50|
| Mittel |5 → 2|2 → 0|1 → 16|0 → 7|
| Groß |2 → 4|0 → 0|1 → 15|134 → 227|

Die KI berücksichtigt laufenden Unterhalt und angefangene Bauten, bevorzugt bei Druck Einnahmen und erweitert nach der Expansion die Auswahl um Infrastruktur und Forschung. Bei sichtbarem Stadtvorsprung prüft sie Forschungsbauten, im Verteidigungsmodus gegen diesen Kriegsgegner zuerst Befestigungen. Keine automatische Kriegserklärung. Die Sichtprüfung misst Gelegenheiten, keine gewonnenen Konter.

Nach Runde 30 steigen die Aufträge von 16 auf 53. Auf Groß bleiben häufige Leerzüge und mehr Defizitzüge offen. Bewegungen allein belegen keine zielgerichtete Strategie. Der Schocktest mit einem Seed je Größe erlaubt keine Aussage zur normalen Siegquote der neuen KI.
