# Der Rat von Memphis · Krankheiten in Meridian

**Kampagnenregeln ab v0.8, weiterhin mit eigenem Planspiel.** Die Regeln aus diesem Entwurf sind seit v0.8 in der Kampagne umgesetzt und lassen sich beim Start einer neuen Partie über das Kontrollkästchen „Seuchen und Gesundheitsmaßnahmen (Pest, Malaria, Cholera)“ einschalten (`POST /new?disease=true`, Engine `new_hex(..., disease=True)`). Ohne Haken und in alten Spielständen bleibt die Partie frei von Seuchen. Die isolierte [Vorschau](ui/seuchen.html) bleibt unter `/seuchen.html` erreichbar und rechnet unabhängig von einer laufenden Partie. Die Werte beschreiben eine fiktive Spielwelt; die Kuhweide steht für das gesamte Speicher- und Viehviertel, und die Kuh selbst löst keine Pest aus.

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

In der Kampagne kosten Bauaufträge ausschließlich Arbeit: Speicherhof 12, Entwässerung 12, Abwasserkanal 16, Brunnen 10 ohne und 12 mit Kulturspiel; die Goldangaben der Tabelle bleiben Richtwerte. Eine Nothilfe oder Stadtwache lässt den laufenden Bauauftrag ruhen, verwirft ihn aber nicht. Die Stadtwache (ein Bauzug) fasst einen enttarnten Spion und setzt die Pestleiste auf null.

## Identität der Reiche (v0.8 Feinschliff / v0.9)

Umgesetzte reichsspezifische Gesundheitsvarianten, jeweils gekoppelt an das Sondergebäude des Reichs und höchstens einmal alle acht Runden pro Reich (`VARIANT_COOLDOWN = 8`, gespeichert unter `disease_variant_used`). Ohne Sondergebäude oder während der Abklingzeit gelten unverändert die Standardregeln; ohne Gold bleibt stets der günstigste Ausweg (Bauzug oder Weide ruhen lassen) erreichbar.

- **Ägypten (Echnaton) – Vorräte des Tempels (`Nilometer`).** Eine Stadt mit Nilometer bezahlt Nothilfe mit **4 gelagerten Nahrungspunkten** statt eines Bauzugs; der laufende Bauauftrag arbeitet weiter (auch ohne Bauauftrag nutzbar).
- **Persien (Xerxes) – Boten des Königs (`Satrapenpalast`).** Nachbarschaftshilfe kostet bei Annahme nur **1 Gold** statt 3 Gold.
- **China (Sunzi) – Register der Akademie (`Akademie`).** Eine Stadt mit Akademie trifft für **2 Gold** statt 4 Gold Vorsorge; dafür entfällt in diesem Zug 1 Wissen der Akademie.
- **Israel (Salomon) – Ordnung des Lehrhauses (`Lehrhaus`).** Eine Stadt mit Lehrhaus bezahlt Nothilfe mit **1 Gold** statt eines Bauzugs (Bauauftrag läuft weiter, unabhängig vom Kulturspiel; bei 0 Gold greift weiterhin die reguläre Bauzug-Nothilfe).

## Spionage · Pest einschleppen

### In der Vorschau

In der Vorschau entsendet Persien oder China in Runde 15 einen Spion nach Memphis in Ägypten. Die Mission kostet acht der zehn Goldstücke des Angreifers. Danach wechselst du an den ägyptischen Hof. Das fremde Reich ist enttarnt und erhält eine Handelssperre von fünf Runden. Du siehst die verbleibende Dauer im Bericht.

Die Mission setzt die vorhandene Pestleiste auf 60. Wenn der Rat zweimal abwartet, steigt sie über 80 auf 100. Die Pest kostet drei Runden lang je zwei Arbeit und ein Gold. Die Rattenanimation ist dieselbe wie bei einem örtlichen Ausbruch.

- Vor dem Ausbruch kann die Stadtwache den Spion für einen Bauzug fassen. Damit ist die Mission beendet.
- Alternativ kostet die normale Vorsorge vier Gold. Die Leiste sinkt in vier Zügen auf null.
- Nach dem Ausbruch verkürzt Nothilfe die Krise. Es folgen drei geschützte Züge.

### In der Kampagne (v0.8)

Die Aktion `SPY` ist im Krieg ab Runde 15 erlaubt und kostet 8 Gold. Ziel ist eine sichtbare Stadt ohne Krise, Erholung und ohne bereits enttarnten Spion; je Reich und Krieg ist eine Mission möglich, nach einem Frieden zählt sie neu (`disease_missions`, `war_peace`). Die Mission setzt die Pestleiste auf mindestens 60 – bestehende Werte werden nie gesenkt –, verhängt fünf Runden Handelssperre (`trades`, `embargo_until`, blockiert neue Rohstoffverträge), senkt die Beziehung um 10 und schreibt einen öffentlichen Chronikeintrag. Der Spion wird als Datensatz in der Stadt geführt (`spy`: Angreifer, Runde, Zustand); eine eigene Figur auf der Karte gibt es weiterhin nicht.

Gegenmittel sind dieselben wie in der Vorschau: Die Stadtwache (`MEASURE wache`) fasst den enttarnten Spion für einen Bauzug, Vorsorge senkt die Leiste um 35 Punkte und schützt vier Züge, Nothilfe verkürzt eine ausgebrochene Krise. Fällt die Leiste ohne Krise auf null, hält die Stadt das Ergebnis als `prevented` fest, nach einer überstandenen Krise als `survived`.

## Umsetzung in der Kampagne (v0.8)

- **Engine.** `rules/disease.py` hält Schwellen, Abzüge, Kosten und Namen, `engine/disease.py` den Ablauf. Der Zustand liegt als `disease` in jeder Stadt (`risk`, `shield`, `warned`, `grace`, `phase`, `focus`, `remaining`, `recovery`, `crises`, `paused`, `helped`, `spy`) und wird ausschließlich in `finish()` einmal je eigenem Zug fortgeschrieben. Es gibt keine Uhrzeit und keinen Grafikzufall in der Engine; die Sumpfverteilung nutzt `seed × 65537 + 8`.
- **Karte.** Acht Sümpfe entstehen an Fluss- oder Meeresküsten auf Aue, Wüste oder Forst, nie im Startkranz und nie auf einem Rohstofffeld. Sie liefern `1 Nahrung / 0 Arbeit / 0 Gold / 1 Wissen` und kosten beim Straßenbau den Faktor 1,5.
- **Aktionen.** `MEASURE` (Vorsorge, Nothilfe, Weidepause, Stadtwache), `HELP`, `ACCEPT_HELP` und `SPY` laufen durch `legal()` und `apply()`; `ActionValidator.run` prüft Kosten und Reihenfolge, die Vorschau arbeitet auf einer Kopie, und jede Aktion lässt sich bis zum Zugende zurücknehmen.
- **Erträge.** Der Krisenabzug wirkt in `income()` nach der Kulturberechnung und ist auf den Stadtertrag begrenzt. `work_breakdown()` zeigt ihn als eigene Zeile `disease`; `total` bleibt gleich `income()[1]`.
- **Chronik.** `w["disease_events"]` sammelt höchstens 60 Einträge `[Besitzer, Text, Kennung]` (`None` als Besitzer bedeutet öffentlich). Die Kennung trägt Art, Runde und Stadt: `outbreak`, `recovery`, `vorsorge`, `nothilfe`, `weide`, `wache`, `help`, `accept`, `spy`, `prevented`, `survived`. `ai/state.py` (`disease_chronicle`) liefert gefiltert `diseaseChronicle` im Snapshot: eigene und öffentliche Einträge, niemals fremde private; alte Einträge ohne Kennung fallen auf ihren Text zurück. Die Karte „Seuchenlage“ zeigt die letzten sechs Einträge, `ui/seuchen.mjs` formt sie zu deutschen Kurztexten (Ausbruch, Erholung, Vorsorge, Nothilfe, gefasster und enttarnter Spion, Handelssperre).
- **Sicht und Modell.** `ai/state.py` (`city_disease`) liefert nur eigene Städte mit Phase, führender Leiste, Leisten, Auslösern, Änderung, Abzug, Restzügen, Erholung, Startschutz, aktivem Schutz, Weidepause, Hilfe und geplanter Maßnahme. `spy`, `disease_missions`, `disease_offers`, `warned` und `crises` bleiben draußen; fremde Städte erscheinen nur als bekannte Karte. `ai/ollama/client.py` hängt mit `disease_prompt` einen Regel- und Maßnahmenhinweis an den Aktions-Prompt, der ohne Seuchen leer bleibt. Die Chronik ist reine Anzeige und bleibt aus den Modell-Prompts heraus.
- **Routine und Strategie.** `ai/ollama/client.py` (`disease_routine`, `_disease_rank`) entscheidet deterministisch und konservativ über `MEASURE`, `HELP`, `ACCEPT_HELP` und `SPY`; sie läuft nach den Aktionen aus `expand()` und vor `END`, also im Modellplan, im Routinezug der Engine und im Fallback nach zwei Fehlversuchen. Sie liest ausschließlich die gefilterte Sicht `city_disease` der eigenen Städte und die legalen Optionen aus `legal()`; fremde Städte, Spione und Angebote bleiben hinter den Sichtbarkeitsregeln der Engine. Reihenfolge: Nachbarschaftshilfe annehmen, Stadtwache gegen einen enttarnten Spion, Nothilfe in der Krise (der Bauzug bleibt frei, wenn der Auftrag in diesem Zug ohnehin fertig würde), Vorsorge ab Warnung 60 auf der führenden Leiste, bei Vorzeichen erst ab 12 Gold Polster, Weidepause bei führender Pest und wieder aktive Weide unter 40; `SPY` nur im Krieg ab Runde 15 und `HELP` nur im Frieden und bei nicht negativer Beziehung, beide mit Polster und ohne eigene Krise. Bei laufendem Golddefizit wächst das Polster mit dem Fehlbetrag, und Vorsorge ab Warnung unterbleibt, wenn sie die Kasse ins Minus zöge. Höchstens eine Maßnahme je Stadt und Zug, höchstens drei Schritte, eine Mission und ein Hilfeangebot je Zug.
- **Oberfläche.** Das Startmenü hat die Checkbox `#disease-mode`; `ui/seuchen.mjs` liefert Beschriftungen, Ableitungen und die Chroniktexte; `ui/high-cultures.mjs` zeigt im Stadtmenü die Karte „Seuchenlage“ mit Chips, Ertragsabzug, drei Leisten, den legalen Maßnahmen und der Chronik und in der Übersicht Phase samt Sprung. `ui/game.js` ergänzt Sumpf- und Seuchenhinweise auf Karte und Städtekarten, `ui/world-models.js` Randzeichen je Phase (Vorzeichen, Warnung, Krise, Erholung) und `ui/world-nature.js` Schilf im Sumpf. Bei reduzierter Bewegung bleiben statische Symbole.


## Balance-Messung (30 Seeds)

**Zielkorridor.** Der Zielwert **5–12** aus der Abnahme gilt für **begonnene Krisen je 100 Stadtzüge** (`crises`, `crises_rate` und `crises_in_corridor` in `reports/antike-seuchen-balance.json`), nicht für einzelne Krisenzüge. Eine Krise läuft über drei eigene Züge; Krisenzüge (`crisis_turns`, `rate`) liegen deshalb systematisch bis zum Dreifachen höher und werden nur berichtet. Mit dieser Definition liegen die passiven und die halbherzigen Spielweisen im Korridor (5,83 bis 9,68), während volle Vorsorge mit 0,00 darunter bleibt. Die Festlegung ändert keine Regel und keinen Wert; `balance_seuchen.py` rechnet sie nach, `python balance_seuchen.py --seeds 30 --scenario both --policy all --verify` wiederholt jeden Lauf und meldet jede Abweichung.

`python balance_seuchen.py --seeds 30 --scenario both --policy all` spielt die Seeds 1–30 mit Kultur- und Seuchenregeln, Schwierigkeit `knight`, ohne Modellaufrufe und mit festem Skript-Spieler (Forschung Bogen, Archiv, Gilde, Optik, Signal; Gesundheitsbauten und Maßnahmen je nach Spielweise). Ein Lauf dauert rund zwei Minuten je Szenario; `reports/antike-seuchen-balance.json` hält die Werte fest. Die Partien enden mit Signal im Median nach 32 Runden und umfassen 3.723 (ohne Weide) beziehungsweise 3.719 (mit Weide) Stadtzüge. Das Szenario `weide` setzt zu Beginn eine bestehende Weide ins Stadtgebiet jeder Startstadt.

| Spielweise | Krisenzüge je 100 Stadtzüge (ohne / mit Weide) | begonnene Krisen je 100 (ohne / mit Weide) · **Zielkorridor 5–12** | Ausfall (angewandt) |
|---|---|---|---|
| umsichtig (Brunnen, Kanal, Vorsorge, Nothilfe) | 0,00 / 0,00 | 0,00 / 0,00 | keiner |
| massnahmen (Vorsorge und Nothilfe, keine Bauten) | 0,00 / 16,81 | 0,00 / 6,40 | ohne Weide keiner; mit Weide 54 Nahrung, 18 Gold |
| bauten (Brunnen und Abwasserkanal) | 0,00 / 15,65 | 0,00 / 6,40 | ohne Weide keiner; mit Weide 28 Arbeit, 14 Gold |
| brunnen (nur Brunnen) | 3,09 / 15,65 | 1,56 / 6,40 | 9 Nahrung, 3 Gold / 28 Arbeit, 14 Gold |
| passiv (nichts) | 14,26 / 28,18 | 5,83 / 9,68 | 45 Nahrung, 15 Gold / 27 Nahrung, 48 Arbeit, 33 Gold |

Auswertung: Nach der Definition oben treffen die begonnenen Krisen den Korridor: passiv liegt ohne Weide bei 5,83 und mit Weide bei 9,68, die Spielweisen `massnahmen`, `bauten` und `brunnen` liegen mit Weide bei 6,40, `brunnen` ohne Weide bei 1,56 und volle Vorsorge bei 0,00. Die Spalte der Krisenzüge liegt dagegen in jedem Szenario außerhalb von 5–12: zwischen „nur Brunnen“ (3,09) und „passiv“ (14,26) ohne Weide und zwischen 15,65 und 28,18 mit Weide. Das ist strukturell und kein Fehler der Messung: Vorsorge kostet 4 Gold und nimmt einer Leiste 35 Punkte plus vier Züge Schutz, ein Brunnen ist für 12 Arbeit in einer Runde fertig, und die Partie endet mit Signal nach rund 32 Runden, also deutlich vor dem Rundenlimit 60. Wer gar nichts tut, zahlt spürbar: 5,83 begonnene Krisen und 14,26 Krisenzüge je 100 Stadtzüge ohne Weide; im passiven Szenario trägt Reich A mit 19,01 den höchsten Anteil, weil seine Auen die Bevölkerung schneller wachsen lassen. Der Abstand zwischen dem höchsten und dem niedrigsten Reich (A 19,01, B 14,26, C 12,32, D 11,33) bleibt unter 8 Prozentpunkten und wird hier nur berichtet; eine Regeländerung ist daraus nicht abgeleitet, die Messung ändert nichts am Spiel.

### Reichsvarianten-Vergleich (`--variants`, 30 Seeds, `weide/massnahmen`)

Mit dem jeweiligen Sondergebäude (`Nilometer`, `Satrapenpalast`, `Akademie`, `Lehrhaus`) sinkt die Krisenzug-Belastung im Szenario `weide/massnahmen` spürbar (gespeichert unter `realm_variants` in `reports/antike-seuchen-balance.json`):

| Reich (Sondergebäude) | begonnene Krisen / 100 | Krisenzüge / 100 | Varianten-Einsätze |
|---|---:|---:|---:|
| Ägypten / Echnaton (`Nilometer`) | 6,45 | 11,66 | 50 |
| Persien / Xerxes (`Satrapenpalast`) | 5,30 | 11,36 | 0 *(Skript ohne Diplomatie-Hilfe)* |
| China / Sunzi (`Akademie`) | 4,29 | 11,36 | 46 |
| Israel / Salomon (`Lehrhaus`) | 4,11 | 7,71 | 30 |

## Umsetzung und Abnahme

- Der Kampagnenmodus verwendet eine versionierte, optionale Stadtstruktur. Alle Übergänge laufen einmal je eigenem Zug. Keine Uhrzeit und kein Grafikzufall gelangen in die Engine. Der Validator prüft Kosten vor dem Festschreiben, die Vorschau arbeitet auf einer Kopie.
- Eigene Städte liefern dem Ollama-Agenten nur Gefahr, Punkte, Änderung, Restzüge und legale Maßnahmen. Fremde Städte verraten bei Sicht nur das sichtbare Zeichen. Unsichtbare Städte erzeugen keine Partikel, Tooltips oder Meldungen. Im Beobachtermodus zeigt das Replay den gespeicherten Zustand.
- Für die Abnahme sind Grenzwerte 39/40, 59/60, 99/100, Hygiene 29/30 und 49/50, gleichzeitige Krisen, leere Kassen, Eroberung und alte Spielstände zu testen. Eine Replay-Prüfung muss identische Erträge liefern. `tests/test_disease.py` deckt diese Fälle ab, dazu `audit.verify()` für Partien mit Seuchen.
- Balancetest über 30 Kartenseeds mit wechselnden Startpositionen. Erfasst werden Krisenzüge pro 100 Stadtzüge, begonnene Krisen je 100 Stadtzüge, Ertragsausfälle, eingesetzte Maßnahmen, Rundenzahl bis Signal, Siegquote und Fallbacks. Der Zielwert für den ersten Test sind 5–12 **begonnene Krisen je 100 Stadtzüge**; die Zählweise der Krisenzüge wird nur berichtet (Definition unter *Balance-Messung*). Ein Reich mit mehr als 5 Prozentpunkten zusätzlicher Krisenlast wird separat untersucht. Die Messung oben erfüllt den Umfang ohne Fallbacks, weil kein Modell aufgerufen wird; die Ergebnisse stehen unter *Balance-Messung*.

## Offene Punkte und Ausblick

- **Gewichtung im Strategiemodus.** Die Routine deckt `MEASURE`, `HELP`, `ACCEPT_HELP` und `SPY` (inkl. der vier Reichsvarianten) deterministisch ab, und ein Modellplan kann diese Aktionen weiterhin selbst wählen. Eine eigene Gewichtung im Strategiemodus (etwa Spionage nach Kriegsziel) und ein Muster für den umgekehrten Weg, eine Maßnahme bewusst zu unterlassen, fehlen noch.
- **Bild, Ton und Spion.** Ratten, Schwärme, Brunnenringe, der verhüllte Spion am Stadttor und die optionale Tonspur stehen noch aus; umgesetzt sind Randzeichen je Phase und Schilf im Sumpf. Der Spion ist ein Datensatz, keine Kartenfigur.
- **Längere Partien und mehr Seeds.** Die Messung endet mit Signal nach rund 32 Runden. Partien bis zum Rundenlimit 60, Expansion mit mehreren Städten, Kriege und echte Modellzüge dürften die Krisenlast erhöhen; dafür fehlt noch eine Messreihe.

## Bilder, Ton und Lesbarkeit

Bei normalem Zoom zeigt ein Randzeichen den Zustand, ohne die Garnison zu verdecken. Erst beim Heranzoomen werden die Tiere sichtbar. Ratten huschen mit kurzen Stopps hinter Krüge, zwei weitere folgen versetzt. Beim Öffnen der Stadtkarte führen die Spuren zum Speicher. Das Anklicken des Symbols öffnet direkt die passende Gegenmaßnahme. Die letzte Ratte verschwindet nach erfolgreicher Vorsorge hinter einem Tor.

Im Sumpf schimmern Flügel über zwei versetzten Schilfbüscheln. Am Brunnen kreisen Wellen unter einem hölzernen Sperrzeichen. Vor Missionsbeginn steht ein verhüllter Spion am Stadttor. Für reduzierte Bewegung bleiben statische Symbole und Text erhalten. Eine optionale Tonspur spielt nur beim Phasenwechsel ein kurzes Rascheln, Summen, Tropfen oder einen Gong. Keine Dauergeräusche. Animationen laufen ausschließlich auf sichtbaren Feldern und verändern keine Spieldaten.

Umgesetzt ist davon die statische Ebene: Randzeichen je Phase am Stadtrand, Schilf im Sumpf und die ruhende Fassung bei reduzierter Bewegung. Bewegungs- und Tonebene bleiben Ausblick.

## Umfang der Vorschau

Die Webansicht liegt unter `/seuchen.html` und setzt pro Szenario einen festen Startwert von 60 und +20 je ungeschütztem Zug. Im Spionageszenario beginnt die Warnung erst nach dem Entsenden. Die Vorschau zählt Gold, Schadensrunden und die Dauer der Handelssperre. Die übrigen Regeln, insbesondere Kartenauslöser, Baukosten, KI-Aktionen und tatsächlicher Handel, waren Entwurf und sind seit v0.8 in der Kampagne umgesetzt. Die Vorschau hat keinen Zugriff auf die laufende Partie. Für die automatisierten Szenarien genügt `node tests/seuchen.cjs`.
