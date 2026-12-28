# Meridian Antike – Projektstatus

Stand vom 28. Dezember 2026 auf `feature/antike-v04`. Ausgangspunkt ist v0.3, Commit `1f84123`.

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
