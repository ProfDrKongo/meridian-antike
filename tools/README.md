# Asset- und Test-Gate

Im Projektverzeichnis in PowerShell ausführen.

```powershell
$py = 'C:\Meridian\.venv\Scripts\python.exe'
& $py tools/audit_images.py
& $py -m tools.test_gate
node --test tests/*.test.mjs
```

Der schreibgeschützte Bild-Audit läuft auch als unittest in
`tests/test_image_tools.py`. Er prüft die Abschnitte images, sprites und units,
Fraktionsvarianten, Dateinamen mit exakter Schreibweise, WebP-Container
(RIFF, Länge, erster Chunk) und die zwölf Zuordnungen in TECH_IMAGES.
Die Containerprüfung ersetzt keine vollständige Dekodierung. Die beiden
geteilten Artworks sind Maurer → israel-bauarbeiter.webp und
Mechanik → china-han-pionier.webp. Modellpakete, Vendor-Beispiele und
negative Testassertionen werden separat gemeldet. Exit 0 bedeutet keine
blockierenden Funde, 1 bedeutet Befunde und 2 einen Lesefehler.

## Probelauf und Release-Schema

`& $py tools/build_unit_sprites.py --dry-run` dekodiert und skaliert
Inbox-Kandidaten im temporären Verzeichnis. Die Ausgabe nennt geänderte
Ziele. WebP-Dateien, Manifest und Quellen im Projekt bleiben unverändert.
`--delete-source` ist damit unzulässig. Mit `--test` laufen Audit und
Node-Tests gegen den veröffentlichten Bestand. Die geplanten Änderungen
durchlaufen vorher den gemeinsamen Schema-Check.

Build und Audit nutzen `tools/image_schema.py` für eindeutige JSON-Schlüssel,
endliche Zahlen, relative WebP-Pfade, Fraktionsvarianten und normierte
Fußanker. Inbox- und Archivverweise im Release-Manifest sind Fehler.
Beim Verpacken nur die registrierten Bilder und ihre benötigten UI- und
Modellressourcen mitgeben. Die ignorierte Inbox nicht mitkopieren.

## Inbox

- Laufzeitdateien liegen in `assets/images/` und sind in manifest.json
  registriert. Bereits konvertierte Dateien dort belassen. Die UI kann
  dieselbe Datei mehrfach verwenden.
- `assets/images/inbox/` ist ein lokaler, von Git ignorierter Arbeitsordner.
  Bei Bedarf anlegen. Nur neue oder bewusst zu ersetzende Rohbilder direkt
  hineinlegen. Pro normalisiertem Namen genau eine Quelle. Gleicher Name
  kann eine bestehende Ausgabe ersetzen.
- Originale nach Prüfung unter `inbox/converted/` aufbewahren. Kandidaten
  wie `*-1.webp` nach Inhaltsvergleich und Referenzprüfung unter
  `inbox/archive/` ablegen. Ein Namenssuffix allein beweist kein Duplikat.
  Der Build liest keine Unterordner. Der Audit ignoriert die Inbox und
  archivierte Duplikate. Er verschiebt und löscht keine Dateien.

```powershell
& $py tools/build_unit_sprites.py --size 512 --bottom-margin 0.04 --quality 90 --audit --test
```

`--audit` meldet verwaiste Dateien, defekte WebPs und fehlende Referenzen.
Ein Befund macht die Veröffentlichung rückgängig. Im Probelauf prüft
der Audit den vorhandenen Bestand. Der Import aktualisiert passende
Dateiverweise auch in Fraktionsvarianten und korrigiert veraltete
Pfade bei gleichem Schlüssel, wenn das alte Ziel fehlt.

Pillow ist für den Build erforderlich. Konvertierung im temporären Ordner,
danach Austausch pro geänderter Datei. Bei einem Fehler im Audit oder
Node-Test werden die vorherigen Dateien und das Manifest wiederhergestellt.
Neu angelegte Ausgaben werden entfernt. Während des Builds keine parallelen
Schreibzugriffe auf dieselben Dateien ausführen. Die Sicherung gilt für
reguläre Fehler und schützt nicht vor Prozessabbruch oder Stromausfall.
Quellen bleiben standardmäßig erhalten.
`--delete-source` löscht nach erfolgreichem Build und allen angeforderten
Prüfungen nur Quellen mit unverändertem Inhalt. Für eine Prüfung ohne
Konvertierung nur den Audit verwenden. Parameterfehler liefern 2,
Verarbeitungsfehler 1, fehlgeschlagene Prüfungen ihren Exit-Code.

## Python-Diagnose

`python -m tools.test_gate` führt unittest-Module aus dem Projektstamm aus.
Exit 1 signalisiert Laufzeit-, Import- oder Testfehler. Exit 2 signalisiert
unvollständige Abdeckung durch blockierte Module oder übersprungene Tests.
Ein fehlendes pytest allein verhindert den unittest-Lauf nicht.
Die Web- und Ollama-Integration benötigt die Pakete aus requirements.txt.
Für eine isolierte Stichprobe ohne site-packages und mit zwei ausgelassenen
Replay-Tests gilt folgender Befehl.

```powershell
& $py -S -m unittest tests.test_economy tests.test_strategy tests.test_hex tests.test_long_turns
```
