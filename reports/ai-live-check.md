# Lokaler KI-Check

`python live_ai_check.py` schreibt das Zugprotokoll in `reports/ai-live-check.json`.
Temporäre Datenbank, Seed 19, small, knight, Kultur aktiv, vier KI-Reiche.
Ollama lokal auf CPU, qwen2.5:7b (845dbda0ea48), Kontext 4096. Laufzeiten
sind maschinenabhängig. Das Protokoll enthält pro Zug auch die bekannte Reichsliste.

## Freie Partie

- 10 Runden, 40 gültige Aktionslisten, 40 durch audit.verify bestätigte Züge.
  15 Modellpläne, 23 reguläre Planausführungen, 2 Fallbacks (C in Runde 5 und 6).
- 22 Anfragen einschließlich 5 Wiederholungen. Alle 21 erhaltenen Antworten
  erfüllten das Strategieschema. Sechs enthielten semantisch ungültige
  Stadtaufträge. Ein Timeout (B, Runde 6, schema=null) wurde erfolgreich wiederholt.
- Je Anfrage einschließlich Timeout lag der Median bei 25,67 s, P95 bei 43,84 s
  (nächster Rang), Maximum bei 45 s. Parallel liefen zeitweise Tests.
- Erster Kontakt B/D in Runde 2, bis Runde 8 alle sechs Paare.
  Alle angenommenen Pläne waren EXPAND. 15 direkte Forschungsaktionen,
  keine mehrstufigen Ziele oder Handelsabschlüsse aus eigener Initiative.
- Der Lauf enthält die Forschungskorrektur. Erst danach wurde der Hinweis für
  ungültige Stadtaufträge präzisiert. Seine Wirkung auf die Fehlerquote ist offen.

## Kontrollierte Integration

Chrome mit vorbereiteter Marktlage und geskripteter Modellantwort für Persien.
Nach Annahme in F2 zeigte die Bilanz einen Export Eisen und einen Import Seide.
Nach dem Erstgruß an China über F4 stand die Beziehung auf +3 und der Vertrag
mit Persien lief weiterhin fünf Runden. Ablehnung und Kündigung sind separat
durch automatisierte Tests abgedeckt.

Zusätzliche Live-Aufträge über ai.decide mit einer weiteren Nutzernachricht,
getrennt von der freien Partie. Alle fünf Antworten bestanden die Schema-
und Aktionsprüfung ohne Wiederholung.

- Seed 19, Ziel Belagerung (15,468 s) ergab RESEARCH_TARGET. Der Regressionstest
  prüft den Einstieg über Maurer und das Fortsetzen der Warteschlange.
- Mit tests.test_trade_diplomacy.market() wählte das Modell beim Auftrag zum
  Warentausch nur die Reichs-ID und damit TRADE (26,594 s und 25,250 s).
  Es gab kein offenes Warenangebot zur Annahme.
- Auf frischem Markt mit expliziter Vorgabe der target-Felder DEAL:B:Eisen:Seide
  und DEAL:A:Eisen:Seide entstanden Angebot und Annahme (6,875 s und 11,704 s).
  Vertrag aktiv bis Runde 6. Die selbständige Wahl des passenden Vertragstyps
  bleibt bei diesem Modell unzuverlässig.
