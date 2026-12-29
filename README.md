# Meridian · Antike v0.7 – Aufstieg der Hochkulturen

Starte über `start_meridian.ps1` eine lokale Partie auf [Port 8000](http://127.0.0.1:8000). Wähle vor dem Start, ob neben Signal und dem letzten verbliebenen Reich auch der Kultursieg zählen soll. Die Standardpartie behält die bisherigen Siegbedingungen.

- Klicke eine eigene Stadt an. Die sieben Bereiche zeigen Wachstum, Bau, Spezialisten, Wirtschaft, Kultur und Religion, Versorgung sowie Verteidigung.
- Unter Produktion kannst du vier Folgeaufträge vormerken. Vorziehen erhält geleistete Arbeit. Abbruch verwirft den Fortschritt. Der Zugplan lässt sich vor Zugende korrigieren.
- Unter Kultur & Religion kannst du Feste ausrichten und die Regierung wechseln. Die Siegvorschau zeigt die Ziele. Das Turmsymbol schaltet die Kulturkarte um. Über die Sonne lassen sich Grafikeffekte reduzieren.
- Neue Hexpartien unterstützen die Stadterweiterung. Alte Partien bleiben bei ihren gespeicherten Regeln. [Spielregeln und Balance](ANTIKE.md) erklären die Kosten und Schwellenwerte.

## Rohstoffwirtschaft ab v0.6

Starte eine **neue Hexpartie** für die Rohstoffwirtschaft. Über 🌾 blendest du Kartensymbole ein und aus. Wähle ein Feld, um den passenden Betrieb zu sehen. Jedes Reich startet mit einem Bauarbeiter und kann sofort weitere ausbilden. Ab Runde 1 zeigt ein Bauarbeiter im eigenen Gebiet die Erträge vor dem Bau. Straßen lassen sich mit einem Betrieb kombinieren.

Die Schatzkammer zeigt verfügbare Güter und Verträge, das Stadtmenü die lokale Versorgung. Über Diplomatie kannst du einem bekannten Reich ein Gut im Tausch oder für einmalig drei Gold anbieten. Bestätige geplante Aktionen am Zugende. Die [Wirtschaftsregeln](ANTIKE.md) beschreiben Zugang, Boni und Laufzeiten.

Alte Partien behalten ihre bisherige Wirtschaft. Für die automatisierten Prüfungen verwende `python -m unittest discover`, `node --test tests/*.test.mjs` und `node tests/seuchen.cjs`. Die Tests für den Modellclient verwenden simulierte Antworten. Für echte Modellzüge muss Ollama laufen.

In v0.4 zeigen Städte ihre Wachstumsstufe und regionale Namen. Das [Seuchen-Planspiel](SEUCHEN.md) erreichst du bei laufendem Server direkt unter `/seuchen.html`, also etwa [http://127.0.0.1:8000/seuchen.html](http://127.0.0.1:8000/seuchen.html). Der frühere Knopf „Seuchen · Vorschau“ ist seit v0.5 aus dem Spiel entfernt; die Vorschau rechnet eigenständig und hat keinen Zugriff auf eine laufende Partie. Seit v0.8 kannst du die Seuchenregeln beim Start einer neuen Partie über das Kontrollkästchen „Seuchen und Gesundheitsmaßnahmen (Pest, Malaria, Cholera)“ direkt in der Kampagne einschalten; ohne Haken bleibt die Partie wie bisher frei von Seuchen, und alte Spielstände behalten ihren Stand.

Ein lokales, rundenbasiertes 4X-Spiel mit vier eigenständigen Reichen. Diese Anleitung beschreibt den ausführbaren Referenzstand und die Abnahme bis zur Veröffentlichung. Zielplattform ist ein einzelner Rechner mit VS Code, Python 3.11 oder 3.12 und einem lokalen Ollama-Dienst. Alle Karten, Texte und Regeln sind eigenständig. v0.3 verwendet standardmäßig eine 17×13-Hexkarte im odd-r-Layout; das 9×9-Quadrat bleibt für ältere Spielstände und Tests kompatibel.

## Wechsel von v0.2

Die [neuen Technologien, Einheiten und Gebäude](ANTIKE.md) sind nach der Erforschung von Bogen verfügbar. Im Startmenü stehen Klein (15×11), Mittel (17×13, Standard) und Groß (25×19) zur Wahl (odd-r, bis zu sechs Nachbarn je Feld). Das frühere 9×9-Quadrat bleibt für bestehende Partien spielbar. Das Spiel speichert wie bisher in `saves/antike.db`. Vor einem Versionswechsel den Server beenden und die Datenbank sichern. Mit v0.3 fortgesetzte Spielstände können neue Aufträge enthalten, die ältere Versionen nicht kennen.

Wenn du die bestehende Python-Umgebung aus dem Vorgängerprojekt nutzt, reichen diese Befehle in PowerShell.

```powershell
Set-Location C:\Meridian-Antike
C:\Meridian\.venv\Scripts\python.exe -m unittest -v
C:\Meridian\.venv\Scripts\python.exe smoke_ollama.py
C:\Meridian\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Öffne [Meridian](http://127.0.0.1:8000). Für eine Neuinstallation folge dem Schnellstart.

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
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Öffne [Meridian](http://127.0.0.1:8000). Für F5 wähle über **Python: Select Interpreter** die Datei .venv/Scripts/python.exe und starte „Meridian lokal“. Beende vorher den Terminalserver mit Strg+C. Unter Linux/macOS ersetze `py -3.12` durch `python3.12` und verwende `.venv/bin/python`. Ein Node-Build entfällt.

**Schnellstart auf Port 8000.** `.\start_meridian.ps1` wechselt fest nach `C:\Meridian-Antike`, prüft `C:\Meridian\.venv\Scripts\python.exe` und Port `8000` und startet den Server auf [http://127.0.0.1:8000](http://127.0.0.1:8000). Ist der Port belegt, zeigt das Skript PID und Prozessnamen und fragt `[J]`/`[N]` (Standard: abbrechen); `.\start_meridian.ps1 -Restart` (oder `-Force`) beendet den laufenden Server ohne Rückfrage. Bei UI-Änderungen im Browser Strg+F5 drücken. Blockiert PowerShell die Skriptausführung, hilft `powershell -ExecutionPolicy Bypass -File .\start_meridian.ps1`.

**Erste Runde mit Ägypten.** Beim ersten Aufruf öffnet sich das Startmenü. Wähle Reich und Seed und starte „Neues Spiel“ oder die „KI-Arena“. Eine vorhandene Partie wird beim nächsten Aufruf fortgesetzt; während des Spiels führt „Startmenü“ zurück zur Auswahl. Erforsche „Bogen“. Auf der Standard-Hexkarte stehen die Hauptstädte auf den Feldern 37, 47 und 178; wähle in der eigenen Stadt den Siedler und erkunde mit dem Boten ein Nachbarfeld. „Befehl zurücknehmen“ entfernt den letzten Befehl. „Zug beenden“ schreibt alle Befehle gemeinsam fest. Auto-KI führt danach standardmäßig die gegnerischen Züge aus; deaktiviere die Option, wenn du die KI-Züge manuell starten möchtest. Nach Bogen erscheint unter „Spezialitäten“ die Forschung Wagenbau. Sobald sie fertig ist, kannst du in einer freien Stadt einen Streitwagen oder das Nilometer bauen.

**Karte bedienen.** Mit `Rundflug` fliegst du über bereits erkundetes Gelände. `Esc` stellt den vorherigen Bildausschnitt wieder her. Auf neuen Hexkarten bringen begehbare Hügel 2 Arbeit und 3 Gold, mit Mine 3 Arbeit und 4 Gold. Sie liefern keine Nahrung. Aue, Forst, Salzpfanne und Ruinen liefern die bekannten Erträge; Meer und Gebirge sind unpassierbar, Wüste und Fluss prägen die neue Landschaft. Erkundenes Gelände bleibt außerhalb der Sicht abgedunkelt im Kartengedächtnis; gegnerische Einheiten und Städte bleiben dort verborgen. Mit `+`/`−`, Mausrad oder den Kartenknöpfen zoomst du; Ziehen verschiebt den Ausschnitt, Zwei-Finger-Geste zoomt und verschiebt auf Touch-Geräten. `⊞` passt die Karte ein, `Pos1` stellt die Übersicht her. Eine ausgewählte Einheit in der eigenen Stadt kann mit `F` oder im Einheitenfeld verschanzt werden; `F` hebt dort auch die Verschanzung auf.

**Hintergrundmusik.** Öffne im Reichsbereich „Hintergrundmusik“, wähle ein Stück und starte es über den Audioplayer. Die vier Antike-Themen sind als Atmosphäre, Frieden, Diplomatie und Krieg gekennzeichnet. Bei laufender Wiedergabe kann „Stimmung automatisch“ den Track passend zu Krieg, Diplomatie oder Frieden wechseln. Es gibt keinen Autostart; Trackauswahl, Lautstärke und Automatik-Einstellung bleiben lokal im Browser gespeichert.

**Arena.** „KI-Arena“ startet eine neue Partie. „KI-Zug“ verarbeitet eine Civ, „Automatik“ spielt bis Pause oder Ende. Pause lässt die laufende Anfrage abschließen. Pfeile und Regler zeigen gespeicherte Stände. „Live“ springt zum neuesten Zug. Beim Wechsel in die Historie gehen unbestätigte Befehle verloren. Die letzte Partie wird über ihre Browser-ID wieder geöffnet. Für eine ältere Partie kopiere vorher die game-ID aus Debug. Setze auf derselben lokalen Seite in der Browserkonsole `localStorage.antike="DEINE_ID"` und lade neu. Die Datenbank bleibt erhalten.

## Architektur und Zuständigkeiten

Python verbindet Regeltests, asynchrone HTTP-Aufrufe, JSON Schema und SQLite direkt. FastAPI liefert auch die kleine Web-UI aus. Dadurch braucht der Browser weder Zugriff auf Ollama noch eine eigene Regelkopie.

| Pfad | Aufgabe |
|---|---|
| engine/game.py | Karte, Sicht, erlaubte Befehle, Transaktionen, Wirtschaft, Kampf, Rundenende |
| difficulty.py und rules/difficulty.json | Validierte Difficulty-Profile, Knight-Defaults und Replay-Snapshot |
| rules/catalog.py | Erträge, Einheitentypen, Kosten und Forschungsgraph |
| rules/personas.json | Änderbare Doktrinen von A, B und C |
| ai/state.py | StateSerializer mit expliziter Feldauswahl |
| engine/strategy.py | Planlaufzeit, Ereignisprüfung und Aktionsauswahl |
| ai/ollama/system.txt | Frühere Einzelaktionsschnittstelle |
| ai/ollama/turn.schema.json | Gemeinsames Ausgabeformat für Modell und lokalen Guard |
| ai/ollama/client.py | Kontextbudget, HTTP, Fehlerfeedback, Telemetrie und Fallback |
| ai_benchmark.py | Rotierter Ollama-Modellvergleich mit Retry- und Zeitmetriken |
| app.py | FastAPI, Zugversion, getrennte Ansichten, SQLite |
| ui/ | HTML, CSS und JavaScript ohne CDN |
| saves/antike.db | Automatisch erzeugte lokale Datenbank |
| tests/test_game.py | Offline-Tests mit künstlichen HTTP-Antworten |
| smoke_ollama.py und audit.py | Live-Abnahme und deterministischer Replay-Vergleich |
| .vscode/launch.json | Debug-Profil für F5 |

### Ablauf eines Zugs

1. Die UI sendet Partie-ID und erwartete Zugnummer. Der Server vergleicht sie unter einer Sperre mit dem letzten Datenbankeintrag. HTTP 409 verhindert doppelte Übernahme. Ein Worker verwaltet den lokalen Spielbetrieb.
2. Der aktive Spieler ist im Spielstand festgelegt. Im Menschenmodus prüft der Server Zwischenstände auf einer Kopie. Nur ein abgeschlossener Zug erzeugt einen neuen Frame.
3. Die KI prüft den Plan des aktiven Reichs. Ohne gültigen Plan, bei eigener Kriegsbeteiligung, Stadtverlust, neuem Kontakt oder neuem eingehenden Angebot fragt sie Ollama. Ein Krieg zweier anderer Reiche allein löst keine Anfrage aus.
4. Der Client übermittelt nur das eigene Profil, Schwierigkeitsanweisungen und einen kompakten Lagebericht. Die Engine wählt deterministisch aus den jeweils legalen Aktionen und prüft die gesamte Folge mit `ActionValidator.run`. Ein bestehender Plan benötigt keine HTTP-Verbindung.
5. Scheitern beide Modellversuche, beendet die Engine den Zug mit `END_TURN`. Sie speichert erfolgreiche Pläne in `plans` und die Vergleichsdaten für Ereignisse in `strategy_observations`.
6. Der Server speichert Zustand und Ereignis gemeinsam in einer SQLite-Transaktion. Der Inspector zeigt den Stand nach dem Zug. Das Ereignis benennt die vorige Civ. Wiederholung liest Frames, während `python audit.py PARTIE_ID` alle Aktionen ab Frame 0 erneut ausführt und jeden Zustand vergleicht. Ein Seed allein reproduziert keine LLM-Entscheidungen.

## Spielregeln

- **Raum und Sicht.** Neue Partien haben 17 Spalten und 13 Zeilen als Punkt-Hex (odd-r, ungerade Zeilen nach rechts versetzt), Feldnummer = 17 × y + x, Ursprung links oben, sechs Nachbarn. Das 9×9-Quadrat mit vier Nachbarn bleibt für Legacy-Spielstände erhalten. Ein Schritt je Zug. Städte und normale Einheiten sehen bis Hex-Distanz 2, Boten bis 3, persische Boten bis 4. Außer Sicht verschwindet das Gelände wieder (Nebel); diplomatische Kontakte bleiben bekannt. Sichtbare Farbgrenzen zeigen das Gebiet bis Abstand 1. Bei Gleichstand erhält das kleinere Stadtfeld die Kachel. Eine Einheit pro Feld, eigene Stadt und Einheit dürfen zusammenstehen. Fremde Stadtzentren sind blockiert. Grenzübertritte sind frei.
- **Wirtschaft.** Alle zugehörigen Felder liefern am Ende des eigenen Zugs Nahrung, Arbeit, Gold und Wissen. Aue liefert 3/1/0/0, Forst 1/3/0/0, Salzpfanne 1/1/2/0, Ruinen 1/1/0/2. Salzpfannen liegen auf der Hexkarte bevorzugt nahe der Wüste und bilden eine historische Handelsressource; jede Hauptstadt erhält weiterhin eine. Alte Spielstände mit `Salz`-Feldern werden als Salzpfannen und `Glas`-Felder als Ruinen dargestellt, ohne Erträge oder Replay zu verändern. Wachstum kostet 12 × aktuelle Bevölkerung Nahrung. Jede Person bringt eine Arbeit, jede Stadt ein Wissen. Bauaufträge (Gebäude, Einheiten, Weltwunder) kosten ausschließlich Arbeit der Stadt und kein Gold; jede Runde fließt ihr gesamter Arbeits-Ertrag in den Auftrag, größere Städte und ertragreiche Felder bauen also schneller. Die Aufschlüsselung (Bevölkerung, Geländeerträge, Modernisierungen, Gebäude, Weltwunder, Rohstoffbonus, Glück, Kriegswirtschaft) steht im Stadtmenü und im Wirtschaftsberater. Gold bezahlt laufenden Unterhalt, Handel und optionales Beschleunigen (`RUSH_BUY`, 1 Gold je angefangene 2 Restarbeit). Die Produktion setzt die Einheit auf das erste freie eigene Feld im Radius 1, sonst wartet sie. Überschüssige Arbeit verfällt.
- **Basiseinheiten.** Für reichsspezifische Kosten gilt [ANTIKE.md](ANTIKE.md). Wache kostet 9 Arbeit, Schaden 4, Reichweite 1. Bote 6 Arbeit, Schaden 2, Reichweite 1. Siedler 14 Arbeit, unbewaffnet, gründet auf neutralem Feld und wird verbraucht. Schütze 12 Arbeit, Schaden 3, Reichweite 2, benötigt Bogen. Jede Einheit startet mit 8 HP. Bewegung, Angriff oder Gründung verbrauchen ihre Aktion.
- **Krieg.** Angriff nur bei Krieg. Eine Garnison schützt das Zentrum, bis sie besiegt ist. Einheiten können eigene unbesetzte Städte betreten und sich dort per `FORTIFY` verschanzen; verschanzte Einheiten und ihr Stadtzentrum erleiden bei Angriffen 2 Schaden weniger (mindestens 1). `UNFORTIFY` oder eine andere Einheitaktion hebt die Verschanzung auf. Bei höchstens 0 HP wechselt die Stadt mit 6 HP und ohne Gebäude den Besitzer. Die letzte verlorene Stadt entfernt die Civ einschließlich ihrer Einheiten. Ruhende Einheiten regenerieren am Zugende im eigenen Gebiet 2 HP, außerhalb 1 HP (maximal 8); Städte regenerieren 1 HP. Es gibt keinen Gegenschlag.
- **Diplomatie.** Pro Nachbar ein Kontakt je Zug. WAR wirkt sofort und löscht offene Angebote des Paars. Gegenseitiges PEACE beendet den Krieg. Gegenseitiges TRADE im Frieden gibt beiden drei Gold; Handel kann mit REJECT abgelehnt werden. Nach Frieden kann `war_cooldown` einen erneuten Krieg verzögern. Die bestehende Handelspause von vier Runden bleibt davon getrennt.
- **Globale Regelparameter.** `w["rules"]` gilt einheitlich für alle Reiche. Die Standardwerte deaktivieren Unterhalt, Zufriedenheitsmodifikatoren, zusätzliche Heilung, Barbaren und Friedens-Cooldown; damit bleibt das bisherige v0.4-Verhalten erhalten. `heal_mult` ergänzt die bestehende Regeneration.
- **Barbaren.** Bei `barb_rate` größer 0 kann am Ende jeder vollständigen Runde ein Barbar auf einem freien, passierbaren und nicht beanspruchten Feld erscheinen. Barbaren ziehen nicht selbst, sind mit allen Reichen im Krieg und geben beim Besiegen drei Gold.
- **Forschung.** Bogen kostet 12, Archiv 16 und Gilde 18. Archiv gibt zwei Wissen, Gilde zwei Gold je Stadt. Bogen und Archiv öffnen Optik für 32. Optik und Gilde öffnen Signal für 65. Ein aktives Ziel, überschüssiges Wissen bleibt erhalten. Signal oder die letzte verbliebene Civ gewinnt. Nach 60 vollständigen Runden endet die Partie sonst remis. Im Menschenmodus endet die Ansicht bei Verlust der eigenen letzten Stadt.

## Ollama betreiben

Der Strategieclient erwartet zum Beispiel `{"reason":"Neue Städte gründen","mode":"EXPAND","target":null}`. Möglich sind EXPAND, ATTACK, DEFEND, RESEARCH, DIPLOMACY und IDLE. Als Ziel dienen Reichs-ID, Technologie oder null. Eine explizite Angriffsstrategie kann Krieg auslösen. `expires_turn` ist die erste Runde, in der der Plan nicht mehr gilt.

`python smoke_ollama.py --prewarm --seeds 19 20` spielt zwei vollständige Arenapartien in einer temporären Datenbank. Die optionale Vorladung zählt nicht als Chat-Anfrage. Der Test zählt jeden Chat-Versuch, bricht bei Fallback ab und prüft jede Partie mit `audit.verify()`. Die Einsparung bezieht sich auf eine Anfrage je gespieltem KI-Zug. Andere aktive Arenen können die Messzeit durch Modellwechsel verlängern.

| Variable | Vorgabe | Wirkung |
|---|---|---|
| MODEL | qwen2.5:7b | Lokal installierter Modellname |
| TIMEOUT | 45 | Sekunden pro Versuch inklusive Warteschlange, begrenzt auf 1–180 |
| STRATEGY_NUM_CTX | 4096 | Kontextfenster der Strategieanfragen |
| STRATEGY_ROUNDS | 8 | Planlaufzeit in Runden |
| KEEP_ALIVE | -1 | Gewünschte Vorhaltezeit des Modells |
| CONCURRENCY | 1 | Gemeinsame Semaphore für 1–3 Anfragen pro Prozess |
| LOG_PROMPTS | 0 | Bei 1 werden auch die vollständigen Nachrichten gespeichert |

Der Strategieclient nutzt Temperatur 0 und den Welt-Seed als Sampling-Seed. Normale Modelle erhalten 96 Ausgabetokens, beim zweiten Versuch 64. Für Modelle mit `THINKING_MODEL_MARKERS` entfällt das Limit, sofern `THINKING_NUM_PREDICT` nicht gesetzt ist. Die frühere Einzelaktionsschnittstelle `decide_actions` bleibt für Regressionstests verfügbar.

Die Standardpartie ist strikt sequenziell. Ein höheres Limit beschleunigt sie nicht. Die Semaphore begrenzt auch konkurrierende direkte Client-Aufrufe. Die API weist gleichzeitige Züge mit 409 ab. Pro Civ liegen maximal 90 Sekunden Modellwartezeit an, für drei Civs 270 Sekunden zuzüglich lokaler Verarbeitung. Bei langsamen Kaltstarts zuerst das Modell laden oder TIMEOUT erhöhen. Bei Speicherdruck kleinere lokale Modelle testen und Parallelität bei 1 lassen. Keine Vermischung von Civ-Kontexten durch Batch-Prompts. Es gibt keinen Antwortcache.

## Balance- und Stabilitätsaudit

`balance_audit.py` vergleicht die feste Forschungs-/Bausequenz über Seeds, Fraktionen und Startpositionen auf Hex- und Legacy-Karten. Auf der Vier-Reiche-Hexkarte ergeben sich pro Seed 96 Szenarien; auf der klassischen Dreierkarte 18. Zusätzlich spielt es Testpartien mit reproduzierbar zufällig gewählten legalen Befehlen und prüft Engine-Invarianten sowie Replay-Gleichheit. Diese Zufallszüge sind ausschließlich ein Stresstest, keine Laufzeit-KI; es gibt keine Ollama-Aufrufe.

Der vorhandene Bericht `reports/antike-balance-audit-20261227.json` stammt aus dem Regelstand vor v0.4 und ist kein Balance-Ergebnis für die aktuellen Spielregeln. Für eine Auswertung von v0.5 den Audit mit dem folgenden Befehl neu ausführen.

```powershell
C:\Meridian\.venv\Scripts\python.exe balance_audit.py --seeds 1000 --stress-games 250 --max-seconds 3300 --out reports\antike-balance-audit.json
```

Der Bericht enthält Stichprobengrößen, Median, p95, Streuung und Ergebnisse nach Fraktion und Startposition. Bestehende Dateien werden ohne `--force` nicht überschrieben. Ein Zeitlimit erzeugt einen als unvollständig markierten Teilbericht.

`balance_seuchen.py` misst die Seuchenmechanik deterministisch ohne Modellaufrufe. Das Skript spielt Seeds 1–30 mit Kultur- und Seuchenregeln in fünf Spielweisen (umsichtig, massnahmen, bauten, brunnen, passiv) und zwei Szenarien (ohne und mit Weide) und zählt Krisenzüge sowie begonnene Krisen je 100 Stadtzüge. Die Werte stehen in [SEUCHEN.md](SEUCHEN.md), der Lauf hält sie in `reports/antike-seuchen-balance.json` fest.

## Bauplan in fünf Meilensteinen

| Phase | Umsetzung in VS Code | Smoke-Test und Abnahmekriterium |
|---|---|---|
| 1 · Regelkern | Mit rules/catalog.py und engine/game.py beginnen. Breakpoint in finish setzen. | `python -m unittest tests.test_game.Game.test_seed` liefert identische Starts und Folgezustände. Nach A ist B aktiv. |
| 2 · Sicht und Befehle | sight, legal, StateSerializer und ActionValidator verbinden. Vor apply anhalten und Kopie prüfen. | `python -m unittest tests.test_game.Game` prüft verborgene Änderungen, Aktionsverbrauch, Gold, Kampf, Handel, Sieg und API. |
| 3 · Modell | Profil, Prompt, Schema und decide verbinden. F5 starten und in _plan nach STRATEGY_GUARD.validate anhalten. | `python -m unittest tests.test_game.Agent` prüft Korrektur und Fallback. `python smoke_ollama.py` prüft vollständige Partien ohne Fallback. |
| 4 · Oberfläche | FastAPI starten, erste Runde wie oben spielen, Debug öffnen. | 221 Felder, verdeckte Gegner, Vorschau und Rücknahme prüfen. Nach zwei KI-Zügen beginnt Runde 2. Unter Debug enthält v nur die erlaubte Sicht. |
| 5 · Arena und Replay | Automatik starten, pausieren, zwei Frames zurück und wieder live gehen. | `python -m unittest tests.test_game.Replay` prüft Eroberung sowie 180 Einzelzüge bis zum Remis. Danach `python audit.py PARTIE_ID` mit der eigenen Arena ausführen. Jeder Frame muss übereinstimmen. |

Die Kurzbefehle der Tabelle setzen eine aktivierte virtuelle Umgebung voraus. Alternativ ersetze python wie im Schnellstart durch den vollständigen Interpreterpfad.

### Debug-Overlay lesen

In der Arena zeigt **Debug** den aktuellen Frame. Unter event.attempts stehen Modell, Dauer in Millisekunden, Ein- und Ausgabetokens, im Strategiemodus die ersten 512 Zeichen der Modellantwort sowie Fehler. Bei Transportfehlern fehlen Tokenwerte. event.reason ist die kurze öffentliche Zielbeschreibung. event.actions ist der tatsächlich ausgeführte Plan. Mit LOG_PROMPTS=1 erscheinen auch die Prompts. Im Menschenmodus werden gegnerische Ereignisse auf Akteur und Quelle reduziert. Die SQLite-Datei enthält trotzdem alle Zustände. Gib sie nur bewusst weiter.

### Annahmen, offene Entscheidungen und Release-Abnahme

- Lokales Einzelplatzspiel, vertrauenswürdiger Rechner, ein Uvicorn-Worker. Keine Konten, Netzfreigabe oder Mehrspieler-Isolation. Nur an 127.0.0.1 binden. Spielstände nur bei gestopptem Server sichern. Für Regeländerungen eine Kopie der Datenbank samt passendem Quellstand behalten. Keine automatischen Save-Migrationen.
- Bewusst kompakte Regeln. Die Standardkarte ist 17×13 odd-r mit Meer, Flüssen, Gebirgen, Wüsten und den Ertragsgeländen Aue, Forst, Salzpfanne und Ruinen. Alle Startstädte besitzen die gleiche Geländemischung; die übrigen Felder hängen vom Seed ab. Unbegrenzte wiederholte Handelsabschlüsse, Erstzugvorteil und schnelles Forschungsende im Balancing prüfen. Offene Erweiterungen sind faire Startzonen, Ablaufregeln für Friedensangebote und Mehrzugziele.
- Vor einer Freigabe auf der Zielhardware den Live-Test und mehrere komplette Arenen mit dokumentiertem Modellstand durchführen. Modellfehler, Fallback-Quote, Speicherbedarf, Tokenzahl und 95. Perzentil der Zugdauer erfassen. Vorgeschlagenes Ziel nach Warmlauf sind unter 5 % Fallbacks und unter 30 Sekunden pro Zug. Diese Werte sind Zielvorgaben ohne Messnachweis.
- Die Oberfläche in Firefox und Chromium mit Tastatur, 200 % Zoom und kleinen Fenstern prüfen. Offline-Tests decken keine visuelle Abnahme ab. Vor Distribution Abhängigkeiten samt transitiven Versionen für die Zielplattform einfrieren, Lizenzen prüfen, Save-Versionierung und Speicherbegrenzung für Protokolle ergänzen.
