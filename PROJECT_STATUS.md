# Meridian Antike – Projektstatus

## v0.7 · Aufstieg der Hochkulturen

`feature/antike-v07-high-cultures` setzt auf dem Arbeitsstand `06af904` auf. Die sechs lokalen Vorarbeiten bleiben enthalten. Die neue Stadtökonomie verwendet weiterhin `economy_version=6` und ergänzt `culture_version=7`. Die API aktiviert beide. Der Python-Konstruktor `new_hex(seed, culture=True)` erzeugt diese Kombination, die Voreinstellung ohne Argument bleibt für bisherige v0.6-Referenztests erhalten.

- `rules/high_cultures.py` beschreibt die neuen Kataloge. `engine/culture.py` berechnet Stadtwerte, überprüft Bauvoraussetzungen und verwaltet Wartelisten, Grenzwachstum und Reichsziele. In `engine/game.py` laufen alle Aufträge über die bestehenden Aktions- und Abschlussregeln.
- `ui/high-cultures.mjs` ergänzt das Stadtmenü, `ui/world-civic.js` die 3D-Modelle. Bewegungen und Licht bleiben rein visuell. Gesundheit steht auch über `citySupply` zur Verfügung. Die Seuchenregeln sind getrennt.
- `tests/test_culture_balance.py` prüft alle 24 Startplatzbelegungen für Seed 19. Jedes Reich beginnt sechsmal an jeder Position und erreicht nach acht Runden mit Heiligtum und Brunnen die erste Erweiterung. Das misst den Zugang zum Ausbau. Langzeit-Siegquoten und weitere Seeds sind offen.
- Lokale Stichprobe mit 32 Wiederholungen, erste Menschenrunde, Seed 19. Der Median betrug 3,1 ms für die Aufbereitung der Ansicht und 3,5 ms für ein validiertes Zugende ohne Modellaufruf. Kein Browser- oder Netzwerkanteil.
- Live-Test mit vorgewärmtem `qwen2.5:7b`, Seed 19, vier Züge mit Replay. Im Mittel 1.030 Eingabe- und 39 Ausgabetokens, rund 21,2 s Modellzeit je Aufruf unter paralleler Testlast. Viermal EXPAND, kein Retry und kein Fallback. Nummerierte Stadtaufträge wurden gezielt mit simulierten Antworten geprüft.
- Alte Spielstände wurden an Kopien geprüft. 56 ließen sich laden und anzeigen. Wie bei `06af904` weichen 26 historische Replays beim strengen Zustandsvergleich ab. Die alten Frames wurden weder verändert noch durch neue Prüfregeln akzeptiert.

## v0.6 · Die Reiche erwachen

Branch `feature/antike-v06-economy` auf Basis von `feature/antike-v05-stable` (`372532c`).

- `engine/resources.py` erzeugt Vorkommen aus einem unabhängigen Seed, berechnet Versorgung und Boni und liefert sichtbare Daten. `engine/contracts.py` reserviert Exporte und verrechnet Importe.
- `engine/game.py` prüft BUILD und DEAL über die regulären legalen Aktionen. Neue Hexwelten tragen `economy_version=6`. Ältere Welten erhalten keine nachträglichen Lagerstätten.
- `ai/state.py` und `ai/ollama/client.py` filtern Wirtschafts- und Sichtdaten. `engine/strategy.py` übersetzt Aufträge in validierte Aktionen. `ui/resources.mjs` verbindet die Symbole und Vertragsansicht mit der 3D-Karte.
- Geprüft wurden alle Startplatzrotationen, alte und neue Baufolgen, Replay, eingeschränkte Sicht, illegale Modellantworten und die echte erste Ollama-Runde mit vier Reichen.
- Offen bleiben die spätere Kampagnenintegration der Seuchen und langfristige Balancevergleiche mit aktiver Wirtschaft. Der bisherige feste Balanceablauf baut keine Betriebe. Bereits vor v0.6 abweichende historische Replays werden weiterhin als Abweichung gemeldet.

## Historischer Stand v0.4

## Entwicklung v0.4

Städte tragen regionale Namen und wechseln bei 3 und 6 Bevölkerung ihre Darstellung. Das Diplomatiefenster zeigt die Herrscher. Die [Seuchenvorschau](ui/seuchen.html) ist ein getrenntes Planspiel. Die [Kampagnenregeln](SEUCHEN.md) sind ein Entwurf.

## Entwicklungsstand v0.3

- Neue Partien starten auf 17 × 13 Hexfeldern im odd-r-Layout. Ältere 9 × 9-Quadratkarten bleiben spielbar.
- Ägypten, Persien und China besitzen eigene Technologien, Einheiten und Gebäude. Die Spielregeln einschließlich Diplomatie beschreibt [ANTIKE.md](ANTIKE.md).
- Im Menschenmodus begrenzt die Sicht des eigenen Reichs die angezeigten Informationen. Die KI-Arena zeigt die gesamte Karte. Die Oberfläche unterstützt Zoom und Verschieben.
- 42 automatisierte Tests bestanden. Die Erzeugung einer Karte mit 221 Feldern wurde zusätzlich mit Seed 19 geprüft.

## Architektur

| Bereich | Zuständigkeit |
| --- | --- |
| `ui/` | Browseroberfläche und Kartensteuerung. Der Browser merkt sich die Partie unter `localStorage.antike`. |
| `app.py` | FastAPI stellt die Oberfläche bereit. `POST /new` startet eine Partie, `GET /frame` lädt einen Zustand und `POST /step` verarbeitet einen Zug oder eine Vorschau. |
| `engine/game.py` und `rules/` | Die Engine erzeugt die Karte aus einem Seed. Der ActionValidator prüft Aktionen und berechnet den Folgezustand anhand der Spielregeln. |
| `ai/state.py` und `ai/ollama/` | Ollama erhält die gefilterte Sicht des aktiven Reichs. Der Client prüft JSON und Zuglegalität. Nach zwei Fehlversuchen setzt das Reich aus. |
| `saves/antike.db` und `audit.py` | SQLite speichert Zustand und Ereignis je Partie und Zug. Das Audit spielt die gespeicherten Aktionen erneut ab und vergleicht die Zustände. |

## Offene Aufgaben

- [ ] In einer neuen KI-Arena die Hexkarte im Browser prüfen. Auf Feldgrenzen, Beschriftungen, Zoom und Verschieben achten.
- [ ] Mit laufendem Ollama über `smoke_ollama.py` drei echte KI-Züge prüfen und die Ergebnisse dokumentieren.
- [ ] Eine Kopie eines älteren 9 × 9-Spielstands laden und fortsetzen. Die Zugfolge mit `audit.py PARTIE_ID` prüfen.
- [ ] Die Starlette-Warnung zur veralteten httpx-Nutzung im TestClient bei der nächsten Abhängigkeitsprüfung klären.
