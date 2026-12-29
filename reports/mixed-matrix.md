# Gemischte KI-Profile und Langzeitstabilität

## Befund

Persien gewinnt mit den Reichskosten 37 von 96 Partien (38,5 %), bei
einheitlich 14 Arbeitspunkten 23 (24,0 %). In 19 Paaren wechselt der
Sieger. Über die Startpositionen hinweg bleibt ein Kosteneffekt sichtbar.
Bei gleichen Kosten liegt Israel vorn. Eine Angleichung löst die Dominanz
der Expansion in diesem Szenario nicht. Die regulären Kosten bleiben bestehen.

| Kartengröße | Reichskosten A/B/C/D | Gleiche Kosten A/B/C/D |
|---|---|---|
| Klein | 8 / 10 / 7 / 7 | 8 / 7 / 8 / 9 |
| Mittel | 5 / 16 / 6 / 5 | 6 / 9 / 7 / 10 |
| Groß | 7 / 11 / 5 / 9 | 7 / 7 / 6 / 12 |
| Gesamt | 20 / 37 / 18 / 21 | 21 / 23 / 21 / 31 |

A ist Ägypten, B Persien, C China und D Israel. Die Siedler kosten laut
`rules/antike.py:106–120` 14, 8, 17 und 16 Arbeitspunkte. Die Goldspalte
ist kein Kaufpreis. Persien gründet die zweite Stadt durchschnittlich in
Runde 3,17 gegenüber 4,29 in der Kontrolle. In den anderen Reichen liegt
der Mittelwert jeweils bei 4,21. Die Kostendifferenz verändert dort die
Bauzeit bei diesen Starts im Mittel nicht messbar.

| Profil | Siege regulär | Siege Kontrolle | Ø Städte regulär / Kontrolle |
|---|---:|---:|---:|
| Expansion | 60 | 62 | 4,07 / 4,14 |
| Forschung | 0 | 0 | 2 / 2 |
| Verteidigung | 12 | 4 | 3 / 3 |
| Diplomatie | 24 | 30 | 3 / 3 |

Alle 192 Siege entstehen durch Signal, im Mittel in Runde 16,41 bzw. 16,64.
`engine/game.py` summiert in `finish` die Forschung aller Städte.
`income` gewährt pro Stadt einen Grundpunkt und zwei weitere mit Archiv.
Israel erhält auf Hochland zusätzliche Forschung. China bekommt in jeder
vierten Runde einen Reichspunkt, Ägypten profitiert von Auen und Nilometer.
Auch die anderen Profile wählen über `expand` Technologien einschließlich
Signal. Das Forschungsprofil plant gezielt den Pfad, bleibt aber bei zwei
Städten. Seine Niederlagen belegen keinen isolierten Nachteil der
Forschungswarteschlange. Als nächster Kontrollversuch bietet sich eine
gleiche Stadtzahl für alle vier Profile an.

## Versuchsaufbau und Aussagegrenzen

`python balance_matrix.py --workers 5` erzeugt `reports/mixed-matrix.jsonl`.
Drei Größen × zwei Seeds (7, 19) × vier zyklische Startrotationen × vier
unabhängige Profilrotationen ergeben 96 Paare. Zugfolge ABCD, knight,
Kultur- und Seuchensystem sowie Kultursieg aktiv. Jede Partie enthält
alle vier Profile. Die Kontrolle verändert ausschließlich im Worker-Prozess
den Arbeitspreis der Siedler. Die Simulation verwendet deterministische
Pläne, `expand` und `apply_plan`. Sie benötigt kein Ollama-Modell.

Jedes Profil startet mit Expansion bis zur zweiten Stadt. Am Gründungszug
wird ein direkter Folgeauftrag für Siedler im Benchmark unterdrückt, damit
das nächste Profil tatsächlich zum Zug kommt. Expansion strebt fünf Städte
an und schaltet dann auf Forschung. Verteidigung bzw. Diplomatie beginnen
jeden vierten bzw. sechsten Zug eine Expedition, solange die dritte Stadt
fehlt. Forschung priorisiert Signal. Die Rohdaten führen die tatsächlichen
Modi je Reich. Vier Stichproben wurden mit identischen Ergebnissen wiederholt.

Die Standardprofile erzeugten 221 Diplomatieaktionen, die Kontrolle 230.
Es gab keine negativen Goldbestände zum Zugende. Die Strategieauswahl enthält
keinen offensiven Kriegsplan und keine gezielte Wunderstrategie. Zwei Seeds
und wiederverwendete Karten begrenzen die Übertragbarkeit. Die ältere
EXPAND-Reihe ist wegen der veränderten Profile keine direkte Vergleichsgruppe.

## Belastungsläufe

Drei weitere Läufe mit Seed 19 und Reichskosten verwenden je 240 vollständige
Runden. Nur im jeweiligen Prozess sind Signal- und Kultursieg ausgesetzt und
das Remislimit auf 240 gesetzt. Die reguläre Engine behält 60 Runden.
Die ersten drei JSONL-Zeilen sind als stress markiert und zählen in keine
Siegquote. JSON-Rundreisen in Runde 50, 100, 150, 200 und 240 prüfen die
Serialisierbarkeit ohne NaN. Die Krise wird je Stadt gezählt.

| Größe | Züge | Städte am Ende | Krisen | Erste Signal-Runde |
|---|---:|---:|---:|---:|
| Klein | 960 | 13 | 206 | 16 |
| Mittel | 960 | 13 | 261 | 15 |
| Groß | 960 | 13 | 250 | 19 |

Kein Bankrott in den Belastungsläufen. Der separate Test
`tests/test_trade_diplomacy.py` startet gezielt im Defizit und prüft
zwei parallele Ausbrüche, Vertragsende, vier Ladevorgänge sowie die
Wiederherstellung der Zahlungsfähigkeit. `audit.verify()` bestätigt 48 Züge.
