# Änderungsprotokoll

## Antike Forschung

- Alle 20 neuen Technologien haben eigene Illustrationen für Karten und Detailansicht. Bei Ladefehlern folgen ein thematisch passendes Bestandsbild und zuletzt das SVG-Symbol.

- 20 zusätzliche Technologien und der neue Pfad vom Rad zur Reiterei erweitern den Forschungsbaum. Republik und Monarchie sind freiwillige Endknoten.
- Neue Partien zeigen unerschlossene Eisen- und Pferdevorkommen nach der passenden Entdeckung. Keramik, Kartenanfertigung und Gesetzgebung stärken Vorräte, Häfen und Fernstädte.
- Ältere Spielstände und Replays behalten ihren Forschungsbaum. Die Siegoption für Signal und die Kalenderkunde der Maya bleiben erhalten.

## Kartenlicht und Sprite-Import

- Sonne und Wasserreflexe folgen derselben Richtung. Kontaktverschattung, Luftperspektive, Küstenschaum und weichere Kulturgrenzen verbessern die Kartenansicht.
- Aktive Einheiten bleiben im Stapel sichtbar. Die Darstellung erkennt Füße und Schiffskiele anhand der Deckkraft.
- Der Batch-Import erhält halbtransparente Kanten und aktualisiert passende Manifest-Verweise. `--audit` prüft den Bestand vor Abschluss.
- Die Flussbarke nutzt eine handgemalte Nilbarke aus `tools/paint_egypt_ship.py`; Manifest, Fußanker und Cache-Stände folgen der gemessenen Rumpfunterkante.

## Stadtgründung und Ausbau im Stapel

- Begleiteinheiten bleiben beim Gründen und Bauen auf dem Feld. Die Feldauswahl zeigt jeden Ausbau einmal und bevorzugt den ausgewählten Bauarbeiter.

## Zugbeginn und Rundenwechsel

- In neuen Spielerpartien beginnt das gewählte Reich. Die KI-Arena und bestehende Spielstände behalten ihre Reihenfolge.
- Die KI plant Kartenaktionen in Spielerpartien lokal. Diplomatiegespräche und KI-Arena nutzen weiterhin Ollama.
- Sichtbereiche, Grenzen und Handelswege werden bei unveränderten Voraussetzungen wiederverwendet.

## Ollama-Diplomatie

- Spieleranfragen haben Vorrang vor wartenden KI-Zügen. Der Hof sendet vier Gesprächsbeiträge und begrenzt die Antwort auf 128 Tokens.

- Der Hof lädt das Modell beim Öffnen des Dialogs. Wartezeit und Antwortzeit werden getrennt gemessen. Bei einem Ausfall nennt der Dialog den Grund.

## Bauarbeiter und Rohstoffe

- Stein und Marmor erhalten einen Steinbruch mit zwei Arbeit. Erze erhalten ein Bergwerk mit je einer Arbeit und einem Gold. Geplünderte Betriebe lassen sich reparieren.

## Siegziele und Endbericht

- „Signal“ lässt sich unabhängig vom Kultursieg abschalten. Die Siegziele zeigen führende Reiche und Schwellen. Der Endbericht zeigt auch den Status des Forschungssiegs.
- Der Endbericht nennt sofort Reich, Runde und Auslöser. Alte Spielstände ergänzen den Grund beim Laden.

## Kampf und Belagerung

- Die Schadensvorschau folgt den Kampfregeln der jeweiligen Partie. Neue Partien berücksichtigen Flanken, Kontrollzonen, Hafenschutz und Mauerdurchbrüche. Eingeschlossene Garnisonen ergeben sich, andere ziehen sich zurück.
- Die KI nutzt laufende militärische Aufträge weiter, solange sich die Fronten nicht ändern. Sie priorisiert Belagerungswaffen und kann Verstärkung über See anlanden.
- Aufprall, LP-Anzeige und Kampfgeräusche folgen demselben Zeitablauf. Einheitenrouten lassen sich nach Feindkontakt gezielt fortsetzen.

## Krieg im fremden Gebiet

- Landeinheiten dürfen im Krieg feindliches Hoheitsgebiet betreten und von dort angreifen; Schiffe durften das bereits. Im Frieden bleibt fremdes Gebiet ohne offene Grenzen gesperrt.
- Abgelehnte Züge nennen im Fehlertext den genauen Grund (z. B. fremdes Hoheitsgebiet, feindliche Stadt, unwegsames Gelände, fremde Einheit, Reichweite), der im UI angezeigt wird.

## Fremde Stadtschilder

- Sichtbare fremde Städte zeigen ihre tatsächliche Bevölkerung und Entwicklungsstufe. Bei fehlender Bevölkerungsangabe steht ein Fragezeichen im Schild.

## Maya-Schiffe

- Flussbarke, Galeere und Großtransporter tragen auf der Karte und in der Bauauswahl eigene Maya-Grafiken. Die Fahrtrichtung berücksichtigt die Bugrichtung jedes Bildes.

## Flotten und Küstenhandel

- Flussbarke, Galeere, Großtransporter und Kriegsgaleone ergänzen Nil-Bote und Trireme. Häfen an Küsten und Mündungen beschleunigen Bau und Reparatur. Blockaden unterbrechen den Seehandel.
- Fünf Meeresvorkommen, Fischerei, Perlenfischerei und Salinen versorgen Städte. Die KI erschließt Vorkommen, schützt Häfen und setzt Siedler über. Maya können Holkan und Siedler ohne zusätzliche Frachtslots verschiffen.
- E lädt ein, L landet an. Das Frachtdock zeigt Belegung, Passagiere und Verlustrisiko. Befehle bleiben bis Zugende rückgängig zu machen. Ältere Spielstände ohne Frachtlisten bleiben lesbar.

## Maya

- K’inich Janaab’ Pakal führt Palenque als spielbares Reich oder zusätzlichen KI-Gegner. Viererpartien bleiben beim bisherigen Teilnehmerkreis. Auf der Weltkarte starten die Maya in Mesoamerika.
- Kalenderkunde, Holkan, Observatorium und Stufenpyramide ergänzen Forschung und Bauauswahl. Der Stadtberater berücksichtigt die neuen Projekte. Handelswege und befestigte Waldwege lohnen sich, Fernverwaltung und Tropenmalaria begrenzen Wachstum.
- Die fünf isometrischen Grafiken liegen als WebP vor. Die Zeichenquellen und der Vergleich aller fünf Reiche stehen in data/maya.

## Weltkarte

- Auf Groß zeigt die Weltkarte die Kontinente mit festen Gebirgszügen, Sahara, Nil, Amazonas und australischem Outback. Küsten, Nebenflüsse und Ressourcen variieren mit dem Seed.
- Die Vorschau verwendet dieselbe Maske wie der Spielstart. Auf kleineren Rastern greift der Kartentyp Kontinente mit einem Hinweis.

## Stadtberater

- Bei freier Produktion zeigt das Stadtdock zwei sofort startbare Vorschläge mit Bild, Dauer und Begründung. Die Auswahl berücksichtigt Garnison, Umland, Wachstum und Seuchengefahr und bleibt während fremder Züge verfügbar.

## Weltkarte, Gesundheit und Diplomatie

- Einheiten atmen, laufen, arbeiten und kämpfen auf der Karte. Treffer und Verluste folgen dem Einschlag. Bei reduzierter Bewegung entfallen die Animationen. Optionale Bildstreifen können einzelne Zustände ersetzen.
- Die Startseite blendet die Spielleiste aus. Seuchenwarnungen erscheinen am Stadtschild, passende Gebäude im Stadtfenster.
- In neuen Partien bestimmen Straßen und Häfen den Warenaustausch. Handelskontakte und Überschwemmungen beeinflussen Seuchenrisiken. Die KI berücksichtigt Gegenmaßnahmen.
- Diplomatie und Berater zeigen Beziehungen, Kriegsmüdigkeit, Nichtangriffspakte und aktive Verbindungen.
- Während fremder Züge lassen sich freie Produktion und Forschung direkt vergeben. Die Verwaltung akzeptiert auch SET_PRODUCTION und SET_RESEARCH.
- Regressionstests prüfen unter anderem Sichtbarkeit, Lebenspunkte, Handel, Fremdzüge und vier Partien über jeweils 60 Runden.

## Stadtproduktion und Nummernfeld

- Eigene Städte ohne Folgeauftrag öffnen die Bauauswahl auch nach Fremdzügen. Nach dem Schließen bleibt „Produktion offen“ sichtbar und der Zugabschluss ruft die Auswahl erneut auf.
- Das Nummernfeld bewegt Einheiten auch bei Fokus auf Schaltflächen und Auswahllisten. Die 5 lässt die Einheit warten.

## KI-Produktion und Balanceanalyse

- Die KI prüft Einnahmen und Unterhalt vor dem Stadtausbau und reagiert auf sichtbare Stadtvorsprünge. Siedlerpreise und Forschungskosten bleiben unverändert.
- 352 Vergleichspartien und sechs Belastungsläufe sind in [der Faktorenanalyse](reports/balance-factors.md) dokumentiert. Die Seuchenstatistik summiert Verluste jetzt über alle Seeds.

## Gemischte Strategien und Langläufe

- Die neue Strategiematrix vergleicht Siedlerkosten bei rotierten Startplätzen und vier Profilen. Separate Belastungsläufe prüfen 240 Runden pro Kartengröße.
- Speicherstände und Ereignisse mit nicht endlichen Zahlen werden abgewiesen. Ein Regressionstest prüft zwei parallele Ausbrüche, Defiziterholung und Vertragsablauf über vier Ladevorgänge.
- Die Sprite-Pipeline unterstützt `--dry-run`. Build und Bild-Audit prüfen das Release-Manifest mit einem gemeinsamen Schema.

## Build und Rundenstabilität

- Der Sprite-Build stellt nach fehlgeschlagenem Audit oder Node-Test die vorherigen Ausgaben und das Manifest wieder her.

- Die KI kann Forschung und Siedlerproduktion wieder im selben Zug beginnen. Der Vergleich von 36 Partiepaaren steht in `reports/expansion-pairs.md`.

- Der Bild-Audit prüft WebP-Container und alle zwölf Technologiepfade. Der Sprite-Build erhält identische Ausgaben und prüft die Rohdaten vor dem Löschen.
- Neue Regressionstests decken das reguläre Rundenlimit und einen synthetischen Zug in Runde 100 ab. Testbefehle und Inbox-Ablauf stehen in `tools/README.md`.

## Asset-Prüfung

- Der Server liefert WebP-Dateien auch bei fehlender Windows-MIME-Zuordnung als `image/webp` aus.

- `tools/audit_images.py` prüft Bildpfade und schreibt die Funde als JSON auf die Standardausgabe. Die Sprite-CLI validiert Parameter und löscht Quellen erst nach erfolgreichem Verarbeitungslauf einschließlich angeforderter Tests.

## KI-Integrationsprüfung

- Die Strategie-KI kann mehrstufige Forschungsziele über den Technologiebaum verfolgen. Ungültige Stadtaufträge erhalten beim zweiten Versuch den gültigen Nummernbereich.
- Zehn Runden mit lokalem Ollama und ergänzender F2/F4-Prüfung sind in `reports/ai-live-check.md` dokumentiert.

## Diplomatie und Rohstoffhandel

- F2 führt die Warenbilanz und den frei handelbaren Bestand. F4 zeigt Erstkontakt, Beziehungen und Verhandlungsstand. Beide öffnen den jeweiligen Hof.
- Rohstoffangebote lassen sich ablehnen oder zurückziehen, Verträge kündigen. Antworten auf Forderungen und Friedensangebote setzen eine offene Anfrage voraus. Auch neutrale Erstgespräche bleiben gespeichert.

## KI-Expansion und Kartenbalance

- Bei EXPAND steuern Siedler sichtbare freie Gründungsfelder über das eigene Gebiet an. Im Kartenvergleich erreichen damit alle 36 Reiche die dritte Stadt bis Runde 40.
- Reproduzierbare Messung mit `balance_maps.py` und [Auswertung](reports/map-balance.md).

## Kartengrößen

- Klein, Mittel und Groß im Startmenü und über `/new?map_size=small|medium|large`. Mittel bleibt die Vorgabe. Der Spielstand speichert die Größe.
- Gleiche Startkränze, zusammenhängendes Land und feste Budgets pro Warengruppe. Neue Partien können bei gleichem Seed gegenüber früheren Versionen abweichen.

## Berater

- Sieben Berater sind über die Berater und F1 bis F7 erreichbar. Der Wissenschaftsberater verwendet den bestehenden Forschungsbaum samt Zielpfad und Pflichtwahl.
- Die HTTP-Ansicht liefert unter `v.council` eigene Gesundheitsdaten, sichtbare Stadtkultur und Kataloggruppen. KI-Snapshot und Spielregeln bleiben unverändert.

## Unterhalt und Staatsbankrott

- Unterhalt und Garnisonsschutz gelten einheitlich. Der Replay-Test prüft neue Partien ohne Ergänzungen für historische Archivstände.

- Neue Partien berechnen den Auslandszuschlag nur für Militär außerhalb des Reichs ab drei Feldern Entfernung zur nächsten eigenen Stadt. Auf Knecht ergeben sich bei Seed 19 mit dem Startbauarbeiter netto +1 Gold pro Runde.
- Ruhende Kosten erscheinen auch im Wirtschaftsberater mit 0 Gold. Ab Stufe 3 bleibt die letzte Garnison jeder Stadt erhalten. Zahlungseingänge bis mindestens 0 Gold beenden das Defizit sofort.
- Tests prüfen Goldsperren, Abrechnung, Garnisonsschutz und Replay über 25 Züge. Zwei vollständige Seuchenmessungen über 30 Seeds einschließlich der Reichsvarianten lieferten identische Ergebnisse.

## Stadtansicht und Einheitenstapel

- Die Stadtansicht erzeugt mit `snapshotCity` ein 3D-Bild mit Gebäudemarkierungen und Ausbauvorschau. Die Darstellung bleibt im Browser und benötigt keine neuen Spielstandsfelder. Bei fehlender 3D-Ansicht übernimmt das SVG-Panorama. Für alte Replays ergänzt der Vergleich fehlende inaktive Bankrottfelder bei einer Defizitserie von null.

- Eigene Einheiten können sich ein Feld teilen. Bis zu fünf Einheiten lassen sich gemeinsam bewegen.
- Die Leertaste überspringt eine Einheit. F befestigt sie im Feld oder in der Stadt, X löst sie auf und E repariert Anlagen.
- Der Test zur Startwirtschaft prüft alle vier Reiche auf Knecht mit und ohne Seuchen. Bei Seed 19 decken 2 Gold pro Runde den Unterhalt von Wache und Bauarbeiter. Verlässt der Bote das eigene Gebiet, kostet er zusätzlich 1 Gold pro Runde.

## Bauarbeiter ab Runde 1

- Neue Reiche starten zusätzlich mit einem Bauarbeiter auf einem freien Nachbarfeld. Er erhält die dritte Einheiten-ID. Spätere Einheiten beginnen bei Nummer 4. Geladene Partien behalten ihre Einheiten und Nummern.
- Ausbildung und Feldarbeit sind sofort verfügbar. Maurer bleibt Voraussetzung für Stadtmauer, Aquädukt, Belagerung und Han-Pioniere.

## Wissenschaft zum Spielbeginn

- Im ersten eigenen Zug öffnet sich der Technologiebaum automatisch. Eine bestätigte Forschungswahl gibt die Karte frei. Wer die Wahl zurücknimmt, wählt erneut.
- Der Baum zeigt Kosten, Voraussetzungen, Freischaltungen und den eigenen Reichszweig. KI-Arena und historische Ansichten bleiben frei zugänglich.

## Gelände und Gewässer

- Neue Karten haben Fundstellen auf Auen im Startring (1 Nahrung, 1 Arbeit, 2 Wissen). Alte Ruinen- und Glasfelder behalten ihre Erträge und bisherigen Bauregeln.
- Hügel liefern 2 Arbeit und 3 Gold, können Erze enthalten und sind begehbar. Gebirge sperren Bewegung und Stadtgründung. Flache Küste grenzt an Land, Hochsee nicht. Beide bleiben für Landeinheiten gesperrt.
- Der Fluss mündet im Norden über ein verzweigtes Delta (+2 Nahrung, +1 Gold). Mit Seuchen entstehen dort je Stadt und Zug 5 Malariarisikopunkte, außer mit Entwässerung oder Abwasserkanal. Bei Sumpf gilt nur dessen Risiko. Bestehende Spielstände erhalten kein nachträgliches Delta.
- Karte, Legende und Feldinfo unterscheiden Relief, Mündung und Wassertiefe.

## Seuchen in der Kampagne · v0.8 (Branch `feature/antike-v07-high-cultures`, lokal, nicht gepusht)

Der Entwurf aus [SEUCHEN.md](SEUCHEN.md) ist in der Kampagne umgesetzt. Neue Partien schalten die Regeln im Startmenü ein; alte Spielstände bleiben ohne Seuchen.

- **Risikoleisten und Karte (`58e52ca`).** Drei Leisten je Stadt (Pest, Malaria, Cholera) von 0 bis 100 mit den Schwellen 40/60/100, Rückgang um 10 ohne Auslöser, Startschutz für zwei eigene Züge, Erholung über drei Züge und Krise über drei eigene Züge mit Ertragsabzug (Pest 2 Arbeit und 1 Gold, Malaria 2 Arbeit und 1 Wissen, Cholera 3 Nahrung und 1 Gold), begrenzt auf den Stadtertrag. Auslöser sind Weide (+10, ab drei Einwohnern +20), Sumpf (+10, in der Regenzeit der Runden 5–8 +20) und Hygiene unter 50 beziehungsweise unter 30. Mit Seuchen entstehen acht Sümpfe an Flüssen und Küsten (`1 Nahrung / 0 Arbeit / 0 Gold / 1 Wissen`), die Startkränze und Rohstofffelder aussparen. Partien tragen `disease_version=1`; ohne Schalter und in älteren Spielständen ändert sich nichts.
- **Maßnahmen, Bauten und Spionage (`cf4ed41`).** Die Aktionen `MEASURE` (Vorsorge für 4 Gold mit −35 und vier Zügen Schutz, Nothilfe und Stadtwache für einen Bauzug, Weidepause), `HELP`, `ACCEPT_HELP` (3 Gold des Helfers für eine Nothilfe ohne Baupause) und `SPY` (ab Runde 15 im Krieg, 8 Gold, Pestleiste auf mindestens 60, fünf Runden Handelssperre, Beziehung −10) laufen durch den regulären Validator und lassen sich bis zum Zugende zurücknehmen. Speicherhof, Entwässerung, Brunnen und Abwasserkanal ergänzen den Baukatalog; `income()` und `work_breakdown()` weisen den Krisenabzug als eigene Zeile aus.
- **Sicht, Oberfläche und Karte (`9213a28`).** `ai/state.py` filtert die Seuchenlage auf eigene Städte und die Felder Phase, führende Leiste, Leisten, Auslöser, Änderung, Abzug, Restzüge, Erholung, Startschutz, aktiven Schutz, Weidepause, Hilfe und geplante Maßnahme; Spion, Missionen und Angebote bleiben draußen. `ai/ollama/client.py` ergänzt den Aktions-Prompt um Regel- und Maßnahmenhinweise (`disease_prompt`). Das Startmenü hat die Checkbox `#disease-mode`, das Stadtmenü die Karte „Seuchenlage“ mit drei Leisten und Aktionsknöpfen, die Übersicht ein Signal mit Sprung. Karte und Städtekarten nennen Sumpf und Seuchenlage; die 3D-Karte zeigt Randzeichen je Phase (Vorzeichen, Warnung, Krise, Erholung), Schilf im Sumpf und bei reduzierter Bewegung statische Symbole. Alle Änderungen sind Anzeige; Determinismus und `audit.verify()` bleiben unberührt.
- **Dokumentation, Balance und Abnahme.** [SEUCHEN.md](SEUCHEN.md), [ANTIKE.md](ANTIKE.md), [PROJECT_STATUS.md](PROJECT_STATUS.md) und der Hinweis zur Vorschau in [README.md](README.md) beschreiben den umgesetzten Stand; offene Punkte stehen als Ausblick. `balance_seuchen.py` misst deterministisch über 30 Seeds in fünf Spielweisen und zwei Szenarien: passive Partien 14,26 (ohne Weide) und 28,18 (mit Weide) Krisenzüge je 100 Stadtzüge, umsichtige Vorsorge 0,00, „nur Brunnen“ 3,09 beziehungsweise 15,65; bei Zählung der begonnenen Krisen liegen die passiven und halbherzigen Spielweisen mit 5,83 bis 9,68 im Zielkorridor 5–12. Die Messwerte stehen in `reports/antike-seuchen-balance.json`. `node tests/seuchen.cjs`, `node --test tests/*.test.mjs` (20 Tests) und `python -m unittest discover -s tests` (254 Tests inklusive `audit.verify()`) sind grün; `tests/test_disease.py` kommt mit den Klassen `DiseaseVisibility`, `DiseasePrompt` und `DiseaseBalance` hinzu.
- **Feinschliff: Routine-KI, Chronik und Zielkorridor.** `ai/ollama/client.py` entscheidet mit `disease_routine` deterministisch und konservativ über `MEASURE`, `HELP`, `ACCEPT_HELP` und `SPY` – im Modellplan, im Routinezug der Engine und im Fallback – und nutzt nur legale Optionen aus `legal()` (Accept-Help, Stadtwache, Nothilfe sofern der Bauauftrag nicht in diesem Zug fertig wird, Vorsorge ab Warnung 60, bei Vorzeichen ab 12 Gold Polster, Weidepause und Reaktivierung, Spionage und Hilfeangebot nur mit Polster und ohne eigene Krise). `w["disease_events"]` führt je Eintrag eine Kennung mit Art, Runde und Stadt (neu: Ausbruch, Erholung, Nothilfe); `ai/state.py` liefert gefiltert `diseaseChronicle` (nur eigene und öffentliche Einträge), die Karte „Seuchenlage“ zeigt die letzten sechs Einträge, `ui/seuchen.mjs` formt sie zu deutschen Kurztexten. Der Zielkorridor 5–12 ist in [SEUCHEN.md](SEUCHEN.md) eindeutig als **begonnene Krisen je 100 Stadtzüge** festgeschrieben und mit `reports/antike-seuchen-balance.json` belegt; Regeln und Werte bleiben unverändert. Tests: `DiseaseChronicle`, `DiseaseRoutine` und `DiseaseRoutineTurns` in `tests/test_disease.py`, `tests/seuchen_ui.test.mjs` für die Chroniktexte.
- **Ausbaupaket v0.8 Feinschliff / v0.9 (Reichsvarianten, Chronik-Politur & Balance-Vergleich).** Alle vier Reichsvarianten aus [SEUCHEN.md](SEUCHEN.md) sind über `rules/disease.py` und `engine/disease.py` umgesetzt (je einmal alle 8 Runden pro Reich bei passendem Sondergebäude): Ägypten (*Nilometer-Nothilfe*, 4 Nahrung statt Bauzug), Persien (*Satrapenpalast-Hilfe*, 1 Gold statt 3 Gold), China (*Akademie-Vorsorge*, 2 Gold statt 4 Gold bei −1 Wissen) und Israel (*Lehrhaus-Nothilfe*, 1 Gold statt Bauzug; ohne Gold bleibt der kostenlose Bauzug erhalten). `ai/state.py` exponiert aktive Varianten gefiltert im Snapshot, `ai/ollama/client.py` (`_plan` / `_disease_rank` / `disease_prompt`) nutzt die vergünstigten Kosten, und `ui/seuchen.mjs` + `ui/high-cultures.mjs` kennzeichnen aktive Varianten direkt an Chips, Buttons und Tooltips neben der barrierearmen Seuchen-Chronik (`aria-live="polite"`). `balance_seuchen.py --variants` ergänzt den 30-Seed-Vergleich aller vier Reiche in `reports/antike-seuchen-balance.json`.
- **Offen.** Eine eigene Gewichtung der Seuchenaktionen im Strategiemodus sowie die Bewegungs- und Tonebene (Ratten, Schwärme, Brunnenringe, Spion am Stadttor).

## Aufstieg der Hochkulturen · v0.7

- Sechs Stadtstufen, sieben Bereiche im Stadtmenü, Ertragsvorschau, Arbeitswarteschlange und 22 zusätzliche Gebäude. Städtische Versorgung, Gesundheit, Zufriedenheit und örtliche Arbeitsausfälle ergänzen den Wirtschaftsberater.
- Kulturerträge erschließen freie Felder. Heiligtümer, Tempel und Feste fördern Zusammenhalt und diplomatischen Austausch. Fünf neue Wunder ergänzen die acht bisherigen. Die Kulturkarte und neue 3D-Modelle zeigen die Entwicklung.
- Fünf Regierungsformen, sieben Spezialisten, ein sechs Runden dauerndes Goldenes Zeitalter und optionaler Kultursieg. Ollama erhält nummerierte legale Stadtaufträge.
- Neue API-Partien nutzen Version 7. Keine nachträgliche Migration alter Spielstände. Die getrennte Seuchenvorschau bleibt bestehen.

## Entwicklungsstand v0.7 (`feature/antike-v07-high-cultures`)

- Vier Staatsoberhäupter sind überall einheitlich benannt: Echnaton (Ägypten), Xerxes (Persien), Sunzi (China) und Salomon (Israel). `rules/personas.json` führt je Reich das Feld `leader` als einzige Quelle; die Engine liest daraus ihre Namenstabelle für Diplomatieantworten, API und UI verwenden dieselben Profile. Die Dynastiebezeichnungen (ägyptisches Reich, Achämenidenreich, Han-Dynastie, Königreich Israel) bündelt `DYNASTIES` in `ai/ollama/client.py` für Chat-Prompt und Spielkontext. Ein Test prüft die Übereinstimmung von Engine, Profilen und UI-Modulen sowie die Herrschernamen in den Prompts.
- Diplomatiechat, Direktaktionen und Hofprotokoll-Fallback sprechen sich gegenseitig mit den Herrschernamen an; der System-Prompt des Chats, der Strategieplan-Prompt und der Zug-Prompt nennen die Namen beider Seiten.
- Oberfläche: Porträt und Name im Startbildschirm, im Sidebar-Kopf, in der Völkerübersicht, in der Statistik, im Diplomatiefenster (Titel, Begrüßung, Verlauf, Aktions- und Kriegsmeldungen) sowie im Zugprotokoll. Die Porträts stammen aus den vorhandenen Bildern `Pharao (Memphis)`, `Schah (Susa)`, `Han-Kaiser (Chang'an)` und `König Salomo (Jerusalem)`.
- Herrscherporträts sind in allen Ansichten maßhaltig: Startmenü 84–112 px als Medaillon (`width`/`height` als Attribut-Fallback, `object-fit: cover; object-position: top center`), Seitenleiste 52 px, Völkerkarten 60 px, Diplomatiefenster 96 px (mobil 72 px). Die Stylesheets und das Spielmodul tragen neue Versionsparameter (`?v=portrait1`), damit Browser keine veraltete CSS-Fassung mit ungebremsten Originalbildern (1728×2304 px) weiterverwenden.
- Das Startmenü bleibt bei 100 % Zoom vollständig im Viewport: kompakter Zeilenrhythmus für niedrige Fenster, höhenabhängige Porträtgröße und eine Scrollbremse am Panel als Rückfallebene.
- Nur Anzeige und Prompttext: Spielregeln, Zustandsfelder und Zugdeterminismus bleiben unverändert, ältere Spielstände laden weiterhin und `audit.verify()` bleibt grün.
- Zusätzlich im Arbeitsstand: Angriffsvorschau mit Schadensprognose auf der Karte, kurze Kampfrückmeldungen (Schaden, Eroberung, Vernichtung, Wunder) und eine KI-Rundenzusammenfassung für den Spieler.
- Die Liste der wählbaren Reiche stammt jetzt aus einer einzigen Quelle (`rules.antike.CIV_IDS`, abgeleitet aus `SPECIAL`). Engine-Startaufstellung und die Prüfung von `/new` verwenden sie gemeinsam, sodass Israel (`player=D`) nicht erneut aus der API-Prüfung herausfallen kann. `/new` lehnt unbekannte Reiche, Modi und Schwierigkeitsgrade mit 400 und einer erklärenden Meldung ab statt mit einem leeren „Bad Request“. Ein API-Test startet eine Partie mit der exakten Startmenü-Abfrage (`player=D`, `difficulty=emperor`) und prüft `audit.verify()` sowie die Rollen in `civ_rules`.
- Die niedrigste Schwierigkeitsstufe heißt in der Oberfläche jetzt „Knecht (Leicht)“ (kompakte Auswahl im Kopf: „Knecht“) und ist im Startmenü vorausgewählt; der Hinweis darunter beginnt mit „Knecht · Leicht:“. „Neues Spiel“ sendet ohne manuelle Änderung `difficulty=serf` an `/new`, und die Rückfallwerte in `ui/meridian_screens.js` und `ui/game.js` stehen auf `serf`. Nur Anzeige und Vorauswahl: ID `serf`, `rules/difficulty.json` (inklusive SHA-256-Hash), die Engine-Defaults (`DEFAULT_LEVEL=knight`), der API-Default ohne Parameter (`emperor`) und alle Spielregeln bleiben unverändert. Die Skripte tragen den Versionsparameter `?v=knecht1`.
- Der Hauptbildschirm zeigt Gold und Netto pro Runde dauerhaft im Kopf: positiv grün, neutral grau, negativ rot mit Warnrand; ein Hover-Tooltip nennt Einnahmen, Ausgaben und Netto. Klick auf die Anzeige oder die Taste `G` (geschützt gegen Eingabefelder und offene Dialoge) öffnet den neuen Wirtschaftsberater. Das Modal zeigt Kennzahlen (Schatzkammer, Einnahmen/Runde, Ausgaben/Runde, Netto/Runde, bei Defizit die Restrunden bis 0 Gold, Defizit-Serie), eine zweispaltige Aufschlüsselung (Gelände & Modernisierungen, Gebäude, Straßen-Handelsrouten mit Anzahl, Weltwunder & Sonderboni, Plünderung & Einmaliges gegenüber Gebäude-Unterhalt, zivilen und militärischen Einheiten, Übersee-Versorgung, Diplomatie & Tribute), die größten Kostentreiber mit „Auf Karte“, eine Städtetabelle (Bevölkerung, Gold-Ertrag, Unterhalt, Saldo, Bauprojekt, Beschleunigen) und einen Warnhinweis bei Defizit oder leerer Schatzkammer. Alle Werte stammen aus `economy_summary` und der neuen read-only Ergänzung `economy_advisor` (`v.economyAdvisor` der HTTP-Antwort, nicht im KI-Snapshot). Schließen per ×, Klick auf den Hintergrund oder Escape. Stylesheet und Spielmodul tragen `?v=advisor1`.
- Bauaufträge für Gebäude, Einheiten und Weltwunder kosten jetzt ausschließlich die Arbeitskraft ihrer Stadt: `PRODUCE` zieht kein Gold mehr ab, `legal()` prüft für reguläre Bauaufträge nur noch die Technikvoraussetzung (und bei Weltwundern die globale Eindeutigkeit) statt des Goldbestands, und der Baufortschritt je Runde entspricht dem vollen Arbeits-Ertrag der Stadt (Bevölkerung, Felder, Bergwerke, Steinbrüche). Größere Städte und ertragreiche Felder bauen dadurch deterministisch schneller. Gold bleibt für laufenden Unterhalt, Handel/Diplomatie und das optionale Beschleunigen (`RUSH_BUY`: 1 Gold je angefangene 2 Restarbeit, jetzt auch als Button „Beschleunigen · X Gold“ im Stadtmenü) zuständig; `build_work()` und `rush_gold()` in `rules/antike.py` sind die einzige Quelle der Regel. Verliert ein Reich ein Weltwunder-Rennen, verfällt seine investierte Arbeit ohne Gold-Erstattung. Stadtmenü, Städtekarten und Tooltips zeigen Arbeitskosten und geschätzte Runden statt Gold-Baukosten; der Wirtschaftsberater nennt je Stadt zusätzlich Arbeits-Ertrag und Restrunden. `ai/ollama/system.txt` erklärt die neue Regel. Stylesheet und Spielmodul tragen `?v=buildwork1`. Alte Spielstände bleiben ladbar; `economy_summary` bleibt unverändert, `economy_advisor` erweitert nur die HTTP-Ansicht, `StateSerializer.snapshot` und `audit.verify()` bleiben deterministisch (Replays früherer Programmstände weichen wegen der bewussten Regeländerung ab).
- Der Arbeits-Ertrag ist jetzt transparent aufgeschlüsselt: `work_breakdown(w, t)` in `engine/game.py` erklärt `income(w, t)[1]` deterministisch und JSON-serialisierbar aus Bevölkerung, Geländeerträgen, Modernisierungen (Bauernhof, Bergwerk, Steinbruch, Holzfällerlager, Weide, Rohstoffbetrieb), Gebäuden (Nilometer, Lehrhaus), Weltwunder (Große Pyramiden), projektbezogenem Rohstoffbonus, Glück und Kriegswirtschaft; `total` stimmt exakt mit dem Arbeits-Ertrag überein, der Bauaufträge vorantreibt. `economy_advisor` liefert je Stadt `work_factors` (nur HTTP-Ansicht, weiterhin nicht im KI-Snapshot; `economy_summary` unverändert). Stadtmenü, Städtekarten, Bau-Tooltips und Wirtschaftsberater zeigen die kompakte Aufschlüsselung statt eigener Neuberechnung; Straßen und Handel wirken weiterhin nur auf Gold. Stylesheet und Spielmodul tragen `?v=buildwork2`.

## v0.6 · Die Reiche erwachen

- Neue Hexpartien erhalten 19 natürliche Rohstoffe, vier weitere Betriebe, getrennte Straßen und regionale Wirtschaftsboni. Die Karte zeigt Vorkommen, Betriebe und Handelswege.
- Rohstofftausch und Verkauf benötigen beiderseitige Zustimmung. Der Validator prüft Verfügbarkeit, Preis, Krieg und Laufzeit.
- Stadtversorgung, Rohstoffleiste und Ertragsvorschau ergänzen die Wirtschaftsmenüs. Gesundheitsdaten sind für die separate Seuchenvorschau vorbereitet.
- Ollama sieht eigene Vorräte, Engpässe und legale Wirtschaftsaktionen. Die Engine validiert Modellaufträge und führt gespeicherte Pläne aus.
- Alte Zustände behalten die bisherigen Bauregeln. Beim Rundflug werden Zeitstempel vor dem Start abgefangen.

## v0.5 · Korrekturen für vier Reiche

- Balance-Audit mit 96 Hex- und 18 Legacy-Szenarien je Seed. Vollständigkeit und Startpositionsrotationen für alle Reiche geprüft.
- Modellvergleich mit vollständigen Zuordnungen für vier Reiche, 24 Rotationen und separatem Legacy-Modus für drei Reiche. Keine implizite Modellzuordnung.
- Integrationstests für Spezialgebäude, Diplomatie, Strategie und Sitzungswechsel an aktive Reiche angepasst und Legacy-Abdeckung erhalten. Keine Änderung an Spielregeln oder Grafiken.

## Entwicklungsstand v0.5 (`feature/antike-v05-israel`)

- Israel mit König Salomo, Jerusalem und Schleuderern ergänzt. Der Stand enthält die zugehörigen Grafiken, 3D-Modelle, Technologien, Spielregeln und Tests.

## Unveröffentlicht (v0.4 auf `feature/antike-v04`)

- Die Weltkarte läuft ausschließlich in 3D. Auch ältere quadratische Karten bleiben spielbar. Ohne WebGL 2 übernimmt eine einfachere 3D-Softwaredarstellung.
- Perspektivischer Zoom, Dunst, Wasserreflexe, Wind und fliegende Ibisse beleben die Landschaft. Ein Rundflug führt über erkundetes Gelände.
- Neue Hexkarten enthalten begehbare Hügel mit 0 Nahrung, 2 Arbeit und 3 Gold. Eine Mine erhöht Arbeit und Gold um je 1.
- Der ältere Gebäudetest berücksichtigt den bestehenden Wissensbonus des Nilometers.
- Die 3D-Karte nutzt acht glTF-Modelle und Texturen aus dem Stylized Nature MegaKit von Quaternius (CC0). Wald, Fels und Unterholz werden nach Sichtbereich und Zoom gebündelt dargestellt.
- Ollama wählt für jedes Reich einen Strategieplan. Die Engine führt Routinezüge ohne Modellanfrage aus. Ablauf, eigene Kriege, Stadtverlust, neue Kontakte und eingehende Angebote lösen eine neue Planung aus.
- Der Modellclient nutzt einen kompakten Lagebericht, 4096 Kontextplätze und ein Antwortbudget von 96 bzw. 64 Tokens. Optionale Vorladung, kurze Fehlerrückmeldungen und ein separates Limit für Reasoning-Modelle ergänzen den Client.
- Das Replay rekonstruiert Pläne und Beobachtungen aus den gespeicherten Zügen. Benchmark und Live-Test zählen Anfragen einschließlich Wiederholungen und unterscheiden Ollama, Engine-Routine und Fallback.
- Städte wachsen mit der Bevölkerung. Felder, Baustellen, Mauern, Monumente und beleuchtete Fenster machen den Fortschritt sichtbar. Küstenstädte erhalten Anleger und Segelschiffe. Straßen und Karawanen verbinden sichtbare, erreichbare Städte des gleichen Reichs oder friedliche Handelspartner während der Handelspause.
- Sichtbare Bewegungen und Angriffe werden mit kurzen Animationen dargestellt. Das Sonnenmenü steuert Tageslicht, Jahreszeit und Niederschlag. Die Einstellung „Wechselnd“ folgt den Spielrunden. Alle Effekte sind rein grafisch.
- Die Hexwelt wird mit lokal eingebundenem Three.js 0.188.0 als zusammenhängendes Gelände mit Bergen, Dünen, Flüssen und animiertem Meer dargestellt. Vegetation, Ruinen, Stadtmodelle, Einheiten, Fahnen, Rauch, Vögel und Wolkenschatten ergänzen die Landschaft.
- Mit dem Mausrad oder zwei Fingern zoomen, durch Ziehen verschieben und mit der rechten Maustaste drehen. Das Hexraster ist zuschaltbar. Die 2D-Karte bleibt für ältere Partien, bei fehlendem WebGL und als manuelle Auswahl erhalten.
- Neues Startpanorama von Memphis, geflügelte Sonnenscheibe, überarbeitete Bedienoberfläche und acht illustrierte Geländearten. Die bisherige Kartengrafik bleibt als Ersatz verfügbar.
- **Civ-3-Grafik- & 2.5D-Atlas-Upgrade (`ui/atlas.js`, `ui/pieces.js`, `ui/style.css`):** Per-Pixel-Heightmap- und Normal-Map-Shading für alle Geländearten, automatische Sandstrände, türkise Küstenlagunen und Flussdeltas, 2.5D-überhängende Gebirgskämme und Baumkronen, antiker Pergament-Wolken-Nebel (*Terra Incognita*), mitwachsende isometrische 2.5D-Städte (*Memphis/Pyramiden, Susa/Apadana, Chang’an/Han-Palast* inkl. sichtbarer Spezialgebäude und Civ-3-Stadtbanner mit Bevölkerungs-Medaillon), vollplastische isometrische Einheitenfiguren mit Reichswappen und segmentierter LP-Leiste sowie antikes Stein-/Bronze-Interface.
- **Soundeffekte (`ui/sfx/`, `ui/sfx.js`, `ui/game.js`):** 19 kuratierte, lizenzfreie Antike-/Brettspiel-Soundeffekte auf browserkompatible 48 kHz / 16-Bit WAVs (`3,7 MB` gesamt) konvertiert und mit eigenem Schalter, Lautstärkeregler und einheitenspezifischer Kampferkennung (*Speer, Schwert, Streitwagen-Peitsche, Pfeil*) eingebunden; Rohordner `sound effects/` in `.gitignore` ausgeschlossen.
- **Hex-Canvas & Kartengedächtnis (`ui/atlas.js`, `ai/state.py`):** Direktsteuerung auf dem 17×13-Hex-Canvas (grüne Bewegungsziele, rote Angriffsziele in Reichweite 1–2, goldener Gründungsring, Bereitschaftspunkte), abgedunkeltes Relief-Gedächtnis (`exploredTiles`) für erkundetes Gelände im Nebel ohne Sicht-Leaks, historische Stadtnamen-Banner und LP-Balken direkt auf der Karte.
- **Taktik, Gelände & Diplomatie (`engine/game.py`, `rules/`):** Historische Städtenamen je Reich (*Memphis, Theben … · Susa, Persepolis … · Chang’an, Luoyang …*), Regeneration am Zugende (+2 LP im eigenen Gebiet / +1 LP außerhalb für ruhende Einheiten, +1 LP für Städte außer in der Eroberungsrunde), Forst-Deckung (−1 Kampfschaden auf der Hexkarte), Flusstal-Aufwertung (`2/1/1/0` + Nilauen-/Nilometer-Synergie), Optik-Seehandel (+2 Gold für Küstenstädte mit Meer im Gebiet) und 4-Runden-Handelsabklingzeit (`tradeCooldowns`).
- **Geländebenennung & Balance (`rules/catalog.py`, `engine/game.py`, `ui/`):** Glas durch Ruinen und Salz durch Salzpfannen ersetzt. Die Erträge bleiben unverändert; Salzpfannen liegen auf der Hexkarte bevorzugt nahe der Wüste. Alte Spielstände werden ohne Replay-Bruch mit den neuen Bezeichnungen angezeigt.
- **Globale Basismechaniken (`engine/game.py`):** Regelparameter in `w["rules"]` für Unterhalt, Zufriedenheit, zusätzliche Heilung, deterministische Barbaren und Kriegs-Cooldown ergänzt; alle Defaults bewahren das bestehende v0.4-Verhalten. Eingehende Handelsangebote lassen sich mit `REJECT` ablehnen.
- **Difficulty-Fundament (`difficulty.py`, `rules/difficulty.json`, `audit.py`):** Fünf validierte Profile, aus Knight abgeleitete Regeln, rollenbezogene Civ-Profile und Deep-Copy-Snapshots mit Konfigurations-Hash ergänzt. Der Replay-Audit erkennt manipulierte Profile; Knight bleibt im bisherigen Standardverhalten.
- **Difficulty-Prompt & KI-Benchmark (`ai/ollama/client.py`, `ai_benchmark.py`):** Verbale, Knight-neutrale Difficulty-Anweisungen, Thinking-Modell-Guard für dynamische Token-Limits und Retry-Metriken ergänzt. Modellzuordnungen werden pro Welt gespeichert und in parallelen Serien ohne globale Mutation über alle Startpositionen rotiert.
- **Spielfluss, KI-Gedächtnis & Atmosphäre (`ui/game.js`, `ai/ollama/`, `app.py`):** Auto-KI-Modus für Menschenpartien, visuelle Fortschrittsbalken für Forschung, Wachstum, Bau und Stadt-LP, automatischer Stimmungswechsel der Hintergrundmusik (Krieg / Diplomatie / Frieden bei aktiver Wiedergabe) sowie KI-Kurzzeitgedächtnis (`lastTurn` mit `reason` und `actions` der Vorrunde) für mehrzügige Hex-Märsche.
- **Rückwärtskompatibilität (`audit.py`, `balance_audit.py`):** Ältere 9×9- und v0.2/v0.3-Spielstände bleiben ladbar, fortsetzbar und deterministisch prüfbar.
- Arbeitsanweisungen in `AGENTS.md` festgehalten und den Entwicklungsstand von v0.3, die Architektur und offene Prüfungen in `PROJECT_STATUS.md` dokumentiert.
- Manuell steuerbare Hintergrundmusik mit zehn Stücken, vier thematischen Antike-Tracks und lokaler Speicherung von Track und Lautstärke ergänzt.
- Reproduzierbaren Balance-Sweep über Fraktions-/Startpositionswechsel und Zufallszug-Stresstest mit Replay-Prüfung ergänzt.
- Vollbild-Startmenü an echte Spiel-/Arena-Starts angebunden und die bereitgestellten Anführerporträts in die Live-Diplomatie integriert.
- Zwölf Einheiten-Sprites für Ägypten, Persien und China (je Siedler, Bauarbeiter, Wache und Bote) im 2D-Atlas und Einheiten-Infofeld eingebunden; Vektorfiguren bleiben als Lade-/Fehler-Fallback erhalten.
- Mehr-Runden-Routen für Einheiten ergänzt: Per Maus über Felder ziehen, Weglücken auf dem passenden Raster füllen, legale MOVE-Züge je Runde automatisch vormerken und Routen lokal speichern. Gestrichelte Kartenroute mit Zielmarkierung, Abbruch, Feindkontaktpause und Fortsetzen ergänzt.
- Eigene Einheiten können unbesetzte eigene Städte betreten und sich dort mit `FORTIFY` verschanzen; die Garnison und ihr Stadtzentrum erleiden 2 Schaden weniger. `UNFORTIFY`, Bewegung, Angriff, Bau und Stadtgründung heben den Schutz auf.
- Regeländerungen und neue Zustandsfelder sind im v0.4-Eintrag dokumentiert; ältere Spielstände bleiben laut Kompatibilitätstests ladbar und prüfbar.
