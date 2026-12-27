# Meridian · Antike

Die Auswahl neben dem Seed gilt beim Start einer neuen Menschenpartie. Die Zugfolge bleibt Ägypten, Persien, China. Bei Persien einmal, bei China zweimal auf KI-Zug klicken, bevor du selbst beginnst. In der Arena spielen alle drei. Die Städtenamen sind thematische Residenzen im Profil. Die Spielkarte bleibt fiktiv. Die Reiche sind von unterschiedlichen Epochen inspiriert. Boni und Nachteile sind Spielregeln.

| Reich | Stärke | Preis |
|---|---|---|
| Ägypten · Memphis | Eine oder mehrere eigene Auen geben zusammen 2 zusätzliche Nahrung je Stadt und Runde. Neue Städte beginnen mit 14 HP. | Schützen kosten 5 statt 4 Gold. Ohne Aue entfällt der Nahrungsbonus. |
| Persien · Susa | Boten sehen 4 statt 3 Felder weit. Siedler kosten 8 statt 14 Arbeit. | Siedler kosten 6 statt 5 Gold. Neue Städte starten mit 10 HP. |
| China · Chang’an | Schützen kosten 9 statt 12 Arbeit. In jeder vierten Runde erhält das Reich einmalig 1 zusätzliches Wissen. | Siedler kosten 17 statt 14 Arbeit. |

Eroberte Städte starten weiterhin mit 6 HP. Kosten gelten auch für die KI. Die Standardwerte aus dem Grundspiel werden durch actualUnitCosts ersetzt. Alle Startgebiete haben zwei Auen, einen Forst, ein Salz- und ein Glasfeld. Die übrigen Felder und die Verteilung im Ring hängen vom Seed ab.

## Erste Messung

Starte balance.py mit der bestehenden virtuellen Umgebung. Das Skript misst jedes Reich einzeln mit fünf Seeds und sechs Permutationen der Startfelder. Es simuliert getrennte Bauaufträge und einen friedlichen Ein-Stadt-Forschungsverlauf mit Archiv, Bogen, Gilde, Optik und Signal. Keine Modellaufrufe und keine automatische Gegnersteuerung. Die Bauproben für Schützen beginnen mit freigeschaltetem Bogen bei Bevölkerung 1.

| Reich | Siedler ab Runde 1 | Bevölkerung nach 12 Runden | Signal |
|---|---:|---:|---:|
| Ägypten | 2 Runden | 5 | Runde 31 |
| Persien | 1 Runde | 4 | Runde 31 |
| China | 3 Runden | 4 | Runde 30 |

Bei 8 Arbeit brauchen alle Schützen zwei Runden. Ab 9 Arbeit schafft China es in einer Runde. Bei 12 Arbeit entfällt dieser Zeitvorteil. Die 30 Varianten je Reich haben gleiche Grundversorgung. Die Messung prüft die Auslegung der Regeln. Sie belegt keine gleichen Siegquoten. Besonders Persiens früher Siedler kann durch zusätzliche Städte den Forschungsbonus Chinas übertreffen.

## Betrieb

Die alte README beschreibt die Basisversion. Für diese Kopie gelten die neuen Reichsnamen, saves/antike.db und der Browser-Schlüssel localStorage.antike. Spiele mit einem Worker. Beende den alten Server vor dem Wechsel. Die ursprüngliche Umgebung wird wiederverwendet. Für F5 in VS Code den Interpreter des ursprünglichen Projekts auswählen. In der neuen Kopie gibt es keine eigene .venv. Starte die Tests aus dem neuen Ordner. Der alte Projektordner bleibt als Rückweg erhalten.
