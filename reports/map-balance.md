# Meridian – Antike · Siegesbalance nach Kartengröße

**Ergebnis.** In den neun Siegesläufen blieben Sieger und Siegrunde gleich. Im Langzeittest erreichten vor der Korrektur 27 von 36 Reichen bis Runde 40 drei Städte, danach alle 36. Die Siedler betraten bis Runde 60 zuvor 331-mal ein bereits besuchtes Feld, danach kein einziges Mal.

Bei EXPAND zählt jetzt der kürzeste Weg durch eigenes Gebiet zu einem sichtbaren, freien Gründungsfeld. Bei gleicher Weglänge bevorzugt die KI Abstand zu Städten. Kosten, Erträge, Krankheiten und Siegbedingungen bleiben unverändert.

## Siegesläufe

Die Zellen nennen Reich und Runde des Signal-Siegs, jeweils vor und nach der Korrektur.

| Karte | Seed 7 | Seed 19 | Seed 42 |
|---|---|---|---|
| Klein | Israel 29 | Israel 30 | Israel 30 |
| Mittel | China 30 | Israel 30 | China 30 |
| Groß | Ägypten 30 | Persien 30 | China 31 |

Israels drei Siege auf Klein verdienen eine größere Stichprobe mit vertauschten Startplätzen. Drei Seeds mit fester Sitzordnung reichen für eine Änderung der Reichsboni nicht aus.

## Langzeitläufe

Dieselbe friedliche Skript-KI erforscht hier alle acht verfügbaren Technologien außer Signal. So laufen alle neun Partien bis zum regulären Remis in Runde 60. Diese Remis zählen nicht zur Siegstatistik. Alle Angaben zeigen vorher → nachher. Gold, Bevölkerung und kumuliertes Wissen einschließlich investierter Punkte sind Mittel je Reich über zwölf Beobachtungen pro Größe. Die Krisenquote misst den Anteil der Stadtzüge, die in der Phase Krise enden.

| Karte | Runde | Gold | Bevölkerung | Wissen | Krisenquote |
|---|---:|---:|---:|---:|---:|
| Klein | 40 | 383 → 406 | 14,1 → 14,9 | 362 → 379 | 6,85 → 6,73 % |
| Klein | 60 | 716 → 766 | 17,1 → 18,3 | 628 → 669 | 10,35 → 9,79 % |
| Mittel | 40 | 405 → 437 | 13,8 → 14,9 | 365 → 381 | 9,18 → 8,74 % |
| Mittel | 60 | 773 → 858 | 17,0 → 18,6 | 639 → 672 | 13,54 → 13,03 % |
| Groß | 40 | 371 → 382 | 15,7 → 16,5 | 374 → 383 | 8,11 → 7,86 % |
| Groß | 60 | 732 → 759 | 19,1 → 20,4 | 650 → 673 | 11,91 → 11,83 % |

Kein Defizit oder Bankrott. Der niedrigste Goldbestand einschließlich Start lag bei 10. Das Skript baut wenige Wachen und nutzt weder Schnellkäufe noch Kriege. Die hohen Guthaben lassen sich daher nicht auf ausgabenintensive Partien übertragen.

## Reproduktion

`python balance_maps.py --jobs 3 --output ergebnis.json`

Je Stand 18 Partien auf Ritter mit vier KI-Reichen, Hochkulturen und Seuchen. Die Skript-KI strebt ab Runde 8 und 22 jeweils eine weitere Stadt an, nutzt die reguläre EXPAND-Wegwahl und baut Brunnen, Markt und das Reichsgebäude. Sie trifft keine Ollama-Abfragen. Der Lauf prüft keine militärischen oder kulturellen Siege.

[Vorher](map-balance-before.json) mit dem gleichen Skript auf Commit `52c6e95` und [nachher](map-balance-after.json) mit der korrigierten Wegwahl. Ein zweiter Durchlauf nach der Korrektur ergab identische Messwerte.
