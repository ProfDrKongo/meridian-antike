# Meridian · Antike v0.2

Die drei Reiche werden intern als `A`, `B`, `C` geführt und in `rules/personas.json` als Ägypten (Memphis), Persien (Susa) und China (Chang’an) beschrieben. Die Karte bleibt fiktiv. Namen und Profile sind Thema, keine historische Simulation.

## Reichsspezifische Regeln

| Reich | Forschung | Einheit | Gebäude | Werte im Code |
|---|---|---|---|---|
| Ägypten (`A`) | Wagenbau (12, benötigt Bogen) | Streitwagen: 14 Arbeit, 5 Gold, 6 Schaden, Reichweite 1 | Nilometer: 12 Arbeit, 4 Gold | Aue im Stadtgebiet +2 Nahrung. Nilometer mit Aue +2 Arbeit. neue Stadt 14 HP. Schütze 5 statt 4 Gold |
| Persien (`B`) | Reichsstraße (12, benötigt Bogen) | Unsterbliche: 12 Arbeit, 4 Gold, 5 Schaden, Reichweite 1 | Satrapenpalast: 12 Arbeit, 4 Gold | Bote sieht 4 Felder weit statt 3. Siedler 8 statt 14 Arbeit und 6 statt 5 Gold. neue Stadt 10 HP. Palast +2 Gold |
| China (`C`) | Mechanik (12, benötigt Bogen) | Armbrustschütze: 15 Arbeit, 5 Gold, 4 Schaden, Reichweite 2 | Akademie: 12 Arbeit, 4 Gold | Schütze 9 statt 12 Arbeit. Siedler 17 statt 14 Arbeit. jede vierte Runde +1 Wissen. Akademie +1 Wissen |

Die Engine lässt jedes Reich nur seine eigenen Spezialtechnologien, -einheiten und -gebäude produzieren. Jede Stadt hat einen gemeinsamen Bauplatz für Aufträge. Jedes Gebäude lässt sich einmal pro Stadt errichten. Sein Bonus gilt ab dem nächsten eigenen Zug nach Fertigstellung. Bei einer Eroberung werden Gebäude und laufender Auftrag der Stadt gelöscht. die neue Stadt beginnt mit 6 HP. Die übrigen Einheiten-, Terrain-, Diplomatie- und Siegregeln stehen in `rules/catalog.py` und `engine/game.py`.

## Eröffnungsvergleich

Mit Seed 19, einer Hauptstadt, ruhigen Nachbarn und dem Forschungsweg Bogen → Spezialtechnik → Archiv → Gilde → Optik → Signal ergibt der feste Testlauf folgende Runden der Fertigstellung.

| Reich | Technik | Gebäude | Einheit | Signal |
|---|---:|---:|---:|---:|
| Ägypten | 8 | 10 | 12 | 37 |
| Persien | 8 | 10 | 12 | 37 |
| China | 8 | 10 | 12 | 31 |

Der frühere Sieg Chinas in diesem Szenario ergibt sich aus der Akademie und dem regelmäßigen Forschungsbonus. Zusätzliche Städte, Militär und Handel können das Ergebnis ändern. Die Spezialtechnik ist für Signal optional. Die feste Testfolge wird im Spiel nie als Gegnerstrategie eingesetzt.

## Prüfung

```bash
python3 -m unittest tests.test_antike tests.test_v02
python3 balance.py
```

`tests/test_antike.py` prüft Einkommen, Sicht, Start-HP, Persiens Siedler, Chinas Rundeneinkommen, UI-Sichtschutz und die Referenzmessung. `tests/test_v02.py` prüft die Spezialkataloge, Kosten, Gebäudeproduktion, Einkommen nach Fertigstellung, Spawn, Kampf, Sichtschutz und HTTP-Preview/Commit. Der vollständige Lauf ist:

```bash
python3 -m unittest discover -v
```

`balance.py` ruft für jedes Reich `measure(new(seed, pos), c)` über 5 Seeds und 6 Permutationen der Startstädte auf. Es gibt keine Modellaufrufe und keine automatische Gegnersteuerung: gemessen werden getrennte Siedler-/Schützen-Bauzeiten und eine friedliche Ein-Stadt-Forschung bis Signal. Die Messung ist ein reproduzierbarer Regelvergleich, kein Nachweis gleicher Siegchancen. `expansion_benchmark` ist eine weitere feste, isolierte Forschungs-/Baufolge.

## Lokaler Betrieb

Aus diesem Ordner starten:

```bash
python3 -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Die API speichert Frames in `saves/antike.db`. der Browser verwendet `localStorage.antike`. Für den Menschenmodus werden gegnerische Ereignisdetails und nicht sichtbare Gebäude herausgefiltert. Für die Arena zeigt die UI den vollständigen Beobachterstand. `audit.py PARTIE_ID` führt alle gespeicherten Aktionen ab Frame 0 erneut aus und vergleicht jeden Zustand.

## Ollama-Abnahme

Ollama läuft separat auf `127.0.0.1:11434`. Mit `ollama pull qwen2.5:7b` und `python3 smoke_ollama.py` werden drei aufeinanderfolgende KI-Züge getestet. Der Client übergibt Profil, erlaubte Forschung, Terrain, die eigene Spezialität und das eigene Gebäude. die KI erhält nur die gefilterte Sicht aus `ai/state.py`. Das JSON-Schema und die Legalität werden lokal geprüft. Nach zwei fehlerhaften Versuchen setzt der Fallback nur `END_TURN`. Konfiguration: `MODEL`, `TIMEOUT` (1–180 s, Standard 45), `KEEP_ALIVE` (Standard `10m`), `CONCURRENCY` (1–3, Standard 1) und `LOG_PROMPTS`.
