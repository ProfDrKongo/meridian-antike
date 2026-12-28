# Nachtbericht: Zivilisations-, Gebäude-, Wunder- & Grafik-Ausbau

## 1. Neue Basis-Einheiten & Forschungen
| Name | Arbeit | Gold | Schaden | Reichweite | Forschung | Effekt |
|---|---:|---:|---:|---:|---|---|
| `Reiter` | 16 | 5 | 5 | 1 | `Reiterei` (24 Wissen, ab `Bogen`) | Schnelle Kavallerie (2 Felder Bewegung) |
| `Katapult` | 18 | 6 | 7 | 2 | `Belagerung` (34 Wissen, ab `Maurer`) | Belagerungsgerät (+2 Schaden gegen Städte) |

Bestehende Basis-Einheiten (`Wache`, `Bote`, `Siedler`, `Bauarbeiter`, `Schütze`) blieben für Determinismus und Alt-Saves unverändert.

## 2. Einzigartige Sondereinheiten (je 2 pro Volk, exklusiv)
- **Ägypten (`A`):**
  - `Streitwagen` (`Wagenbau`) – 2 Felder Bewegung auf Aue/Wüste
  - `Nil-Bote` (`Optik`) – Sichtweite 4, 2 Felder Bewegung ab Fluss/Aue
- **Persien / Achämeniden (`B`):**
  - `Unsterbliche` (`Reichsstraße`) – 10 max LP, +1 LP Regeneration pro Runde
  - `Königsbote` (`Reiterei`) – 2 Felder Bewegung, 3 auf Straßen, Sichtweite 4
- **China / Han-Dynastie (`C`):**
  - `Armbrustschütze` (`Mechanik`) – +1 Angriffsschaden, Reichweite 2
  - `Han-Pionier` (`Maurer`) – 2 Felder Bewegung, kann immer bauen und ziehen im selben Zug

## 3. Basis- & Sondergebäude
| Gebäude | Arbeit | Gold | Forschung | Effekt |
|---|---:|---:|---|---|
| `Kornspeicher` | 10 | 3 | – | +2 Nahrung / Runde |
| `Bibliothek` | 14 | 4 | `Archiv` | +2 Wissen / Runde |
| `Markt` | 14 | 4 | `Gilde` | +2 Gold / Runde |
| `Kaserne` | 12 | 3 | – | Neue Einheiten starten mit +2 max LP (`bonus_hp`) |
| `Stadtmauer` | 14 | 4 | `Maurer` | +6 max Stadt-LP & +2 Verteidigung |
| `Aquädukt` | 16 | 5 | `Maurer` | +3 Nahrung / Runde |
| `Nilometer` (Ägypten) | 12 | 4 | `Wagenbau` | +2 Arbeit mit Aue/Fluss im Stadtgebiet |
| `Satrapenpalast` (Persien) | 12 | 4 | `Reichsstraße` | +2 Gold / Runde |
| `Akademie` (China) | 12 | 4 | `Mechanik` | +1 Wissen / Runde |

## 4. Weltwunder (weltweit einmalig über `w["wonders_built"]`)
| Weltwunder | Arbeit | Gold | Forschung | Globaler Effekt |
|---|---:|---:|---|---|
| `Große Pyramiden` | 42 | 10 | `Maurer` | +2 Nahrung & +1 Arbeit in allen eigenen Städten |
| `Große Bibliothek` | 40 | 10 | `Archiv` | +3 Wissen / Runde im gesamten Reich |
| `Hängende Gärten` | 38 | 10 | `Maurer` | +2 Nahrung in allen Städten & +1 Heilung / Runde |
| `Apadana von Persepolis` | 40 | 12 | `Gilde` | +4 Gold / Runde & +1 Beziehung zu bekannten Reichen |
| `Terrakotta-Armee` | 44 | 12 | `Bogen` | +1 Kampfschaden für alle eigenen Einheiten |
| `Große Mauer` | 42 | 10 | `Maurer` | +4 max Stadt-LP & +2 Verteidigung in allen Städten |
| `Großer Leuchtturm` | 38 | 10 | `Optik` | +2 Gold in Küstenstädten & +1 Bewegung für Boten/Reiter |
| `Seidenstraßen-Tor` | 40 | 10 | `Gilde` | +2 Gold pro eigener Stadt |

Bei Fertigstellung wird `w["wonders_built"][name]` gesetzt, der Bau in allen fremden/anderen Städten abgebrochen und das eingesetzte Gold erstattet.

## 5. Grafik-Mapping & Fallbacks (`assets/images/` Audit)
- **Vorhandene Raster-Sprites (ohne tote Pfade):**
  - Ägypten (`A`): `siedler.png`, `bauarbeiter.png`, `wache.png`, `bote.png`, `Pharao (Memphis).jpeg`
  - Persien (`B`): `Perser-Siedler.jpeg`, `Perser-Bauarbeiter.jpeg`, `Perser-Wache.jpeg`, `Perser-Bote.jpeg`, `Schah (Susa).jpeg`
  - China (`C`): `China-Siedler.jpeg`, `China-Bauarbeiter.jpeg`, `China-Wache.jpeg`, `China-Bote.jpeg`, `Han-Kaiser (Chang'an).jpeg`
- **Vektor- & Icon-Fallbacks (`ui/meridian_screens.js` & `ui/pieces.js`):**
  - Deterministischer Resolver `MeridianScreens.resolveUnitAsset(kind, civ)` liefert entweder das vorhandene Raster-Sprite oder den Vektor-/Icon-Fallback (`Reiter`, `Katapult`, `Streitwagen`, `Nil-Bote`, `Unsterbliche`, `Königsbote`, `Armbrustschütze`, `Han-Pionier`).
  - Karten-Rendering verbessert mit weichem Bodenschatten, Fraktions-Akzentring, Auswahl-Highlight, Verschanzungs-Badge und gedimmtem `used`-Zustand.
  - Eigene Icons für alle Gebäude (`BUILDING_ICONS`) und Weltwunder (`WONDER_ICONS`) im Stadtmenü.

## 6. Geänderte Dateien
- `rules/catalog.py`, `rules/antike.py`
- `engine/game.py`, `ai/state.py`, `ai/ollama/turn.schema.json`, `app.py`, `audit.py`
- `ui/meridian_screens.js`, `ui/pieces.js`, `ui/game.js`, `ui/style.css`
- `tests/test_civ_content.py`
- `reports/night_civ_expansion.md`

## 7. Testergebnisse
- `node --check` (`meridian_screens.js`, `pieces.js`, `game.js`): **OK**
- Python-Testsuite (`test_civ_content`, `test_antike`, `test_difficulty`, `test_diplomacy_chat`, `test_hex_api`, `test_v04`, `test_game`, `test_mechanics`, `test_worker`): **86/86 OK** (5,79 s)
