# Änderungsprotokoll

## Entwicklungsstand v0.7 (`feature/antike-v07-high-cultures`)

- Vier Staatsoberhäupter sind überall einheitlich benannt: Echnaton (Ägypten), Xerxes (Persien), Sunzi (China) und Salomon (Israel). `rules/personas.json` führt je Reich das Feld `leader`, die Engine dieselbe Namenstabelle für Diplomatieantworten.
- Diplomatiechat, Direktaktionen und Hofprotokoll-Fallback sprechen sich gegenseitig mit den Herrschernamen an; der System-Prompt des Chats, der Strategieplan-Prompt und der Zug-Prompt nennen die Namen beider Seiten.
- Oberfläche: Porträt und Name im Startbildschirm, im Sidebar-Kopf, in der Völkerübersicht, in der Statistik, im Diplomatiefenster (Titel, Begrüßung, Verlauf, Aktions- und Kriegsmeldungen) sowie im Zugprotokoll. Die Porträts stammen aus den vorhandenen Bildern `Pharao (Memphis)`, `Schah (Susa)`, `Han-Kaiser (Chang'an)` und `König Salomo (Jerusalem)`.
- Herrscherporträts sind in allen Ansichten maßhaltig: Startmenü 84–112 px als Medaillon (`width`/`height` als Attribut-Fallback, `object-fit: cover; object-position: top center`), Seitenleiste 52 px, Völkerkarten 60 px, Diplomatiefenster 96 px (mobil 72 px). Die Stylesheets und das Spielmodul tragen neue Versionsparameter (`?v=portrait1`), damit Browser keine veraltete CSS-Fassung mit ungebremsten Originalbildern (1728×2304 px) weiterverwenden.
- Das Startmenü bleibt bei 100 % Zoom vollständig im Viewport: kompakter Zeilenrhythmus für niedrige Fenster, höhenabhängige Porträtgröße und eine Scrollbremse am Panel als Rückfallebene.
- Nur Anzeige und Prompttext: Spielregeln, Zustandsfelder und Zugdeterminismus bleiben unverändert, ältere Spielstände laden weiterhin und `audit.verify()` bleibt grün.
- Zusätzlich im Arbeitsstand: Angriffsvorschau mit Schadensprognose auf der Karte, kurze Kampfrückmeldungen (Schaden, Eroberung, Vernichtung, Wunder) und eine KI-Rundenzusammenfassung für den Spieler.
- Die Liste der wählbaren Reiche stammt jetzt aus einer einzigen Quelle (`rules.antike.CIV_IDS`, abgeleitet aus `SPECIAL`). Engine-Startaufstellung und die Prüfung von `/new` verwenden sie gemeinsam, sodass Israel (`player=D`) nicht erneut aus der API-Prüfung herausfallen kann. `/new` lehnt unbekannte Reiche, Modi und Schwierigkeitsgrade mit 400 und einer erklärenden Meldung ab statt mit einem leeren „Bad Request“. Ein API-Test startet eine Partie mit der exakten Startmenü-Abfrage (`player=D`, `difficulty=emperor`) und prüft `audit.verify()` sowie die Rollen in `civ_rules`.
- Die niedrigste Schwierigkeitsstufe heißt in der Oberfläche jetzt „Knecht (Leicht)“ (kompakte Auswahl im Kopf: „Knecht“) und ist im Startmenü vorausgewählt; der Hinweis darunter beginnt mit „Knecht · Leicht:“. „Neues Spiel“ sendet ohne manuelle Änderung `difficulty=serf` an `/new`, und die Rückfallwerte in `ui/meridian_screens.js` und `ui/game.js` stehen auf `serf`. Nur Anzeige und Vorauswahl: ID `serf`, `rules/difficulty.json` (inklusive SHA-256-Hash), die Engine-Defaults (`DEFAULT_LEVEL=knight`), der API-Default ohne Parameter (`emperor`) und alle Spielregeln bleiben unverändert. Die Skripte tragen den Versionsparameter `?v=knecht1`.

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
