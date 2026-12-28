# Arbeitsanweisungen für Meridian Antike

Diese Anweisungen gelten für das gesamte Repository.

## Zusammenarbeit

- Nutze möglichst kleine, kostengünstige Modelle, sofern Modellauswahl und Delegation verfügbar sind.
- Reserviere leistungsstarke Modelle für Architekturentscheidungen, schwierige Fehler und die abschließende Qualitätskontrolle.
- Verteile unabhängige Aufgaben an Unteragenten, sofern verfügbar.
- Halte Statusberichte kurz und schreibe sie auf Deutsch.

## Spiel und Daten

- Bewahre die deterministische Spielengine. Derselbe Ausgangszustand und dieselben validierten Aktionen müssen denselben Folgezustand ergeben.
- Ollama gibt die Strategie vor. Prüfe das Strategie-JSON gegen das Schema. Die Engine setzt gespeicherte Pläne deterministisch um und validiert jede Aktionsfolge mit ActionValidator.run. Bewahre die Reproduzierbarkeit mit audit.verify(). Nach zwei Fehlversuchen darf der technische Fallback nur den Zug beenden (END_TURN).
- Erhalte bestehende Spielstände einschließlich älterer 9×9-Partien. Bewahre die Möglichkeit, sie zu laden und fortzusetzen.

## Arbeitsablauf

- Lege für jede neue Version einen separaten Git-Branch an.
- Verändere `main` nur mit ausdrücklicher Zustimmung des Nutzers.
- Dokumentiere Änderungen in `CHANGELOG.md`.
- Führe nach Änderungen die automatisierten Tests im Projektverzeichnis aus. Lokal lautet der Befehl `C:\Meridian\.venv\Scripts\python.exe -m unittest -v`.
