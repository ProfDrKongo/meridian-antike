# Meridian · Antike v0.4

In v0.4 zeigen Städte ihre Wachstumsstufe und regionale Namen. Über „Seuchen · Vorschau“ öffnest du das [Planspiel](SEUCHEN.md) im eigenen Tab. Eine laufende KI-Arena vorher pausieren, falls sie im Hintergrund keine weiteren Züge ausführen soll.

Ein lokales, rundenbasiertes 4X-Spiel mit drei eigenständigen Fraktionen. Diese Anleitung beschreibt den ausführbaren Referenzstand und die Abnahme bis zur Veröffentlichung. Zielplattform ist ein einzelner Rechner mit VS Code, Python 3.11 oder 3.12 und einem lokalen Ollama-Dienst. Alle Karten, Texte und Regeln sind eigenständig. v0.3 verwendet standardmäßig eine 17×13-Hexkarte im odd-r-Layout; das 9×9-Quadrat bleibt für ältere Spielstände und Tests kompatibel.

## Wechsel von v0.2

Die [neuen Technologien, Einheiten und Gebäude](ANTIKE.md) sind nach der Erforschung von Bogen verfügbar. Neue Partien starten auf der 17×13-Hexkarte (odd-r, bis zu sechs Nachbarn je Feld). Das frühere 9×9-Quadrat bleibt für bestehende Partien spielbar. Das Spiel speichert wie bisher in `saves/antike.db`. Vor einem Versionswechsel den Server beenden und die Datenbank sichern. Mit v0.3 fortgesetzte Spielstände können neue Aufträge enthalten, die ältere Versionen nicht kennen.

Wenn du die bestehende Python-Umgebung aus dem Vorgängerprojekt nutzt, reichen diese Befehle in PowerShell.

```powershell
Set-Location C:\Meridian-Antike
C:\Meridian\.venv\Scripts\python.exe -m unittest -v
C:\Meridian\.venv\Scripts\python.exe smoke_ollama.py
C:\Meridian\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Öffne [Meridian](http://127.0.0.1:8001). Für eine Neuinstallation folge dem Schnellstart.

## Schnellstart unter Windows

Öffne in VS Code über **Datei → Ordner öffnen** den Ordner Meridian-Antike mit app.py. Installiere die Erweiterungen Python und Python Debugger von Microsoft. Öffne ein PowerShell-Terminal im Projektordner.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
```

Installiere [Ollama](https://ollama.com/download) und starte die Anwendung. Falls kein Dienst läuft, öffne für `ollama serve` ein separates Terminal. Das Herunterladen benötigt Internet. Das Spiel spricht danach ausschließlich mit der lokalen Adresse.

```powershell
ollama pull qwen2.5:7b
ollama list
.\.venv\Scripts\python.exe smoke_ollama.py
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Öffne [Meridian](http://127.0.0.1:8001). Für F5 wähle über **Python: Select Interpreter** die Datei .venv/Scripts/python.exe und starte „Meridian lokal“. Beende vorher den Terminalserver mit Strg+C. Unter Linux/macOS ersetze `py -3.12` durch `python3.12` und verwende `.venv/bin/python`. Ein Node-Build entfällt.

**Erste Runde mit Ägypten.** Wähle „Selbst spielen“ und erforsche „Bogen“. Auf der Standard-Hexkarte stehen die Hauptstädte auf den Feldern 37, 47 und 178; wähle in der eigenen Stadt den Siedler und erkunde mit dem Boten ein Nachbarfeld. „Befehl zurücknehmen“ entfernt den letzten Befehl. „Zug beenden“ schreibt alle Befehle gemeinsam fest. Klicke zweimal auf „KI-Zug“, bis Ägypten wieder aktiv ist. Nach Bogen erscheint unter „Spezialitäten“ die Forschung Wagenbau. Sobald sie fertig ist, kannst du in einer freien Stadt einen Streitwagen oder das Nilometer bauen. Persien beginnt als zweites, China als drittes Reich.

**Karte bedienen.** Die Hexkarte zeigt Gelände und Ertragslegende: Aue, Forst, Salz und Glas liefern die bekannten Erträge; Meer und Gebirge sind unpassierbar, Wüste und Fluss prägen die neue Landschaft. Nicht sichtbare Felder liegen im Nebel und geben keine Gelände- oder Einheitsdetails preis. Mit `+`/`−`, Mausrad oder den Kartenknöpfen zoomst du; Ziehen verschiebt den Ausschnitt, Zwei-Finger-Geste zoomt und verschiebt auf Touch-Geräten. `⊞` passt die Karte ein, `Pos1` stellt die Übersicht her.

**Arena.** „KI-Arena“ startet eine neue Partie. „KI-Zug“ verarbeitet eine Civ, „Automatik“ spielt bis Pause oder Ende. Pause lässt die laufende Anfrage abschließen. Pfeile und Regler zeigen gespeicherte Stände. „Live“ springt zum neuesten Zug. Beim Wechsel in die Historie gehen unbestätigte Befehle verloren. Die letzte Partie wird über ihre Browser-ID wieder geöffnet. Für eine ältere Partie kopiere vorher die game-ID aus Debug. Setze auf derselben lokalen Seite in der Browserkonsole `localStorage.antike="DEINE_ID"` und lade neu. Die Datenbank bleibt erhalten.

## Architektur und Zuständigkeiten

Python verbindet Regeltests, asynchrone HTTP-Aufrufe, JSON Schema und SQLite direkt. FastAPI liefert auch die kleine Web-UI aus. Dadurch braucht der Browser weder Zugriff auf Ollama noch eine eigene Regelkopie.

| Pfad | Aufgabe |
|---|---|
| engine/game.py | Karte, Sicht, erlaubte Befehle, Transaktionen, Wirtschaft, Kampf, Rundenende |
| rules/catalog.py | Erträge, Einheitentypen, Kosten und Forschungsgraph |
| rules/personas.json | Änderbare Doktrinen von A, B und C |
| ai/state.py | StateSerializer mit expliziter Feldauswahl |
| ai/ollama/system.txt | System-Prompt mit Profil und Regelkatalog |
| ai/ollama/turn.schema.json | Gemeinsames Ausgabeformat für Modell und lokalen Guard |
| ai/ollama/client.py | Kontextbudget, HTTP, Fehlerfeedback, Telemetrie und Fallback |
| app.py | FastAPI, Zugversion, getrennte Ansichten, SQLite |
| ui/ | HTML, CSS und JavaScript ohne CDN |
| saves/antike.db | Automatisch erzeugte lokale Datenbank |
| tests/test_game.py | Offline-Tests mit künstlichen HTTP-Antworten |
| smoke_ollama.py und audit.py | Live-Abnahme und deterministischer Replay-Vergleich |
| .vscode/launch.json | Debug-Profil für F5 |

### Ablauf eines Zugs

1. Die UI sendet Partie-ID und erwartete Zugnummer. Der Server vergleicht sie unter einer Sperre mit dem letzten Datenbankeintrag. HTTP 409 verhindert doppelte Übernahme. Ein Worker verwaltet den lokalen Spielbetrieb.
2. Der aktive Spieler ist im Spielstand festgelegt. Im Menschenmodus prüft der Server Zwischenstände auf einer Kopie. Nur ein abgeschlossener Zug erzeugt einen neuen Frame.
3. Für eine KI erzeugt StateSerializer eine neue Sicht. Nur eigene Wirtschaft, eigene Städte und Einheiten, aktuell sichtbare Felder und Gegner, bekannte Nachbarn, eigene Verträge und konkrete Befehle gehen an das Modell. Seed, unbekannte Kartenteile, fremde Aufträge und gegnerische Forschung fehlen. Eigene IDs haben getrennte Zähler. Die Arena-Gesamtansicht wird ausschließlich an die Beobachter-UI geliefert.
4. Der Client setzt Profil und Regeln ein. Jede Anfrage beginnt ohne Gesprächshistorie. Die Ausgabe muss das Schema erfüllen. Jede KI-Aktion muss Teil der angebotenen Optionen sein. Der Validator berechnet nach jeder Aktion die Legalität neu. So scheitern auch einzeln legale Befehle, die zusammen dasselbe Gold verbrauchen.
5. Scheitert ein Schritt, bleibt der Ausgangszustand erhalten. Eine zweite Anfrage erhält den Fehler samt Aktionsindex, soweit verfügbar. Danach führt die Engine ausschließlich END_TURN aus. Laufende Produktion und Forschung gehen weiter. Es gibt keine Ersatzstrategie mit Bewertungen oder Suchbaum.
6. Der Server speichert Zustand und Ereignis gemeinsam in einer SQLite-Transaktion. Der Inspector zeigt den Stand nach dem Zug. Das Ereignis benennt die vorige Civ. Wiederholung liest Frames, während `python audit.py PARTIE_ID` alle Aktionen ab Frame 0 erneut ausführt und jeden Zustand vergleicht. Ein Seed allein reproduziert keine LLM-Entscheidungen.

## Spielregeln des MVP

- **Raum und Sicht.** Neue Partien haben 17 Spalten und 13 Zeilen als Punkt-Hex (odd-r, ungerade Zeilen nach rechts versetzt), Feldnummer = 17 × y + x, Ursprung links oben, sechs Nachbarn. Das 9×9-Quadrat mit vier Nachbarn bleibt für Legacy-Spielstände erhalten. Ein Schritt je Zug. Städte und normale Einheiten sehen bis Hex-Distanz 2, Boten bis 3, persische Boten bis 4. Außer Sicht verschwindet das Gelände wieder (Nebel); diplomatische Kontakte bleiben bekannt. Sichtbare Farbgrenzen zeigen das Gebiet bis Abstand 1. Bei Gleichstand erhält das kleinere Stadtfeld die Kachel. Eine Einheit pro Feld, eigene Stadt und Einheit dürfen zusammenstehen. Fremde Stadtzentren sind blockiert. Grenzübertritte sind frei.
- **Wirtschaft.** Alle zugehörigen Felder liefern am Ende des eigenen Zugs Nahrung, Arbeit, Gold und Wissen. Aue liefert 3/1/0/0, Forst 1/3/0/0, Salz 1/1/2/0, Glas 1/1/0/2. Wachstum kostet 12 × aktuelle Bevölkerung Nahrung. Jede Person bringt eine Arbeit, jede Stadt ein Wissen. Gold wird beim Auftrag gezahlt. Die Produktion setzt die Einheit auf das erste freie eigene Feld im Radius 1, sonst wartet sie. Überschüssige Arbeit verfällt.
- **Basiseinheiten.** Für reichsspezifische Kosten gilt [ANTIKE.md](ANTIKE.md). Wache kostet 9 Arbeit und 2 Gold, Schaden 4, Reichweite 1. Bote 6/1, Schaden 2, Reichweite 1. Siedler 14/5, unbewaffnet, gründet auf neutralem Feld und wird verbraucht. Schütze 12/4, Schaden 3, Reichweite 2, benötigt Bogen. Jede Einheit startet mit 8 HP. Bewegung, Angriff oder Gründung verbrauchen ihre Aktion.
- **Krieg.** Angriff nur bei Krieg. Eine Garnison schützt das Zentrum, bis sie besiegt ist. Bei höchstens 0 HP wechselt die Stadt mit 6 HP und ohne Gebäude den Besitzer. Die letzte verlorene Stadt entfernt die Civ einschließlich ihrer Einheiten. Keine Heilung und kein Gegenschlag im MVP.
- **Diplomatie.** Pro Nachbar ein Kontakt je Zug. WAR wirkt sofort und löscht offene Angebote des Paars. Gegenseitiges PEACE beendet den Krieg. Gegenseitiges TRADE im Frieden gibt beiden drei Gold. Offerten bleiben bis Annahme oder Zustandswechsel bestehen. Die KI sieht neu freigeschaltete Angriffe erst bei ihrer nächsten Planung. Menschen können sie in der Vorschau auswählen.
- **Forschung.** Bogen kostet 12, Archiv 16 und Gilde 18. Archiv gibt zwei Wissen, Gilde zwei Gold je Stadt. Bogen und Archiv öffnen Optik für 32. Optik und Gilde öffnen Signal für 65. Ein aktives Ziel, überschüssiges Wissen bleibt erhalten. Signal oder die letzte verbliebene Civ gewinnt. Nach 60 vollständigen Runden endet die Partie sonst remis. Im Menschenmodus endet die Ansicht bei Verlust der eigenen letzten Stadt.

## Ollama betreiben

Die Vorlage markiert `@PROFILE@`, `@RULES@` und `@OUTPUT@` als Einsetzstellen. Profilwerte 1–5 sind Textkontext für das Modell. Die Engine verwendet sie in keiner Berechnung. Die Liste legaler Aktionen enthält keine strategische Rangfolge. Beispiel für A im ersten Zug:

```json
{"reason":"Der Bote erkundet den Osten, während das Archiv unsere Forschung beschleunigt.","actions":[{"type":"MOVE","unit":"A2","to":12},{"type":"RESEARCH","tech":"Archiv"},{"type":"END_TURN"}]}
```

Der erste Versuch nutzt POST /api/chat mit dem vollständigen Schema und stream=false. Schlägt die Planung fehl, erhält der zweite Versuch nummerierte Aktionen und ein Schema mit einem auf die verfügbaren Indizes begrenzten `option`-Feld. Python übersetzt die Auswahl in die originale Aktion, ergänzt bei Bedarf END_TURN und prüft den Plan erneut mit der Engine. Die eigentliche JSON-Zeichenkette steht in message.content. Der äußere Antwortumschlag liefert prompt_eval_count und eval_count. Eigentum, Kosten und aktuelle Reichweite werden im Code geprüft. Bei Modellwechsel zuerst smoke_ollama.py ausführen. [Chat-API](https://docs.ollama.com/api/chat) · [Structured Outputs](https://docs.ollama.com/capabilities/structured-outputs) · [Beispielmodell](https://ollama.com/library/qwen2.5:7b).

| Variable | Vorgabe | Wirkung |
|---|---|---|
| MODEL | qwen2.5:7b | Lokal installierter Modellname |
| TIMEOUT | 45 | Sekunden pro Versuch inklusive Warteschlange, begrenzt auf 1–180 |
| KEEP_ALIVE | 10m | Gewünschte Vorhaltezeit des Modells |
| CONCURRENCY | 1 | Gemeinsame Semaphore für 1–3 Anfragen pro Prozess |
| LOG_PROMPTS | 0 | Bei 1 werden auch die vollständigen Nachrichten gespeichert |

Beispiel in PowerShell vor dem Start: `$env:TIMEOUT="90"`. F5 setzt LOG_PROMPTS und CONCURRENCY explizit in launch.json. Temperatur 0, Kontext 16384 und Ausgabegrenze 512 stehen in client.py. Der Snapshot hat ein Budget von 12000 UTF-8-Bytes. Bei Überlauf rotiert ein Ausschnitt der Optionen pro Runde. Überschreitet bereits die Grundsicht das Budget, endet der Zug nach zwei lokalen Fehlern im Fallback. Bytes sind keine genaue Tokenmessung. Überwache die realen Zähler und passe bei kleineren Modellen das Budget an.

Die Standardpartie ist strikt sequenziell. Ein höheres Limit beschleunigt sie nicht. Die Semaphore begrenzt auch konkurrierende direkte Client-Aufrufe. Die API weist gleichzeitige Züge mit 409 ab. Pro Civ liegen maximal 90 Sekunden Modellwartezeit an, für drei Civs 270 Sekunden zuzüglich lokaler Verarbeitung. Bei langsamen Kaltstarts zuerst das Modell laden oder TIMEOUT erhöhen. Bei Speicherdruck kleinere lokale Modelle testen und Parallelität bei 1 lassen. Keine Vermischung von Civ-Kontexten durch Batch-Prompts. Ein optionaler späterer Cache muss Modellversion, Optionen, Schema, Prompt, Profil und vollständige gefilterte Sicht als Schlüssel berücksichtigen. Treffer erneut validieren. Im MVP werden nur Replay-Frames wiederverwendet.

## Bauplan in fünf Meilensteinen

| Phase | Umsetzung in VS Code | Smoke-Test und Abnahmekriterium |
|---|---|---|
| 1 · Regelkern | Mit rules/catalog.py und engine/game.py beginnen. Breakpoint in finish setzen. | `python -m unittest tests.test_game.Game.test_seed` liefert identische Starts und Folgezustände. Nach A ist B aktiv. |
| 2 · Sicht und Befehle | sight, legal, StateSerializer und ActionValidator verbinden. Vor apply anhalten und Kopie prüfen. | `python -m unittest tests.test_game.Game` prüft verborgene Änderungen, Aktionsverbrauch, Gold, Kampf, Handel, Sieg und API. |
| 3 · Modell | Profil, Prompt, Schema und decide verbinden. F5 starten und in decide unmittelbar nach check anhalten. | `python -m unittest tests.test_game.Agent` prüft Korrektur und Fallback. `python smoke_ollama.py` muss drei Ollama-Antworten ohne Fallback melden. |
| 4 · Oberfläche | FastAPI starten, erste Runde wie oben spielen, Debug öffnen. | 221 Felder, verdeckte Gegner, Vorschau und Rücknahme prüfen. Nach zwei KI-Zügen beginnt Runde 2. Unter Debug enthält v nur die erlaubte Sicht. |
| 5 · Arena und Replay | Automatik starten, pausieren, zwei Frames zurück und wieder live gehen. | `python -m unittest tests.test_game.Replay` prüft Eroberung sowie 180 Einzelzüge bis zum Remis. Danach `python audit.py PARTIE_ID` mit der eigenen Arena ausführen. Jeder Frame muss übereinstimmen. |

Die Kurzbefehle der Tabelle setzen eine aktivierte virtuelle Umgebung voraus. Alternativ ersetze python wie im Schnellstart durch den vollständigen Interpreterpfad.

### Debug-Overlay lesen

In der Arena zeigt **Debug** den aktuellen Frame. Unter event.attempts stehen Modell, Dauer in Millisekunden, Ein- und Ausgabetokens, erste 2200 Zeichen der Modellantwort sowie Fehler. Bei Transportfehlern fehlen Tokenwerte. event.reason ist die kurze öffentliche Zielbeschreibung. event.actions ist der tatsächlich ausgeführte Plan. Mit LOG_PROMPTS=1 erscheinen auch die Prompts. Im Menschenmodus werden gegnerische Ereignisse auf Akteur und Quelle reduziert. Die SQLite-Datei enthält trotzdem alle Zustände. Gib sie nur bewusst weiter.

### Annahmen, offene Entscheidungen und Release-Abnahme

- Lokales Einzelplatzspiel, vertrauenswürdiger Rechner, ein Uvicorn-Worker. Keine Konten, Netzfreigabe oder Mehrspieler-Isolation. Nur an 127.0.0.1 binden. Spielstände nur bei gestopptem Server sichern. Für Regeländerungen eine Kopie der Datenbank samt passendem Quellstand behalten. Keine automatischen Save-Migrationen.
- Bewusst kompakte Regeln. Die Standardkarte ist 17×13 odd-r mit Meer, Flüssen, Gebirgen, Wüsten und den Ertragsgeländen Aue, Forst, Salz und Glas. Alle Startstädte besitzen die gleiche Geländemischung; die übrigen Felder hängen vom Seed ab. Unbegrenzte wiederholte Handelsabschlüsse, Erstzugvorteil und schnelles Forschungsende im Balancing prüfen. Offene Erweiterungen sind Kartengedächtnis, faire Startzonen, Diplomatiefristen und Mehrzugziele.
- Vor einer Freigabe auf der Zielhardware den Live-Test und mehrere komplette Arenen mit dokumentiertem Modellstand durchführen. Modellfehler, Fallback-Quote, Speicherbedarf, Tokenzahl und 95. Perzentil der Zugdauer erfassen. Vorgeschlagenes Ziel nach Warmlauf sind unter 5 % Fallbacks und unter 30 Sekunden pro Zug. Diese Werte sind Zielvorgaben ohne Messnachweis.
- Die Oberfläche in Firefox und Chromium mit Tastatur, 200 % Zoom und kleinen Fenstern prüfen. Offline-Tests decken keine visuelle Abnahme ab. Vor Distribution Abhängigkeiten samt transitiven Versionen für die Zielplattform einfrieren, Lizenzen prüfen, Save-Versionierung und Speicherbegrenzung für Protokolle ergänzen.
