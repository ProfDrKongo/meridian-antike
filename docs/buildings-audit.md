# Gebäude-, Wunder- & Einheiten-Audit (Tautologien & Redundanzen)

Stand: 2026-12-30 · Branch: `feature/antike-night-run`  
Geprüfte Quellen: `rules/antike.py`, `rules/high_cultures.py`, `rules/disease.py`, `app.py`, `ui/project-info.mjs`.

---

## 1. Bereinigte Tautologien & schwache Texte (`rules/antike.py`)

| Eintrag | Vorher | Problem | Nachher |
| --- | --- | --- | --- |
| `Streitwagen` | „Ägyptens Elite-Streitwagen (2 Felder auf Aue/Wüste)“ | Wortdopplung (`Streitwagen` → `Elite-Streitwagen`) | „Ägyptens schneller Kriegswagen (2 Bewegung auf Aue/Wüste)“ |
| `Schleuderer` | „Israels Steinschleuderer (RW 2, schnell auf Hügel/Wüste, …)“ | Wortdopplung (`Schleuderer` → `Steinschleuderer`) | „Israels Fernkämpfer (RW 2, mobil auf Hügel/Wüste, +1 Schaden von/auf Hügel)“ |
| `Wache` | „Robuste Infanterie für Angriff und Stadtverteidigung“ | Zu unspezifisch | „Linieninfanterie für Stadtverteidigung und Nahkampf (8 LP, RW 1)“ |
| `Bote` | „Schneller Aufklärer mit großer Sichtweite“ | Ohne Rollenbezug | „Aufklärer mit weiter Sicht für frühe Erkundung (RW 1)“ |
| `Bauarbeiter` | „Errichtet Bauernhöfe, Bergwerke und Straßen“ | Unvollständig | „Zivilist für Höfe, Bergwerke, Bewässerung, Straßen und Rodung“ |
| `Nilometer` | „+2 Arbeit & +1 Wissen mit Aue/Fluss im Stadtgebiet“ | Reichsvariante fehlte | Ergänzt um Hinweis auf *Nilometer-Nothilfe (4 Nahrung, ohne Baupause)* |
| `Satrapenpalast` | „+2 Gold pro Runde“ | Identischer Grundtext zu `Markt` | Ergänzt um *vergünstigt Nachbarschaftshilfe (1 statt 3 Gold)* |
| `Akademie` | „+1 Wissen pro Runde“ | Schwächer als `Bibliothek` ohne Kontext | Ergänzt um *vergünstigt Seuchen-Vorsorge (2 statt 4 Gold)* |
| `Lehrhaus` | „+1 Wissen & +1 Gold (+1 Arbeit mit Hügel oder Gebirge…)“ | Reichsvariante fehlte | Ergänzt um *Lehrhaus-Nothilfe (1 Gold, ohne Baupause)* |

---

## 2. Echte Engine-/Katalog-Überlappungen (explizit dokumentiert, nicht versteckt)

1. **`Brunnen` (Doppeldefinition zwischen `rules/high_cultures.py` und `rules/disease.py`)**:
   - In `rules/high_cultures.py` liefert `Brunnen`: `+1 Gesundheit, +1 Versorgung` (Kosten `12 Arbeit`, Unterhalt `0`, Materialbonus `Stein`).
   - In `rules/disease.py` liefert `Brunnen`: `+25 Hygiene` (Kosten `10 Arbeit` nur ohne Kulturspiel).
   - **Anzeige-Bug in `app.py` (`view`)**: `effects = {**disease.EFFECTS, **effects}` überschrieb bisher den Text `+25 Hygiene` im Standard-Tooltip durch den Kultur-Effekttext. Das neue `(i)`-Info-Modal (`ui/project-info.mjs`) zeigt jetzt **beide** Wirkungen getrennt an (`Gesundheit +1`, `Versorgung +1`, `Seuchenschutz +25 Hygiene`).
2. **Namenskollision `Archiv` (Technologie vs. Gebäude)**:
   - `Archiv` existiert sowohl als Technologie (`rules/catalog.py`) als auch als Hochkultur-Gebäude (`rules/high_cultures.py`, Voraussetzung: Tech `Archiv`). Im `(i)`-Modal sind Kategorie (`Gebäude`) und Voraussetzung (`Technologie: Archiv`) klar getrennt ausgewiesen.
3. **`Satrapenpalast` vs. `Markt` & `Akademie` vs. `Bibliothek`**:
   - Rein über die Basiszahlen waren `Satrapenpalast` (`+2 Gold/R`) und `Markt` (`+2 Gold/R`) identisch; `Akademie` (`+1 Wissen/R`) wirkt schwächer als `Bibliothek` (`+2 Wissen/R`). Durch die explizite Dokumentation der jeweiligen Reichsvarianten (Persien: Nachbarschaftshilfe `1 Gold`, China: Seuchen-Vorsorge `2 Gold`) hat jedes Spezialgebäude einen klaren strategischen Eigenwert.
4. **`Kornspeicher` vs. `Aquädukt` vs. `Lagerhaus`**:
   - Alle drei liefern Nahrung (`+2` / `+3` / `+2`). `Lagerhaus` unterscheidet sich durch `+2 Versorgung` und `Holz`-Materialbonus; `Aquädukt` setzt die Technologie `Maurer` voraus und bringt die höchste reine Wachstumsrate (`+3 Nahrung/R`).

Alle bestehenden Kosten-, Balance- und Engine-Werte blieben unverändert.
