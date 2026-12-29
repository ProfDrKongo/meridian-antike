# Meridian · Antike v0.7 – Aufstieg der Hochkulturen

## Städte, Kultur und Herrschaft

Neue Partien starten mit den zusätzlichen Regeln. Ältere Spielstände behalten ihre gespeicherten Versionen. Das Stadtmenü berechnet Erträge nach dem aktuellen Zustand. Zeitangaben zur Warteschlange nehmen gleichbleibende Produktion an. Ein aktiver Auftrag und vier vorgemerkte Aufträge speichern ihre Arbeit getrennt. Nur Beschleunigen kostet Gold. Vorziehen verschiebt die übrigen Positionen. Abbruch und ein verlorenes Wunder-Rennen verwerfen die jeweilige Arbeit. Wenn kein Aufstellungsfeld frei ist, bleibt eine ausgebildete Einheit im aktiven Auftrag.

### Stadtleben

Ab 1, 2, 3, 5, 7 und 9 Einwohnern heißen die Stufen Siedlung, Dorf, Kleinstadt, Stadt, Großstadt und Metropole. Die Nahrungsschwelle zum Aufstieg beträgt weiterhin das Zwölffache der Bevölkerung. Vom Nahrungsertrag gehen die Einwohner über zwei und die Einwohner oberhalb der Versorgungskapazität ab. Gesundheit liefert bis zu drei Wachstumspunkte. Negative Stabilität halbiert den positiven Rest. Die Bevölkerung schrumpft auch bei Stillstand nicht.

Die Grundkapazität beträgt vier. Kornspeicher und Aquädukt bringen je zwei Plätze. Die weiteren Gebäude nennt der Baukatalog. Gesundheit entsteht durch erschlossene lokale Nahrung, Wasserbauten und medizinische Versorgung. In Partien mit Seuchen (v0.8) bildet derselbe Wert die Grundlage der Hygiene.

Zufriedenheit berücksichtigt Nahrung, Luxus, öffentliche Einrichtungen, Schutz, Kultur ab 40 Punkten, Feste, Regierung, Blüte und merkantilistische Besteuerung. Je vier Kriegsrunden geht ein Punkt verloren, höchstens drei. Überlastung kostet ebenfalls höchstens drei Punkte. Stabilität ergänzt Regierung, Einrichtungen und Spezialisten. Unter null entfällt je fehlendem Punkt eine Arbeit, maximal die Hälfte. Ab −4 fällt jede dritte Runde die Hälfte aus. Versorgung ausbauen, Feste feiern oder Friedensangebote nutzen.

Ab zwei Einwohnern entsteht pro Einwohnerpaar ein Spezialistenplatz. Tempel und Schreibschule schaffen je einen weiteren Platz. Höchstens sieben Personen und stets weniger als die ganze Stadt können gleichzeitig spezialisiert sein. Jede Zuweisung kostet eine Nahrung pro Runde. Gelehrte bringen 3 Wissen, Händler 4 Gold, Handwerker 2 Arbeit und 1 Gold, Schreiber 1 Wissen und 2 Kultur, Baumeister 3 Arbeit, Heiler 2 Gesundheit und 1 Zufriedenheit, Ritualdiener 3 Kultur und 1 Stabilität.

### Kultur und Monumente

Jede Stadt erzeugt eine Kultur pro Runde und eine weitere je vier Einwohner. Gebäude und Spezialisten erhöhen sie. Lokale Wunder liefern je zwei zusätzliche Punkte. Bei 20, 45, 80, 125, 180 und 250 Kultur wächst die Grenze um ein freies, anliegendes Landfeld, sofern vorhanden. Die nächste Entfernung zum Zentrum und danach die kleinere Feldnummer entscheiden, maximal bis Distanz drei. Frühere Ansprüche und die Stadtkerne bleiben geschützt. Nur militärische Eroberung wechselt den Stadtbesitzer. Der Palast erfordert 30 lokale Kultur.

Regionale Traditionen haben gleichwertige Regeln. Ein Heiligtum oder Festplatz ermöglicht ein dreiründiges Fest für fünf Gold. Es bringt jede Runde 3 Kultur und 2 Zufriedenheit. Ein Tempel stärkt die Stabilität während des Festes um eins. Mit Heiligtum verbessert die Einladung die Beziehung zu bekannten friedlichen Reichen um eins. Alle 50 Kultur und pro Weltwunder steigt das Prestige. Ein neuer Höchststand fördert den friedlichen Austausch.

Alle 13 Wunder sind als kulturell inspirierte Bauvorhaben allen Reichen zugänglich, jeweils weltweit einmal. Die acht besonderen 3D-Modelle umfassen die bestehenden Großen Pyramiden, die Apadana und die Große Mauer sowie fünf Ergänzungen. Diese fünf benötigen jeweils 25 lokale Kultur, eine Technik und ein Vorläufergebäude. Ihre Boni gelten im ganzen Reich.

| Wunder | Arbeit | Technik und Gebäude | Bonus |
|---|---:|---|---|
| Tempel von Karnak | 60 | Maurer, Tempel | 3 Kultur und 1 Zufriedenheit |
| Königlicher Garten | 54 | Gilde, Brunnen | 2 Nahrung und 2 Gesundheit |
| Kaiserliches Observatorium | 64 | Optik, Bibliothek | 3 Wissen und 1 Kultur |
| Tempel von Jerusalem | 62 | Archiv, Tempel | 4 Kultur und 2 Stabilität |
| Monumentales Wasserwerk | 58 | Maurer, Zisterne | 4 Versorgung, 2 Gesundheit und 1 Nahrung |

Die 22 neuen Gebäude kosten 12 bis 42 Arbeit und 0 bis 2 Grundunterhalt. Der passende Rohstoff beschleunigt ein neues Gebäude oder Wunder um zwei Arbeit pro Runde. Im [Katalog](rules/high_cultures.py) stehen alle Einzelwerte. Aquädukt deckt die Wasserleitung ab. Die Akademie bleibt Chinas Sondergebäude. Das Archiv ist ein Stadtbau nach der gleichnamigen Forschung.

### Regierungsformen und Sieg

Regierungswechsel binden acht Runden. Das Spiel abstrahiert historische Herrschaftsformen. Gold, Wissen, Verwaltung, Zufriedenheit und Stabilität gelten je Stadt. Heereskosten gelten einmal pro Reich bei kostenpflichtigem Militär. Der Schwierigkeitsgrad skaliert den Unterhalt.

| Modell | Gold | Wissen | Heer | Verwaltung | Zufriedenheit | Stabilität |
|---|---:|---:|---:|---:|---:|---:|
| Fürstenherrschaft | 0 | 0 | 0 | 0 | 0 | 0 |
| Erbmonarchie | +2 | −1 | −1 | +1 | −1 | +2 |
| Beamtenstaat | 0 | +2 | +1 | +1 | 0 | +1 |
| Provinzialverwaltung | +1 | −1 | +1 | −1 | −1 | +1 |
| Ratsverfassung | −1 | +1 | +2 | 0 | +2 | −1 |

Einmal pro Reich lösen 100 Kultur, vier erforschte Technologien und 30 Gold am Zugende ab der Folgerunde sechs Runden Blüte aus. Pro Stadt kommen 2 Arbeit, 1 Gold, 2 Kultur und 1 Zufriedenheit hinzu.

Bei der Partieerstellung kann ein Kultursieg aktiviert werden. Er erfordert gleichzeitig 400 Kultur, zwei Weltwunder, zwei Städte mit mindestens fünf Einwohnern und fünf Technologien. Signal und das letzte verbliebene Reich behalten Vorrang. Das Rundenlimit bleibt 60.

## Regeln der Rohstoffwirtschaft

## Rohstoffe und Betriebe

Auf neuen Hexkarten erhält jeder Startring Weizen oder Gerste, Holz und Salz. Weitere Vorkommen folgen den Geländetypen. Der getrennte Zufallsgenerator verwendet `seed × 65537 + 6`. Seltene Lebensräume werden zuerst belegt, danach erhalten freie geeignete Felder mit 30 % Wahrscheinlichkeit ein Vorkommen. Fische liegen auf begehbaren Flussfeldern. Nur aktuell sichtbare Felder zeigen Vorkommen.

Jedes Reich beginnt mit Wache, Bote und einem Bauarbeiter. Bauarbeiter kosten 8 Arbeit und benötigen keine Forschung. Han-Pioniere benötigen weiterhin Maurer. Beide bauen nur auf eigenen Feldern. Felder tragen maximal einen Betrieb und eine Straße. Beim Roden oder Trockenlegen geht das natürliche Vorkommen verloren. Eine Reparatur reaktiviert beschädigte Infrastruktur.

| Betrieb | Voraussetzung oder nutzbares Gut | Zusatzertrag pro Feld |
|---|---|---|
| Hof | Aue, Fluss oder Hügel, erschließt Weizen und Gerste | 1 Nahrung, 1 Arbeit |
| Bewässerung | Aue, Fluss oder Wüste nahe Wasser oder Kanal, erschließt Getreide | 2 Nahrung |
| Mine | Hügel, Ruinen, Salzpfanne oder Wüste, erschließt Kupfer, Zinn, Eisen, Gold und Edelsteine | 1 Arbeit, 1 Gold |
| Steinbruch | Hügel, Ruinen, Salzpfanne oder Wüste, erschließt Stein und Salz | 1 Arbeit, 1 Gold |
| Holzfällerlager | Forst mit Holz oder Zedernholz | 2 Arbeit |
| Handelsposten | begehbares Land, erschließt Salz und Weihrauch | 2 Gold |
| Weide | Rinder, Schafe oder Pferde | 1 Nahrung, 1 Arbeit |
| Fischerei | Fische | 2 Nahrung |
| Obstgarten | Datteln, Aue oder Hügel | 1 Nahrung, 1 Gold |
| Spezialbetrieb | Papyrus, Seide oder Weihrauch | 1 Arbeit, 1 Gold |
| Straße | begehbares Land | 1 Gold, mit Anschluss 2 Gold |

### Versorgung und Balance

Ein erschlossenes Vorkommen liefert einen dauerhaften Zugang. Mehrfachvorkommen erhöhen die Anzahl möglicher Exporte. Es gibt keine Lagerbestände. Die folgenden Boni gelten vor Zufriedenheits- und Politikmodifikatoren.

- Mindestens ein Nahrungsgut gibt jeder Stadt 1 Nahrung. Für die Gesundheitsanzeige zählen lokale Nahrungsversorgung und Aquädukt je einen Punkt. Seit v0.8 können Partien auf Wunsch Seuchen enthalten; die Regeln stehen unter *Seuchen und Gesundheitsmaßnahmen*.
- Passende strategische Güter geben zusammen höchstens 1 Arbeit pro laufendem Projekt. Pferde helfen Reiterei und Streitwagen, Holz Schützen, Katapulten und Kornspeichern, Stein Mauern, Aquädukten und Lehrhäusern. Kupfer, Zinn und Eisen helfen passenden militärischen Projekten. Keine Einheit hängt zwingend von einem Gut ab.
- Papyrus mit Archiv oder Kupfer und Zinn mit Maurer geben zusammen höchstens 1 Wissen. Verschiedene Luxuswaren geben bis zu 3 Zufriedenheitspunkte, mit Markt 1 Gold pro Stadt und auf jeder Straßenroute 1 Gold zusätzlich.
- Ägypten erhält je 1 Nahrung bei lokaler Bewässerung, 1 Wissen durch Papyrus mit Nilometer und 1 Arbeit für Wunder mit Stein. Persiens Städte erhalten 1 Gold mit Straße und Pferden oder Satrapenpalast, überregionale Auslandsrouten 1 Gold. China erhält 1 Arbeit aus lokalen Spezialbetrieben und 1 Gold mit Seide und Akademie. Israel erhält 1 Nahrung bei Obstgärten oder Terrassenhöfen auf Hügeln, 1 Gold mit Stein und Lehrhaus sowie 1 Gold auf Routen bis Distanz 5.

### Handelsverträge

F2 zeigt für das eigene Reich den Bestand nach Tausch, die laufende Ein- und Ausfuhr sowie die noch frei handelbare Eigenproduktion. Die Werte stammen aus `v.supply` und `v.tradeBalance`. Die Kartengröße bestimmt die Vorkommen. Ein Gut wird erst durch einen passenden Betrieb im eigenen Gebiet nutzbar.

Im Handelsberater öffnet ein Klick auf ein Reich die Verhandlung. `DEAL` bietet Ware an oder nimmt das genaue Gegenangebot an (+2 Beziehung). Der Empfänger kann auch ohne ausreichende Gegenleistung ablehnen (`REJECT_DEAL`, −1). Der Absender kann ein Angebot zurückziehen (`WITHDRAW_DEAL`, ±0). Laufende Tauschverträge sind beidseitig kündbar (`CANCEL_DEAL`, −3). Nach einer Einmalzahlung darf nur der Käufer ohne Erstattung kündigen. Rohstoffbefehle lassen sich in der Zugvorschau prüfen. Sie werden bei Zugende verbindlich.

Pro Reichspaar ist ein Angebot oder Vertrag möglich. Angebote reservieren eine heimische Quelle für zwei Runden. Nach Annahme wird ein Zugang für fünf Runden getauscht oder für einmalig 3 Gold übertragen. Gold als angebotene Ware bezeichnet das natürliche Vorkommen, Gold als Gegenleistung die Zahlung. Importe dürfen nicht erneut exportiert werden. Bei Krieg, Gebietsverlust ohne Ersatzquelle oder Ablauf endet die Lieferung. Ältere aktive Verträge haben bei Knappheit Vorrang.

## Seuchen und Gesundheitsmaßnahmen (v0.8)

Neue Partien können die Seuchenregeln einschalten: `new_hex(..., disease=True)`, in der API `POST /new?disease=true`, im Startmenü das Kontrollkästchen „Seuchen und Gesundheitsmaßnahmen (Pest, Malaria, Cholera)“. Ohne Haken und in allen älteren Spielständen bleibt alles wie bisher. Die Werte stehen in `rules/disease.py`, der Ablauf in `engine/disease.py`; eine Partie mit Seuchen trägt `disease_version=1`.

### Karte, Leisten und Auslöser

Mit Seuchen entstehen je nach Größe 6, 8 oder 17 Sumpffelder an Fluss- oder Meeresküsten auf Aue, Wüste oder Forst. Sümpfe meiden die Startkränze und überschreiben keine Rohstofffelder; sie liefern `1 Nahrung / 0 Arbeit / 0 Gold / 1 Wissen`. Jede Stadt führt drei getrennte Leisten von 0 bis 100 (Pest, Malaria, Cholera). Gezählt werden nur eigene Felder bis Hexdistanz eins; gleiche Ortsmerkmale zählen einmal, geplünderte Weiden nicht.

| Leiste | Auslöser je eigenem Zug | Abzug je Krisenzug |
|---|---|---|
| Pest | +10 für eine Weide im Stadtgebiet, weitere +10 ab drei Einwohnern, −10 je Speicherhof; eingeschleppte Pest mindestens +20 | 2 Arbeit, 1 Gold |
| Malaria | +10 für einen Sumpf im Stadtgebiet, weitere +10 in der Regenzeit (Runden 5–8 jedes Achterzyklus), −10 mit Entwässerung | 2 Arbeit, 1 Wissen |
| Cholera | +10 unter 50 Hygiene, insgesamt +20 unter 30 | 3 Nahrung, 1 Gold |

Die Hygiene ergibt sich aus `80 − 10 × Bevölkerung + 25 für einen Brunnen + 20 für einen Abwasserkanal`, begrenzt auf 0 bis 100. Ohne Auslöser sinkt eine Leiste um 10 je Zug; ein Vorsorgeschutz dreht den Anstieg in einen Rückgang von 10. Die Schwellen liegen bei 40 (Vorzeichen), 60 (Warnung) und 100 (Krise). Führend ist die höchste Leiste, bei Gleichstand die längere Warnzeit, danach die feste Reihenfolge Pest, Malaria, Cholera. Steht eine Leiste bei mindestens 80, wachsen die übrigen höchstens bis 80.

### Krise, Erholung und Erträge

Eine Krise dauert drei eigene Züge. In jedem davon kostet die führende Leiste ihren Abzug, begrenzt auf den jeweiligen Stadtertrag und nie unter null. Gespeichertes Gold, abgeschlossene Forschung und die Bevölkerung bleiben erhalten. Danach fällt die Leiste auf null und drei eigene Züge Erholung schützen alle Leisten. Neue Städte beginnen bei null mit zwei geschützten eigenen Zügen; eine Eroberung übernimmt den Stadtzustand, und der neue Besitzer schreibt ihn erst in seinem Zug fort. `income()` zieht den Krisenabzug nach der Kulturberechnung ab. `work_breakdown()` weist ihn als eigene Zeile `disease` aus; `total` bleibt gleich `income()[1]`.

### Maßnahmen, Bauten und Nachbarschaftshilfe

Je Stadt und Zug ist höchstens eine Gesundheitsmaßnahme möglich. Die Aktionen `MEASURE`, `HELP`, `ACCEPT_HELP` und `SPY` laufen durch den regulären Validator, lassen sich bis zum Zugende zurücknehmen und werden in der Vorschau auf einer Kopie geprüft.

| Aktion | Kosten | Wirkung |
|---|---|---|
| Vorsorge (`MEASURE vorsorge`) | 4 Gold | −35 auf der gewählten Leiste, danach vier eigene Züge Schutz (−10 statt Anstieg). Nicht in Krise, Erholung oder bei laufendem Schutz. |
| Nothilfe (`MEASURE nothilfe`) | ein Bauzug | Lässt einen Krisenzug entfallen; der Bauauftrag bleibt, ruht aber in dieser Runde. Erst ab zwei Rest-Krisenzügen und nur mit laufendem Bauauftrag. |
| Weide ruhen lassen (`MEASURE weide`) | Ertragsverzicht | Schaltet den Weideauslöser um; je Weide im Stadtgebiet entfallen 1 Nahrung und 1 Arbeit. |
| Stadtwache (`MEASURE wache`) | ein Bauzug | Nur bei enttarntem Spion, ohne Krise, Erholung oder Schutz: fasst ihn und setzt die Pestleiste auf null. |
| Nachbarschaftshilfe (`HELP`, `ACCEPT_HELP`) | 3 Gold des Helfers | Angebot an eine sichtbare Stadt eines bekannten Reichs im Frieden; bei Annahme eine Nothilfe ohne Baupause, höchstens einmal je Krise. |

Speicherhof und Entwässerung senken den Weide- beziehungsweise Sumpfauslöser um je 10; die Entwässerung kostet dauerhaft einen Nahrungspunkt je Sumpf. Brunnen (+25 Hygiene) und Abwasserkanal (+20, setzt Brunnen voraus) belegen den normalen Produktionsplatz. Bauaufträge kosten Arbeit: Speicherhof 12, Entwässerung 12, Abwasserkanal 16, Brunnen 10 ohne und 12 mit Kulturspiel; der Goldwert der Tabelle bleibt Balance-Richtwert. Fertige Bauten wirken ab dem Folgezug.

**Reichsvarianten (je einmal alle 8 Runden pro Reich bei passendem Sondergebäude):** Ägypten (Echnaton · *Nilometer*) bezahlt Nothilfe mit 4 Nahrung statt eines Bauzugs; Persien (Xerxes · *Satrapenpalast*) bietet Nachbarschaftshilfe für 1 Gold statt 3 Gold an; China (Sunzi · *Akademie*) trifft Vorsorge für 2 Gold statt 4 Gold (−1 Wissen in diesem Zug); Israel (Salomon · *Lehrhaus*) bezahlt Nothilfe mit 1 Gold statt eines Bauzugs (ohne Gold bleibt der reguläre Bauzug-Ausweg erreichbar).

### Spionage

`SPY` ist im Krieg ab Runde 15 erlaubt, kostet 8 Gold und trifft eine sichtbare Stadt ohne Krise, Erholung oder laufenden Spion. Je Reich und Krieg ist eine Mission möglich; nach einem Frieden zählt sie neu. Die Mission setzt die Pestleiste auf mindestens 60, verhängt fünf Runden Handelssperre (Rohstoffverträge und Handelsangebote), senkt die Beziehung um 10 und schreibt einen öffentlichen Chronikeintrag. Vorsorge, Stadtwache oder eine überstandene Krise beenden die Mission; die Stadt hält das Ergebnis als `prevented` oder `survived` fest.

### Sicht, Oberfläche und Modell

Im Menschenmodus liefert `StateSerializer` ausschließlich die gefilterte Sicht des eigenen Reichs (`city_disease`): Phase, führende Leiste, Leisten, Auslöser, Änderung, Abzug, Restzüge, Erholung, Startschutz, aktiven Schutz, Weidepause, geleistete Hilfe und die geplante Maßnahme. Spion, Missionen, Angebote und interne Zähler bleiben draußen. Im Stadtmenü zeigt die Karte „Seuchenlage“ Chips, Ertragsabzug, die drei Leisten und die legalen Maßnahmen; die Übersicht nennt Phase und Sprung. Auf der 3D-Karte tragen betroffene Städte Randzeichen für Vorzeichen, Warnung, Krise und Erholung, Sümpfe zeigen Schilf. Ollama erhält dieselbe gefilterte Sicht und einen Regel- und Maßnahmenhinweis (`disease_prompt`), der nur in Partien mit Seuchen erscheint. Die Chronik `w["disease_events"]` sammelt höchstens 60 Einträge `[Besitzer, Text, Kennung]`; `None` als Besitzer bedeutet öffentlich. `StateSerializer` liefert daraus gefiltert `diseaseChronicle` (nur eigene und öffentliche Einträge, ohne fremde Geheimaktionen), und die Karte „Seuchenlage“ zeigt die letzten sechs Einträge mit deutschen Kurztexten aus `ui/seuchen.mjs`. Im Strategie- und Routinepfad entscheidet `ai/ollama/client.py` (`disease_routine`) deterministisch und konservativ über `MEASURE`, `HELP`, `ACCEPT_HELP` und `SPY` – auch im Routinezug der Engine und im Fallback, wenn das Modell keine Seuchenaktion nennt. Die Regeln der Routine stehen in [SEUCHEN.md](SEUCHEN.md).

## Spielwelt

Die vier Reiche werden intern als `A`, `B`, `C`, `D` geführt und in `rules/personas.json` als Ägypten (Memphis), Persien (Susa), China (Chang’an) und Israel (Jerusalem) beschrieben. Die Karte bleibt fiktiv. Namen und Profile sind Thema, keine historische Simulation. Neue Partien starten standardmäßig mit einer 17×13-Hexkarte im odd-r-Layout; das frühere 9×9-Quadrat bleibt als Legacy-Format erhalten.

## Karte, Gelände und Sicht

### Kartengrößen

Alle Karten sind für vier Reiche ausgelegt. Der Abstand bezeichnet die kleinste Hexdistanz zwischen zwei Hauptstädten. Die Vorkommen verteilen sich zu gleichen Teilen auf Nahrung, strategische Rohstoffe und Luxusgüter.

| Größe | API `map_size` | Raster | Abstand | Vorkommen | Sümpfe mit Seuchen |
| --- | --- | --- | --- | --- | --- |
| Klein | `small` | 15 × 11 | 7 | 45 | 6 |
| Mittel (Standard) | `medium` | 17 × 13 | 9 | 60 | 8 |
| Groß | `large` | 25 × 19 | 15 | 129 | 17 |

Seed und Kartengröße bestimmen Gelände und Vorkommen. Jeder Startkranz hat Getreide, Holz und Salz. Die Feldnummer berechnet sich als `Breite × y + x` mit bis zu sechs Nachbarn je Feld. Unpassierbares Meer und Gebirge, Wüste und Fluss sowie die Ertragsgelände Aue, Forst, Hügel und Salzpfanne werden aus dem Seed erzeugt. Salzpfannen entstehen bevorzugt in trockenen Becken nahe der Wüste; jede Startregion erhält genau eine, damit der frühe Goldzugang fair bleibt. Der Ertrag bleibt `1 Nahrung / 1 Arbeit / 2 Gold / 0 Wissen`. Ruinen ersetzen das frühere Glasfeld und liefern weiterhin `1 Nahrung / 1 Arbeit / 0 Gold / 2 Wissen`. Alte Spielstände mit `Salz`- und `Glas`-Feldern bleiben replayfähig und werden in UI und KI-Sicht als Salzpfanne beziehungsweise Ruinen dargestellt. Mit eingeschalteten Seuchen (v0.8) kommen je nach Kartengröße 6, 8 oder 17 Sümpfe an Fluss- oder Meeresküsten hinzu; sie meiden die Startkränze, überschreiben keine Rohstofffelder und liefern `1 Nahrung / 0 Arbeit / 0 Gold / 1 Wissen`. `new(seed)` und ältere Spielstände verwenden weiterhin das 9×9-Quadrat mit vier Nachbarn und sind ausdrücklich Legacy, nicht der neue Standard.

Im Menschenmodus zeigt der Nebel aktuell sichtbares Gelände in voller Farbe, bereits früher erkundetes Gelände (`exploredTiles`) als abgedunkeltes Relief ohne verdeckte Feind- oder Grenzinformationen und unentdeckte Felder als Nebel; nicht sichtbare gegnerische Städte, Gebäude und Ereignisdetails werden herausgefiltert. Kontakte und bekannte Diplomatie bleiben erhalten. Ein Klick auf eine eigene Einheit markiert auf dem Hex-Canvas erreichbare Nachbarfelder grün und angreifbare Ziele rot zur Direktsteuerung. Mit aktiviertem **Auto-KI**-Schalter ziehen die KI-Gegner im Menschenmodus automatisch, bis du wieder am Zug bist. Die UI bietet `+`/`−`, Mausrad und Kartenknöpfe zum Zoomen, Ziehen zum Schwenken sowie Zwei-Finger-Zoom/-Schwenk; `⊞` passt die Karte ein und `Pos1` stellt die Übersicht her.

## Bauaufträge, Arbeit und Gold

Gebäude, Einheiten und Weltwunder werden ausschließlich mit der Arbeit ihrer Stadt gebaut. `PRODUCE` setzt den Auftrag, ohne Gold abzuziehen; `legal()` prüft für reguläre Bauaufträge nur noch Technikvoraussetzung, freien Bauplatz und Weltwunder-Eindeutigkeit. Am Ende jedes eigenen Zuges fließt der gesamte Arbeits-Ertrag der Stadt (`income(...)[1]`, aufgeschlüsselt in `work_breakdown(w, t)`) in den laufenden Auftrag, bis `build_work` erreicht ist. Größere Städte und ertragreiche Felder bauen dadurch deterministisch schneller; überschüssige Arbeit verfällt. Die Bauzeit in Runden entspricht `ceil(Restarbeitskraft / Arbeits-Ertrag je Runde)` und wird in Stadtmenü und Wirtschaftsberater angezeigt.

`work_breakdown(w, t)` bildet den Arbeits-Zweig von `income()` exakt nach; `total` stimmt immer mit `income(w, t)[1]` überein und ist damit genau die Arbeit, die Bauaufträge vorantreibt. `economy_advisor` liefert die Aufschlüsselung je Stadt als `work_factors` (nur HTTP-Ansicht, nicht im KI-Snapshot; `economy_summary` bleibt unverändert). Stadtmenü, Städtekarten, Bau-Tooltips und Wirtschaftsberater zeigen sie direkt aus der Engine statt neu zu rechnen:

| Faktor (`work_factors`) | Wirkung im Code |
|---|---|
| `population` | Bevölkerungszahl der Stadt (`pop`) |
| `terrain` | Arbeitsertrag der eigenen Felder aus `YIELDS` (z. B. Hügel 2, Forst 3) |
| `improvements` | Modernisierungen auf eigenen Feldern: Bauernhof +1, Bergwerk +1, Steinbruch +1, Holzfällerlager +2, Weide +1, Rohstoffbetrieb +1 (`tile_yields`, `resources.EXTRA`) |
| `buildings` | Nilometer +2 mit Aue/Fluss im Stadtgebiet, Lehrhaus +1 mit Hügel/Gebirge |
| `wonders` | Große Pyramiden +1 Arbeit je eigener Stadt |
| `supply` | Projektbezogener Rohstoffbonus (`resources.bonus`): +1, wenn ein erschlossener Rohstoff zum aktuellen Auftrag passt (Eisen → Wache/Unsterbliche/Makkabäer, Kupfer → Schleuderer/Armbrustschütze/Wache, Zinn → Streitwagen/Katapult/Wache, Stein → Stadtmauer/Aquädukt/Lehrhaus, Holz → Katapult/Schütze/Kornspeicher, Pferde → Reiter/Streitwagen/Königsbote); Ägypten zusätzlich Stein + Weltwunder, China +1 mit Rohstoffbetrieb |
| `happiness_mult` | Glücksfaktor auf die Summe (`0,5` / `0,75` / `1` / `1,25`), abgeschnitten |
| `policy` | Kriegswirtschaft +1 je Stadt, nach dem Glücksfaktor addiert |

Straßen, Handelsrouten und Märkte wirken nur auf Gold, nicht auf Arbeit. Die Faktoren sind deterministisch, JSON-serialisierbar und verändern weder Zugfolge noch `audit.verify()`.

Gold bezahlt weiterhin den laufenden Unterhalt (Gebäude, Einheiten, Übersee, Diplomatie), Handel und Tribute. Optional lässt sich das aktuelle Bauprojekt mit `RUSH_BUY` gegen Gold sofort abschließen; der Preis ist `rush_gold(Restarbeit) = (Restarbeit + 1) // 2`, also 1 Gold je angefangene 2 Restarbeit. Gewinnt ein anderes Reich ein Weltwunder, verfällt die investierte Arbeit des Rivalen ohne Gold-Erstattung. Die Gold-Spalte in `rules/antike.py` bleibt als Balance-Richtwert der Reichsprofile erhalten und wird beim Bau nicht mehr berechnet.

### Defizit und Staatsbankrott

In neuen Partien (`upkeep_version=2`) kosten Bote, Siedler, Bauarbeiter und Han-Pionier keinen Grundunterhalt. Der Auslandszuschlag von 1 Gold trifft nur Militär außerhalb des eigenen Gebiets und mehr als zwei Felder von jeder eigenen Stadt entfernt. Es gilt die Entfernung auf dem jeweiligen Kartentyp. Die Schwierigkeit skaliert den Unterhalt. Auf Knecht erhält die Startstadt bei Seed 19 pro Runde 2 Gold und zahlt 1 für die Wache.

Bei negativem Bestand sind Schnellkauf, Spionage und die Annahme eines Vertrags gegen eigene Goldzahlung gesperrt. Tausch und Verkauf bleiben möglich. Auch bei ausgeglichener Kasse muss der volle Preis gedeckt sein.

| Aufeinanderfolgende eigene Zugenden mit negativem Gold | Forschung nach Abrundung | Weitere Folgen |
|---|---|---|
| 1 | 75 % | Ausgabensperre |
| 2–3 | 50 % | Ab der nächsten Abrechnung ruhen Gebäudeunterhalt und Auslandszuschläge |
| ab 4 | 50 % | Zusätzlich entfällt je Zug höchstens eine überzählige Militäreinheit |

Die Auswahl bevorzugt Ferntruppen, dann höhere Grundkosten und Einheiten außerhalb der Städte. Bei Gleichstand entscheidet die Einheiten-ID aufsteigend. Die letzte Garnison jeder Stadt, die letzte Militäreinheit des Reichs und alle Zivilisten sind geschützt. Ab 0 Gold werden Zähler, Stufe und Meldung zurückgesetzt, auch bei einer Zahlung zwischen den Zügen. In der Testphase gilt die Replay-Prüfung nur für neu gestartete Partien.


## Reichsspezifische Regeln

| Reich | Forschung | Einheit | Gebäude | Werte im Code |
|---|---|---|---|---|
| Ägypten (`A`) | Wagenbau (12, benötigt Bogen) | Streitwagen: 14 Arbeit, 5 Gold, 6 Schaden, Reichweite 1 | Nilometer: 12 Arbeit, 4 Gold | Aue im Stadtgebiet +2 Nahrung. Nilometer mit Aue +2 Arbeit. Neue Stadt 14 HP. Schütze 5 statt 4 Gold |
| Persien (`B`) | Reichsstraße (12, benötigt Bogen) | Unsterbliche: 12 Arbeit, 4 Gold, 5 Schaden, Reichweite 1 | Satrapenpalast: 12 Arbeit, 4 Gold | Bote sieht 4 Felder weit statt 3. Siedler 8 statt 14 Arbeit und 6 statt 5 Gold. Neue Stadt 10 HP. Palast +2 Gold |
| China (`C`) | Mechanik (12, benötigt Bogen) | Armbrustschütze: 15 Arbeit, 5 Gold, 4 Schaden, Reichweite 2 | Akademie: 12 Arbeit, 4 Gold | Schütze 9 statt 12 Arbeit. Siedler 17 statt 14 Arbeit. Jede vierte Runde +1 Wissen. Akademie +1 Wissen |

Die Gold-Angaben in der Tabelle sind Balance-Richtwerte der Reichsprofile; Bauaufträge kosten kein Gold mehr (siehe *Bauaufträge, Arbeit und Gold*).

Die Engine lässt jedes Reich nur seine eigenen Spezialtechnologien, -einheiten und -gebäude produzieren. Städte erhalten historische Namen (*Memphis, Theben … · Susa, Persepolis … · Chang’an, Luoyang …*), die auch bei einer Eroberung bestehen bleiben. Jede Stadt hat einen gemeinsamen Bauplatz für Aufträge. Jedes Gebäude lässt sich einmal pro Stadt errichten. Sein Bonus gilt ab dem nächsten eigenen Zug nach Fertigstellung. Bei einer Eroberung werden Gebäude und laufender Auftrag der Stadt gelöscht; die eroberte Stadt beginnt mit 6 HP. Eigene Einheiten dürfen unbesetzte eigene Stadtfelder betreten. Eine unverschanzt stehende Einheit kann dort mit `FORTIFY` verschanzt werden; sie verbraucht ihre Aktion und erleidet bei Angriffen `2` weniger Schaden (mindestens `1`). `UNFORTIFY` hebt den Schutz wieder auf; jede andere Einheitaktion hebt ihn ebenfalls auf. Ruhende Einheiten regenerieren am Zugende `+2 LP` im eigenen Gebiet (`+1 LP` außerhalb, max. 8 LP), Städte `+1 LP` bis zu ihrem Reichsmaximum (`14 / 10 / 12`, nicht in der Eroberungsrunde). Auf der Hexkarte erhalten verteidigende Einheiten auf `Forst` `−1` erlittenen Kampfschaden (mindestens 1). `Fluss` liefert `2 Nahrung / 1 Arbeit / 1 Gold` und zählt wie `Aue` für Ägyptens Nilauen- und `Nilometer`-Bonus; `Optik` gibt Küstenstädten mit `Meer` im Stadtgebiet `+2 Gold`. Nach einem Handelsabschluss (`TRADE`, `+3 Gold` für beide Seiten) gilt für dieses Nachbarpaar eine Handelspause von 4 Runden. Die übrigen Einheiten-, Terrain-, Diplomatie- und Siegregeln stehen in `rules/catalog.py` und `engine/game.py`.

## Eröffnungsvergleich

`python balance.py` misst den alten 9×9-Start separat über fünf Seeds und sechs Startverteilungen. Die folgende Tabelle zeigt den **17×13-Hexlauf** mit Seed 19, einer Hauptstadt und passiven Nachbarn. Der Forschungsweg lautet Bogen → Spezialtechnik → Archiv → Gilde → Optik → Signal. Die Zahlen geben die Runde der Fertigstellung an.

| Reich | Technik | Gebäude | Einheit | Signal |
|---|---:|---:|---:|---:|
| Ägypten | 8 | 9 | 10 | 37 |
| Persien | 8 | 9 | 10 | 37 |
| China | 8 | 9 | 11 | 31 |

Der frühere Sieg Chinas in diesem Szenario ergibt sich aus der Akademie und dem regelmäßigen Forschungsbonus. Zusätzliche Städte, Militär und Handel können das Ergebnis ändern. Die Spezialtechnik ist für Signal optional. Die feste Testfolge wird im Spiel nie als Gegnerstrategie eingesetzt.

**Eröffnung in v0.3.** Neue Partien beginnen auf der Hexkarte mit Ägypten auf Feld 37, Persien auf 47 und China auf 178. Erforsche zunächst Bogen, erkunde mit dem Boten die sechs Nachbarfelder und setze den Siedler erst nach Sichtprüfung ein. Nach Bogen schaltet jedes Reich seine eigene Spezialtechnik frei. Persien kann früh expandieren, Ägypten profitiert von Auen und China vom planbaren Wissensbonus. Das sind Orientierungspunkte für die ersten Züge, keine feste KI-Strategie.

## Diplomatie

F4 trennt bekannte Reiche von Herrschern, denen man erstmals einen Gruß senden kann. Sicht auf eine Einheit, eine Stadt oder ein kontrolliertes Feld sowie direkte Nachbarschaft begründen gegenseitigen Kontakt. Die erste Runde der Begegnung bleibt auch im Nebel gespeichert. Eine direkte Gesandtschaft oder eine beantwortete Nachricht stellt ebenfalls Kontakt her, auch bei neutraler Antwort.

Die Beziehung reicht von −100 bis +100. Grüße geben +3, ein Geschenk für drei Gold +8, offene Grenzen +4 und eine Kriegserklärung −20. F4 zeigt Beziehungswert, Erstkontakt, Grenzabkommen, Handelspausen, Sperren und offene Verhandlungen. Ein angenommener Frieden führt bis einschließlich der nächsten Runde zum Waffenstillstand. Eine offene Tributforderung kostet drei Gold. Ist die Zahlung eine Friedensbedingung, schließt sie zugleich Frieden. Eine Antwort verbraucht nur das passende Angebot.

Im Zugplan ist pro Nachbar eine diplomatische Aktion möglich. Direkte Hofgespräche werden sofort als eigene Spielstände gespeichert. `WAR` wirkt sofort und löscht offene Angebote des Paars; gegenseitiges `PEACE` beendet den Krieg. Gegenseitiges `TRADE` im Frieden gibt beiden drei Gold. Angebote bleiben bis Annahme oder Zustandswechsel bestehen. In der UI zeigt das Diplomatie-Panel Kontakte, Krieg, Frieden und Handelsangebote; im Nebel bleiben bereits bekannte Kontakte sichtbar, ohne gegnerische Kartendetails preiszugeben.

## Globale Basismechaniken

Neue Welten enthalten `w["rules"]`, ein gemeinsames Regel-Dict für alle Civs. `DEFAULT_RULES` wird aus dem Knight-Profil in `rules/difficulty.json` abgeleitet. Die Multiplikatoren stehen auf `1.0`; `upkeep_enabled=false` und `bonus_heal_enabled=false` halten Unterhalt und Zusatzheilung wie zuvor ausgeschaltet. Zufriedenheit, Barbaren und Kriegs-Cooldown bleiben neutral. Die Regeln sind JSON-serialisierbar und werden mit dem Weltzustand gespeichert.

- Bei `upkeep_enabled=true` multipliziert `upkeep_mult` den Einheitenunterhalt pro eigenem Zug: Wache 1, Bote 0, Siedler 2, unbekannte Typen 0. Abgerechnet wird einmal auf Basis der Einheiten zu Zugbeginn; frisch fertiggestellte Einheiten zahlen ab dem nächsten Zug. Gold kann negativ werden.
- `happiness_offset` skaliert nur Arbeit, Gold und Wissen: unter −3 mit `0,5`, unter 0 mit `0,75`, ab 5 mit `1,25`, sonst mit `1,0`. Nahrung bleibt unverändert; Ergebnisse werden auf ganze Zahlen abgeschnitten.
- Bei `bonus_heal_enabled=true` fügt `heal_mult` HP für beschädigte Einheiten hinzu, zusätzlich zur v0.4-Regeneration ruhender Einheiten und Städte. Die Gesamt-HP bleiben auf 8 begrenzt.
- `barb_rate` ist die Spawn-Wahrscheinlichkeit je vollständiger Runde. Seed und Rundenzahl bestimmen den Zufall reproduzierbar. Ein Barbar erscheint auf einem freien, passierbaren, nicht beanspruchten Feld, zieht nicht selbst, zahlt keinen Unterhalt und steht mit allen Civs im Krieg. Sein Besiegen bringt 3 Gold.
- `war_cooldown` verhindert nach angenommenem `PEACE` einen neuen `WAR` bis einschließlich der Sperrzeit; `TRADE` bleibt möglich, sofern keine bestehende Handelspause greift.
- `REJECT` entfernt ausschließlich ein offenes eingehendes `TRADE`-Angebot. Friedensangebote können nicht mit `REJECT` abgelehnt werden und bleiben wie bisher bis zur Annahme oder einem Zustandswechsel bestehen.

Die Werte gelten in diesem Ticket global; eine Trennung zwischen menschlicher Civ und KI ist Teil des späteren Schwierigkeitssystems.

## Schwierigkeit: Konfigurationsfundament

`rules/difficulty.json` definiert `serf`, `knight`, `duke`, `king` und `emperor`. Der Loader `difficulty.py` validiert die Datei beim Import und leitet `DEFAULT_RULES` aus `knight` ab. Neue Welten speichern die Civ-Profile und einen tief kopierten `difficulty_snapshot` mit Profil, Pacing und SHA-256 der Konfiguration. `audit.py` prüft, dass Snapshot und Spielzustand während des Replays unverändert bleiben. Der API-Start akzeptiert optional den Parameter `difficulty`; ohne ihn gilt `emperor` (`HARDEST_LEVEL`), die Engine-Funktionen `new()` und `new_hex()` fallen auf `DEFAULT_LEVEL` (`knight`) zurück. Das Startmenü wählt beim Laden die niedrigste Stufe `serf` (Anzeigename „Knecht (Leicht)“) vor und sendet sie beim Klick auf „Neues Spiel“ mit.

Dies ist zunächst das Replay- und Konfigurationsfundament: Die rollenbezogenen Spielerwerte und KI-Gewichte in `civ_rules` werden noch nicht auf Einkommen oder KI-Entscheidungen angewandt. Die KI-Felder sind in der Konfiguration ausdrücklich als reserviert markiert. Daher ändern die Level aktuell noch nicht die Spielstärke.

## Wirtschaftsberater und Schatzkammer-Anzeige

Der Kopf des Hauptbildschirms zeigt dauerhaft Goldbestand und Netto pro Runde (positiv grün, neutral grau, negativ rot mit Warnrand) und öffnet per Klick oder Taste `G` den Wirtschaftsberater; der Tooltip nennt Einnahmen, Ausgaben und Netto. Das Modal rendert ausschließlich Engine-Werte: `economy_summary` liefert Kennzahlen, Aufschlüsselung und Kostentreiber, die read-only Ergänzung `economy_advisor` (in der HTTP-Antwort als `v.economyAdvisor`) je Stadt Bevölkerung, Gold-Ertrag, Unterhalt, Saldo, Bauprojekt mit Restarbeit, Arbeits-Ertrag je Runde und Restrunden, Beschleunigungspreis sowie die Restrunden bis 0 Gold. `economy_advisor` verändert keinen Zustand, gehört nicht zu `StateSerializer.snapshot` und damit nicht zu den KI-Prompts; Spielregeln, Zugdeterminismus und `audit.verify()` bleiben unverändert. ×, Klick auf den Hintergrund und Escape schließen das Fenster; „Auf Karte“ zentriert die Stadt oder Einheit auf der Karte.

## Prüfung

```bash
python3 -m unittest tests.test_antike tests.test_v02
python3 balance.py
python3 balance_seuchen.py --seeds 30
```

`tests/test_antike.py` prüft Einkommen, Sicht, Start-HP, Persiens Siedler, Chinas Rundeneinkommen, UI-Sichtschutz und die Referenzmessung. `tests/test_v02.py` prüft die Spezialkataloge, Kosten, Gebäudeproduktion, Einkommen nach Fertigstellung, Spawn, Kampf, Sichtschutz und HTTP-Preview/Commit. `tests/test_disease.py` deckt Schwellen, Hygiene, Auslöser, Krise, Maßnahmen, Bauten, Spionage, Sichtbarkeitsfilter, Prompt und die deterministische Balance-Messung ab. Der vollständige Lauf ist:

```bash
python3 -m unittest discover -v
```

`balance.py` ruft für jedes Reich `measure(new(seed, pos), c)` über 5 Seeds und 6 Permutationen der Startstädte auf. Diese Aufrufe sind absichtlich das Legacy-Quadrat; sie messen nicht die neue Hex-Geometrie. Es gibt keine Modellaufrufe und keine automatische Gegnersteuerung: gemessen werden getrennte Siedler-/Schützen-Bauzeiten und eine friedliche Ein-Stadt-Forschung bis Signal. Die Messung ist ein reproduzierbarer Regelvergleich, kein Nachweis gleicher Siegchancen. `expansion_benchmark` ist eine weitere feste, isolierte Forschungs-/Baufolge auf der neuen Hexkarte mit Seed 19.

## Lokaler Betrieb

Aus diesem Ordner starten:

```bash
python3 -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Die API speichert Frames in `saves/antike.db`. Der Browser verwendet `localStorage.antike`. Für den Menschenmodus werden gegnerische Ereignisdetails und nicht sichtbare Gebäude herausgefiltert. Für die Arena zeigt die UI den vollständigen Beobachterstand. `audit.py PARTIE_ID` führt alle gespeicherten Aktionen ab Frame 0 erneut aus und vergleicht jeden Zustand.

## Ollama-Abnahme

Ollama läuft separat auf `127.0.0.1:11434`. Nach `ollama pull qwen2.5:7b` prüft `python smoke_ollama.py --prewarm` zwei vollständige Partien mit Replay. Ollama erhält einen kompakten Lagebericht und bestimmt den Modus. Die Engine setzt den Plan bis zu acht Runden um. Eigene Kriege, neue Kontakte, eingehende Angebote und Stadtverluste lösen eine erneute Anfrage aus. Details und Umgebungsvariablen stehen in [README.md](README.md#ollama-betreiben).

## KI-Schwierigkeit und Modellvergleich

Für Nicht-Knight-KI übersetzt `ai/ollama/client.py` die drei reservierten Difficulty-Gewichte in kurze Militär-, Diplomatie- und Handelsanweisungen. Werte bis `0,33`, bis `0,66` und darüber bilden die drei verbalen Stufen. Knight erhält einen leeren Block, sodass der zusammengefügte System-Prompt byteidentisch bleibt. Numerische Werte erscheinen nicht im Prompt, sondern nur in den JSON-Aktionslogs.

Normale Modelle erhalten `num_predict=96` beim ersten Versuch und `64` beim Retry. Modelle, deren Name einen Eintrag aus `THINKING_MODEL_MARKERS` enthält (Standard: `deepseek-r1,qwq,qwen3,reasoning,thinking`), erhalten standardmäßig kein Limit. `THINKING_NUM_PREDICT` kann für solche Modelle optional ein festes positives Fallback setzen.

Der separate Runner ermittelt die aktiven Reiche aus der Welt. Auf der Hexkarte rotiert er bei jedem 24er-Zyklus alle Modellzuordnungen. Für einen Vergleich werden vier unterschiedliche lokal installierte Modelle benötigt. Die Modellnamen im Beispiel sind Platzhalter für deine Installation. Für klassische 9×9-Partien stehen sechs Rotationen mit `--legacy` bereit.

```bash
python3 ai_benchmark.py --models A=modell-a,B=modell-b,C=modell-c,D=modell-d --games 24 --parallelism 1
python3 ai_benchmark.py --legacy --models A=modell-a,B=modell-b,C=modell-c --games 6 --parallelism 1
```

Jede Welt speichert ihre Zuordnung in `w["civ_models"]`; der Modellname wird als Aufrufparameter durch `play_game` bis zum Ollama-Client gereicht. Der Report weist `retry_rate` als Anteil der Züge mit Retry und `retry_success_rate` als Erfolgsanteil unter diesen Retry-Zügen aus. Timeout- und Schemafehler werden getrennt gezählt. `wall_clock_seconds` ist die tatsächliche Laufzeit der Serie; `game_time_seconds_total` ist die Summe der einzelnen Partiedauern.
