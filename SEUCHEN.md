# Der Rat von Memphis · Krankheiten in Meridian

**Spielentwurf für die Kampagne.** Die isolierte [Vorschau](ui/seuchen.html) ist bereits spielbar. Die folgenden Werte sind vorläufige Regeln für eine Partie mit 60 Runden. Sie beschreiben eine fiktive Spielwelt. Die Kuhweide steht für das gesamte Speicher- und Viehviertel. Die Kuh selbst löst keine Pest aus.

## Die erste Entscheidung

Memphis braucht Nahrung. Die fruchtbare Weide am Stadtrand liefert zwei zusätzliche Nahrung je Runde. Der Bauplatz neben dem Speicher würde die Stadt besonders schnell wachsen lassen. Doch am Markt huschen bereits Ratten zwischen die Krüge. Der Rat kann vier Gold für Vorsorge einsetzen, eine Siedlerproduktion verschieben oder die Krise riskieren. Wer früh handelt, rettet Erträge. Wer abwartet, behält das Gold für sein Heer.

## Drei unterschiedliche Gefahren

Jede Stadt führt drei getrennte, sichtbare Leisten von 0 bis 100. Pro eigenem Zug werden nur kontrollierte Felder bis Hexdistanz eins berücksichtigt. Ortsmerkmale sind Auflagen auf vorhandenen Geländefeldern. Sie ändern weder die Wege noch die Grundkarte. Mehrere gleiche Merkmale zählen einmal.

| Leiste | Auslöser pro Runde | Vorzeichen auf der Karte | Abzug pro Krisenrunde |
|---|---|---|---|
| Pest | +10 für eine aktive Viehweide, weitere +10 bei einer Weide und Bevölkerung ab 3 | Eine Ratte, später ein ganzer Trupp zwischen den Marktständen | 2 Arbeit, 1 Gold |
| Malaria | +10 für ein Sumpffeld im Stadtgebiet, weitere +10 in der Regenzeit | Schilf bewegt sich, kleine bernsteinfarbene Schwärme über dem Wasser | 2 Arbeit, 1 Wissen |
| Cholera | +10 bei Hygiene unter 50, insgesamt +20 unter 30 | Brunnen wird trüb, Wellenringe, dann gekreuzte Balken | 3 Nahrung, 1 Gold |

Ein Sumpf liefert +1 Nahrung und +1 Wissen. Die Regenzeit umfasst die Runden 5–8 jedes Achterzyklus. Hygiene = 80 − 10 × Bevölkerung + 25 für einen Brunnen + 20 für einen Abwasserkanal, begrenzt auf 0–100. Die Vorschau zeigt stets die Berechnung, auch für den nächsten Bevölkerungsanstieg. Ohne Auslöser sinkt die entsprechende Leiste um 10 pro Runde. Eine Stadt mit vier Einwohnern ohne Brunnen hat 40 Hygiene und erhält 10 Cholerapunkte je Runde. Ein Brunnen hebt sie auf 65.

## Ablauf und Grenzen

1. **Ruhe bei 0–39.** Keine Verluste. Die Gründungsansicht zeigt bekannte Risiken. Neue Städte beginnen bei null und erhalten zwei geschützte eigene Züge.
2. **Vorzeichen bei 40–59.** Ein Symbol erscheint am Stadtrand. Der Tooltip nennt Ursache, Veränderung und voraussichtliche Zeit bis zur Krise.
3. **Warnung bei 60–99.** Der Rat bietet eine Aktion an. Die Spielerin kann sie zurücknehmen, bis der Zug endet. Ab 60 bleiben bei +20 noch zwei Entscheidungen einschließlich des aktuellen Zugs.
4. **Krise bei 100.** Erst der nächste eigene Zug kostet Erträge. Die Krise dauert drei eigene Züge. Abzüge gelten für den laufenden Stadtertrag, mindestens null je Ressource. Gespeichertes Gold und abgeschlossene Forschung bleiben erhalten. Es gibt keinen automatischen Bevölkerungsverlust.
5. **Erholung.** Die betroffene Leiste fällt auf null. Drei eigene Züge lang ruhen alle Leisten. Eine weiße Fahne und zwei aufsteigende Vögel zeigen die Erholung.

Je Stadt ist nur eine Krise aktiv. Andere Leisten pausieren bei höchstens 80. Bei Gleichstand entscheidet die längste Warnzeit, danach die feste Reihenfolge Pest, Malaria, Cholera. Eine Eroberung übernimmt den Stadtzustand. Beim Übergang zwischen Reichen gibt es keinen zusätzlichen Krankheitsschritt. Alte Spielstände bleiben vollständig ohne Seuchen. Neue Partien können sie vor dem Start abschalten.

## Was kostet eine Entscheidung?

| Maßnahme | Kosten | Wirkung |
|---|---|---|
| Speicher sichern, Schilfgürtel pflegen oder Brunnen instand setzen | 4 Gold | Sofort −35 auf der gewählten Leiste. Vier eigene Züge einschließlich dieses Zugs gilt −10 statt Zuwachs. |
| Nothilfe | 1 städtischer Bauzug | Aktueller Krisenschaden bleibt, ein weiterer Krisenzug entfällt. Der Bauauftrag bleibt erhalten. Bei nur einem Restzug ist die Aktion ausgeblendet. |
| Weide ruhen lassen | Verzicht auf den Weidebonus | Entfernt den lokalen Auslöser bis zur Reaktivierung. |
| Speicherhof | 12 Arbeit, 3 Gold | Senkt den Weidebeitrag um 10. |
| Entwässerung | 12 Arbeit, 3 Gold | Senkt den Sumpfbeitrag um 10, kostet dauerhaft den zusätzlichen Nahrungspunkt des Sumpfs. |
| Brunnen / Abwasserkanal | 10 Arbeit und 2 Gold / 16 Arbeit und 4 Gold | +25 / +20 Hygiene. Kanal setzt Brunnen voraus. |
| Nachbarschaftshilfe | 3 Gold des Helfers | Der Empfänger bekommt eine kostenlose Nothilfe ohne Baupause. Höchstens einmal pro Krise und nur nach Annahme. |

Bauten belegen den normalen Produktionsplatz. Abgeschlossene Bauten wirken ab dem Folgezug. Eine Stadt kann nur eine aktive Gesundheitsmaßnahme pro Zug durchführen. Ist ein Beitrag durch Ausbau null, gilt der normale Rückgang. Der günstigste Ausweg muss auch für ein Reich ohne Gold erreichbar sein.

## Identität der Reiche

Optionale Varianten für den Balancetest, jeweils höchstens einmal je acht Runden im gesamten Reich.

- **Ägypten – Vorräte des Tempels.** Eine Stadt mit Nilometer bezahlt Nothilfe mit vier gelagerten Nahrungspunkten und produziert weiter.
- **Persien – Boten des Königs.** Bei einem Satrapenpalast kostet Nachbarschaftshilfe nur ein Gold. Das Reich kann eine verbündete Stadt unterstützen.
- **China – Register der Akademie.** Eine Stadt mit Akademie kann für zwei Gold Vorsorge treffen. Dafür entfällt ihr Akademiebonus in diesem Zug.

Die erste Testserie läuft ohne Sonderboni, die zweite mit ihnen. Die Profile entscheiden über Ollama selbst, welche legalen Angebote sie nutzen.

## Optionaler Konfliktmodus · Das Aschensiegel

Die Biowaffenrolle übernimmt ein vollständig erfundener Fluch. Keine reale Krankheit ist als Angriffsoption wählbar. Das Siegel hat eine eigene violette Anzeige und keine Wechselwirkung mit den drei natürlichen Leisten. Im normalen Spiel ist diese Option aus.

- Nur im Krieg, ab Runde 15 und einmal pro Reich und Partie. Der Rat zahlt 8 Gold und gibt den Forschungszuwachs dieses Zugs auf. Ziel ist eine sichtbare gegnerische Stadt, niemals die letzte Stadt eines Reichs. Städte in Krise oder Erholung sind geschützt.
- Das Ziel sieht sofort den Urheber und das Siegel mit 60 Punkten. Nach zwei unbeantworteten eigenen Zügen zu je +20 beginnt eine zweizügige Störung mit −2 Arbeit je Zug. Die natürlichen Leisten ruhen während des Siegels.
- Der Verteidiger kann für vier Gold das Siegel endgültig brechen oder einen Bauzug für eine kostenlose Bannwache opfern. Frieden löst das Siegel auf. Es springt nie auf andere Städte über.
- Die Anwendung erscheint öffentlich in der Chronik. Für fünf Runden kann der Angreifer keinen neuen Handel anbieten. Der Gegner erhält nach Ende drei geschützte Züge. In der Vorschau wird nur die Verteidigung gezeigt. Schutz senkt hier wie in den anderen Beispielen zunächst den Testwert.

## Bilder, Ton und Lesbarkeit

Bei normalem Zoom zeigt ein Randzeichen den Zustand, ohne die Garnison zu verdecken. Erst beim Heranzoomen werden die Tiere sichtbar. Ratten huschen mit kurzen Stopps hinter Krüge, zwei weitere folgen versetzt. Beim Öffnen der Stadtkarte führen die Spuren zum Speicher. Das Anklicken des Symbols öffnet direkt die passende Gegenmaßnahme. Die letzte Ratte verschwindet nach erfolgreicher Vorsorge hinter einem Tor.

Im Sumpf schimmern Flügel über zwei versetzten Schilfbüscheln. Am Brunnen kreisen Wellen unter einem hölzernen Sperrzeichen. Das Aschensiegel pulsiert wie ein violetter Siegelring. Für reduzierte Bewegung bleiben statische Symbole und Text erhalten. Eine optionale Tonspur spielt nur beim Phasenwechsel ein kurzes Rascheln, Summen, Tropfen oder einen Gong. Keine Dauergeräusche. Animationen laufen ausschließlich auf sichtbaren Feldern und verändern keine Spieldaten.

## Umsetzung und Abnahme

- Der spätere Kampagnenmodus verwendet eine versionierte, optionale Stadtstruktur. Alle Übergänge laufen einmal je eigenem Zug. Keine Uhrzeit und kein Grafikzufall gelangen in die Engine. Der Validator prüft Kosten vor dem Festschreiben, die Vorschau arbeitet auf einer Kopie.
- Eigene Städte liefern dem Ollama-Agenten nur Gefahr, Punkte, Änderung, Restzüge und legale Maßnahmen. Fremde Städte verraten bei Sicht nur das sichtbare Zeichen. Unsichtbare Städte erzeugen keine Partikel, Tooltips oder Meldungen. Im Beobachtermodus zeigt das Replay den gespeicherten Zustand.
- Für die Abnahme sind Grenzwerte 39/40, 59/60, 99/100, Hygiene 29/30 und 49/50, gleichzeitige Krisen, leere Kassen, Eroberung und alte Spielstände zu testen. Eine Replay-Prüfung muss identische Erträge liefern.
- Balancetest über 30 Kartenseeds mit wechselnden Startpositionen. Erfasst werden Krisenzüge pro 100 Stadtzüge, Ertragsausfälle, eingesetzte Maßnahmen, Rundenzahl bis Signal, Siegquote und Fallbacks. Zielwert für den ersten Test sind 5–12 Krisenzüge pro 100 Stadtzüge. Ein Reich mit mehr als 5 Prozentpunkten zusätzlicher Krisenlast wird separat untersucht.

## Umfang der Vorschau

Die Webansicht setzt pro Szenario einen festen Startwert von 60 und +20 je ungeschütztem Zug. Sie simuliert nur Warnung, Krise, Erholung, Vorsorge, Hilfe und Gold. Die übrigen Regeln, insbesondere Kartenauslöser, Baukosten, KI-Aktionen und Angreifer, sind Entwurf. Die Vorschau hat keinen Zugriff auf die laufende Partie. Für die automatisierten Szenarien genügt `node tests/seuchen.cjs`.
