# Meridian · Antike v0.3

Die drei Reiche werden intern als `A`, `B`, `C` geführt und in `rules/personas.json` als Ägypten (Memphis), Persien (Susa) und China (Chang’an) beschrieben. Die Karte bleibt fiktiv. Namen und Profile sind Thema, keine historische Simulation. v0.3 startet standardmäßig mit einer 17×13-Hexkarte im odd-r-Layout; das frühere 9×9-Quadrat bleibt als Legacy-Format erhalten.

## Karte, Gelände und Sicht

Die Standardkarte hat 221 Felder, bis zu sechs Nachbarn je Feld und die Feldnummer `17 × y + x`. Unpassierbares Meer und Gebirge, Wüste und Fluss sowie die Ertragsgelände Aue, Forst, Salz und Glas werden aus dem Seed erzeugt. `new(seed)` und ältere Spielstände verwenden weiterhin das 9×9-Quadrat mit vier Nachbarn und sind ausdrücklich Legacy, nicht der neue Standard.

Im Menschenmodus zeigt der Nebel nur aktuell sichtbares Gelände und sichtbare Einheiten; nicht sichtbare gegnerische Städte, Gebäude und Ereignisdetails werden herausgefiltert. Kontakte und bekannte Diplomatie bleiben erhalten. Die UI bietet `+`/`−`, Mausrad und Kartenknöpfe zum Zoomen, Ziehen zum Schwenken sowie Zwei-Finger-Zoom/-Schwenk; `⊞` passt die Karte ein und `Pos1` stellt die Übersicht her.

## Reichsspezifische Regeln

| Reich | Forschung | Einheit | Gebäude | Werte im Code |
|---|---|---|---|---|
| Ägypten (`A`) | Wagenbau (12, benötigt Bogen) | Streitwagen: 14 Arbeit, 5 Gold, 6 Schaden, Reichweite 1 | Nilometer: 12 Arbeit, 4 Gold | Aue im Stadtgebiet +2 Nahrung. Nilometer mit Aue +2 Arbeit. Neue Stadt 14 HP. Schütze 5 statt 4 Gold |
| Persien (`B`) | Reichsstraße (12, benötigt Bogen) | Unsterbliche: 12 Arbeit, 4 Gold, 5 Schaden, Reichweite 1 | Satrapenpalast: 12 Arbeit, 4 Gold | Bote sieht 4 Felder weit statt 3. Siedler 8 statt 14 Arbeit und 6 statt 5 Gold. Neue Stadt 10 HP. Palast +2 Gold |
| China (`C`) | Mechanik (12, benötigt Bogen) | Armbrustschütze: 15 Arbeit, 5 Gold, 4 Schaden, Reichweite 2 | Akademie: 12 Arbeit, 4 Gold | Schütze 9 statt 12 Arbeit. Siedler 17 statt 14 Arbeit. Jede vierte Runde +1 Wissen. Akademie +1 Wissen |

Die Engine lässt jedes Reich nur seine eigenen Spezialtechnologien, -einheiten und -gebäude produzieren. Jede Stadt hat einen gemeinsamen Bauplatz für Aufträge. Jedes Gebäude lässt sich einmal pro Stadt errichten. Sein Bonus gilt ab dem nächsten eigenen Zug nach Fertigstellung. Bei einer Eroberung werden Gebäude und laufender Auftrag der Stadt gelöscht. Die neue Stadt beginnt mit 6 HP. Die übrigen Einheiten-, Terrain-, Diplomatie- und Siegregeln stehen in `rules/catalog.py` und `engine/game.py`.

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

Pro Nachbar ist je Zug ein Kontakt möglich. `WAR` wirkt sofort und löscht offene Angebote des Paars; gegenseitiges `PEACE` beendet den Krieg. Gegenseitiges `TRADE` im Frieden gibt beiden drei Gold. Angebote bleiben bis Annahme oder Zustandswechsel bestehen. In der UI zeigt das Diplomatie-Panel Kontakte, Krieg, Frieden und Handelsangebote; im Nebel bleiben bereits bekannte Kontakte sichtbar, ohne gegnerische Kartendetails preiszugeben.

## Prüfung

```bash
python3 -m unittest tests.test_antike tests.test_v02
python3 balance.py
```

`tests/test_antike.py` prüft Einkommen, Sicht, Start-HP, Persiens Siedler, Chinas Rundeneinkommen, UI-Sichtschutz und die Referenzmessung. `tests/test_v02.py` prüft die Spezialkataloge, Kosten, Gebäudeproduktion, Einkommen nach Fertigstellung, Spawn, Kampf, Sichtschutz und HTTP-Preview/Commit. Der vollständige Lauf ist:

```bash
python3 -m unittest discover -v
```

`balance.py` ruft für jedes Reich `measure(new(seed, pos), c)` über 5 Seeds und 6 Permutationen der Startstädte auf. Diese Aufrufe sind absichtlich das Legacy-Quadrat; sie messen nicht die neue Hex-Geometrie. Es gibt keine Modellaufrufe und keine automatische Gegnersteuerung: gemessen werden getrennte Siedler-/Schützen-Bauzeiten und eine friedliche Ein-Stadt-Forschung bis Signal. Die Messung ist ein reproduzierbarer Regelvergleich, kein Nachweis gleicher Siegchancen. `expansion_benchmark` ist eine weitere feste, isolierte Forschungs-/Baufolge auf der neuen Hexkarte mit Seed 19.

## Lokaler Betrieb

Aus diesem Ordner starten:

```bash
python3 -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Die API speichert Frames in `saves/antike.db`. Der Browser verwendet `localStorage.antike`. Für den Menschenmodus werden gegnerische Ereignisdetails und nicht sichtbare Gebäude herausgefiltert. Für die Arena zeigt die UI den vollständigen Beobachterstand. `audit.py PARTIE_ID` führt alle gespeicherten Aktionen ab Frame 0 erneut aus und vergleicht jeden Zustand.

## Ollama-Abnahme

Ollama läuft separat auf `127.0.0.1:11434`. Mit `ollama pull qwen2.5:7b` und `python3 smoke_ollama.py` werden drei aufeinanderfolgende KI-Züge getestet. Der Client übergibt Profil, erlaubte Forschung, Terrain, die eigene Spezialität und das eigene Gebäude. Die KI erhält nur die gefilterte Sicht aus `ai/state.py`. Das JSON-Schema und die Legalität werden lokal geprüft. Nach zwei fehlerhaften Versuchen setzt der Fallback nur `END_TURN`. Konfiguration: `MODEL`, `TIMEOUT` (1–180 s, Standard 45), `KEEP_ALIVE` (Standard `10m`), `CONCURRENCY` (1–3, Standard 1) und `LOG_PROMPTS`.
