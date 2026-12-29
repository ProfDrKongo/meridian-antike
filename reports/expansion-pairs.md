# Frühere Siedlerproduktion und Siegverteilung

`python balance_expansion.py` reproduziert 36 Paare in `reports/expansion-pairs.json`.
Die Vergleichsversion lädt ausschließlich engine/strategy.py aus dem lokalen
Commit fe8788d. Beide Varianten verwenden dieselbe aktuelle Engine, Stufe knight,
Kultur und Seuchen, vier KI-Reiche mit festem EXPAND-Plan und Zugfolge ABCD.
Je Größe laufen die Seeds 7, 19, 42 mit vier zyklisch rotierten Startpositionen.
Ein Durchlauf endet mit der regulären Siegentscheidung. Kein Ollama-Aufruf.

| Kennzahl | Vorher | Nachher |
|---|---:|---:|
| Erster Siedlerauftrag, Runde | 2 | 1 |
| Erste Neugründung, Ø Runde | 4,94 | 3,93 |
| Städte je Reich am Ende | 4,08 | 4,33 |
| Ø Sieg in Runde | 15,75 | 14,36 |
| Züge mit negativem Gold am Zugende | 0 | 0 |
| Siege Ägypten / Persien / China / Israel | 7 / 23 / 2 / 4 | 8 / 25 / 0 / 3 |

In 9 von 36 Paaren wechselt der Sieger. Persien gewinnt auf kleinen und
mittleren Karten jeweils 8 von 12 Partien in beiden Varianten, auf großen
Karten 7 vor und 9 nach der Korrektur. Alle neun Spiele mit Standardpositionen
gewinnt Persien in beiden Varianten.

## Kontrollversuch

`python balance_expansion.py --equal-costs` setzt für neun Partien der
korrigierten KI auf Standardpositionen die Arbeit für Siedler prozesslokal
auf 14. Reguläre Werte laut rules/antike.py, Zeilen 106–120, sind A 14,
B 8, C 17, D 16. Die Kontrolle ändert keine gespeicherten Regeln.

| Größe | Seed 7 | Seed 19 | Seed 42 |
|---|---|---|---|
| small | D 15 | D 15 | B 15 |
| medium | D 15 | D 14 | C 15 |
| large | B 15 | D 14 | C 15 |

Persien gewinnt mit gleichen Kosten zwei der neun Spiele. Der Kostenvorteil
trägt in diesem Szenario deutlich zur Dominanz bei. Drei Seeds, wiederverwendete
Karten und ein einziger Plan reichen für keine allgemeine Aussage über die
Spielbalance. Vor einer Regeländerung sollten auch gemischte Strategien und
weitere Seeds verglichen werden.
