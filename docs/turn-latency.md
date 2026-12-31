# Rundenwechsel bei Seed 31415

## Browser

Ausgangspunkt war eine Kopie des Maya-Spielstands vor Runde 10 mit fünf Reichen und 475 Feldern. Ein isolierter Uvicorn-Server mit temporärer SQLite-Datenbank und ein Browser über CDP führten drei aufeinanderfolgende Rundenwechsel ohne neue menschliche Befehle aus. Gemessen wurde vom Aufruf der Zugende-Funktion bis zum aktuellen, freigegebenen Spielerzug. Das Abfrageintervall betrug 5 ms. Die Renderzeit ist die Summe synchroner Aufrufe von render(), ohne GPU-Zeit.

| Zielrunde | Vorher (ms) | Nachher (ms) | Rendern vorher / nachher (ms) |
|---|---:|---:|---:|
| 10 | 22.156 | 4.003 | 44 / 39 |
| 11 | 28.029 | 5.759 | 1.961 / 1.465 |
| 12 | 26.635 | 4.767 | 55 / 43 |
| Mittel | 25.607 | 4.843 | 687 / 516 |

Vorher wurden gültige Pläne ausgeführt und neue Modellanfragen durch einen festen Expansionsplan ersetzt. Das vermeidet schwankende Modelllaufzeiten. Mit demselben Ersatzplan lag eine Zwischenmessung nach den Cache-Änderungen bei 4.479 ms im Mittel und 5.446 ms maximal. Die letzte Messung nutzt die lokale Strategiewahl. Die drei Durchläufe sind eine Stichprobe bei wechselnder CPU-Last. Die Messung vor der Optimierung lief parallel zum Python-Profiling. Die Zahlen sind keine isolierte Messung einzelner Codeänderungen.

## Server

17 gespeicherte KI-Züge der Runden 10 bis 14 wurden jeweils vom vorhergehenden Zustand aus mit dem aufgezeichneten Plan ausgeführt. Beim einzigen Modell-Timeout ohne Plan wurde für den Zeitvergleich in beiden Versionen EXPAND eingesetzt. Mittelwerte in ms je KI-Zug. Die Ollama-Spalte enthält die tatsächlich protokollierten Zeiten inklusive Wiederholungen und ist im Browservergleich nicht enthalten. Die letzte Spalte zeigt die Ausgabe von json.dumps für den API-Frame. Die SQLite-Zeit umfasst die einmalige Serialisierung von Zustand und Replay-Ereignis sowie den Commit.

| Reich | Züge | Ollama vorher | Taktik + Validierung vorher / nachher | API-Ansicht vorher / nachher | SQLite vorher / nachher | JSON vorher / nachher |
|---|---:|---:|---:|---:|---:|---:|
| Ägypten | 5 | 13.578 | 2.113 / 211 | 413 / 74 | 9 / 11 | 1 / 2 |
| Persien | 4 | 53.336 | 1.819 / 203 | 428 / 78 | 8 / 11 | 1 / 1 |
| China | 4 | 0 | 1.960 / 168 | 426 / 77 | 8 / 8 | 1 / 1 |
| Israel | 4 | 13.692 | 1.972 / 181 | 667 / 96 | 24 / 10 | 1 / 3 |

## Engpässe

- In Runde 10 betrug die zusätzliche Modellwartezeit 94.829 ms. In menschlichen Partien erneuert die Engine Strategien lokal. Die Arena und direkte Gespräche verwenden weiter Ollama.
- Im ersten untersuchten Zug wurden 1.367.186 Distanzabfragen gezählt. Sichtbereiche werden jetzt aus begrenzten Hexzeilen berechnet. Geometrie, Gebietsansprüche und physische Handelswege verwenden begrenzte Caches mit unveränderlichen Schlüsseln. Bewegliche Daten wie Blockaden und Kriegszustände werden erneut ausgewertet.
- Separater cProfile-Lauf über dieselben 17 Züge, inklusive verschachtelter Aufrufe und Messaufwand. Mittlere Zeiten je Zug für Sicht 5.799 → 58 ms, Aktionsauswahl expand 2.397 → 212 ms, _destinations 35 → 5 ms und Erkundungsdistanzen 6 → 2 ms. Diese Werte dürfen weder addiert noch mit den unprofilierten Laufzeiten verrechnet werden.
- Vier feste UI-Pausen von je 350 ms entfielen. Audio und Kartenanimation laufen unabhängig von der Zugfreigabe. Jeder Fraktionszug behält sein eigenes Replay-Ereignis.

Bei erneuter lokaler Strategiewahl auf den 17 Ausgangszuständen blieben alle zwölf Routinezüge identisch. Vier Modellpläne und ein Timeout führten zu anderen Aktionen. Insgesamt entstanden 112 statt 105 Befehle ohne Zugende. Die Anzahl belegt die Aktivität, erlaubt aber keine Aussage über die langfristige Spielstärke.
