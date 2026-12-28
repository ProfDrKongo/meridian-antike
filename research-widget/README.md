# Forschungsbaum · unabhängiger UI-Baustein

Öffne index.html im Browser. Die Vorschau arbeitet mit fiktiven Daten und hat keinen Serverzugriff.

Integration nach Abnahme des Vier-Reiche-Branches. CSS und JS lokal laden. Bei jedem Rendern mount mit dem passenden Reichskatalog neu aufrufen. In der menschlichen Partie nur bestätigte eigene Optionen und einen Callback zur vorhandenen Befehlsschleife übergeben. Im Beobachtermodus und im Replay keine Aktionen übergeben. Kein neuer API-Endpunkt nötig.

```js
MeridianResearch.mount(element, {
  tech: state.tech,
  completed: economy.tech,
  goal: economy.goal,
  science: economy.science,
  options: legalHumanOptions,
  onResearch: action => submitExistingAction(action)
})
```

Der Integrator muss die konkreten Variablennamen der neuen Version prüfen.

Tests: node --test research.test.cjs

verify_four_realms.py ist eine getrennte Vorabprüfung. Aus dem Projektstamm mit der vorhandenen Python-Umgebung ausführen. Erwartet ABCD, die bisherige Engine-Schnittstelle und ein neues Spiel mit vier Reichen. Bei einer geänderten Signatur vor Ausführung anpassen. Prüft nur die vier Züge, Spezialkataloge, Fog-Snapshot, JSON-Schema und Determinismus. Unter v0.4 schlägt der Test erwartungsgemäß fehl, weil Israel fehlt. Echter Lauf auf dem Israel-Branch steht aus.
