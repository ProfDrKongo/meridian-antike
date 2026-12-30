import test from 'node:test'
import assert from 'node:assert/strict'
import {chronicle, diseaseSummaryLine, eventLine, eventText, measureEffect, measureShort} from '../ui/seuchen.mjs'

const profiles = {B: {name: 'Achämenidenreich'}}

test('Chronicle texts name outbreak, recovery, measures and the exposed spy', () => {
  assert.equal(eventText({kind: 'outbreak', city: 'Memphis', bar: 'malaria'}),
    'Memphis · Malaria bricht aus')
  assert.equal(eventText({kind: 'recovery', city: 'Memphis'}), 'Memphis · Erholung · drei Züge Ruhe')
  assert.equal(eventText({kind: 'vorsorge', city: 'Memphis', bar: 'pest', name: 'Speicher sichern'}),
    'Memphis · Vorsorge Pest · Speicher sichern')
  assert.equal(eventText({kind: 'nothilfe', city: 'Memphis'}),
    'Memphis · Nothilfe · ein Krisenzug entfällt')
  assert.equal(eventText({kind: 'weide', city: 'Memphis', paused: true}),
    'Memphis · Weide ruhen lassen')
  assert.equal(eventText({kind: 'weide', city: 'Memphis', paused: false}),
    'Memphis · Weide wieder aktiv')
  assert.equal(eventText({kind: 'wache', city: 'Memphis'}), 'Memphis · Stadtwache fasst den Spion')
  assert.equal(eventText({kind: 'spy', attacker: 'B', city: 'Memphis', embargo: 5}, profiles),
    'Spion aus Achämenidenreich in Memphis enttarnt · Handelssperre 5 Runden')
  assert.equal(eventText({kind: 'spy', attacker: 'B', city: 'Memphis', embargo: 5}),
    'Spion aus B in Memphis enttarnt · Handelssperre 5 Runden')
  assert.equal(eventText({kind: 'prevented', city: 'Memphis'}),
    'Memphis · Vorsorge verhindert den Ausbruch')
  assert.equal(eventText({kind: 'survived', city: 'Memphis'}),
    'Memphis · eingeschleppte Pest überstanden')
  assert.equal(eventText({kind: 'help', city: 'Susa', target: 'Memphis'}),
    'Susa bietet Memphis Nachbarschaftshilfe an · 3 Gold')
  assert.equal(eventText({kind: 'accept', city: 'Memphis'}),
    'Memphis nimmt die Nachbarschaftshilfe an · Nothilfe ohne Baupause')
  assert.equal(eventText({kind: 'text', text: 'Runde 1 · Memphis · Alte Meldung'}),
    'Runde 1 · Memphis · Alte Meldung')
  assert.equal(eventText(null), '')
})

test('Chronicle keeps the newest entries in order and prefixes the round', () => {
  const events = Array.from({length: 8}, (unused, index) => (
    {kind: 'outbreak', round: index + 1, city: 'Memphis', bar: 'pest'}
  ))
  const lines = chronicle(events)
  assert.equal(lines.length, 6)
  assert.equal(lines[0], 'Runde 3 · Memphis · Pest bricht aus')
  assert.equal(lines.at(-1), 'Runde 8 · Memphis · Pest bricht aus')
  assert.deepEqual(chronicle(undefined), [])
  assert.deepEqual(chronicle([]), [])
  assert.equal(eventLine(events[0]), 'Runde 1 · Memphis · Pest bricht aus')
  assert.equal(eventLine(null), '')
})

test('Realm variant labels and chronicle entries reflect discounted costs', () => {
  const chinaCity = {
    disease: {variant: {id: 'akademie_vorsorge', ready: true, detail: '2 Gold statt 4 Gold.'}},
  }
  assert.equal(
    measureShort({type: 'MEASURE', measure: 'vorsorge', bar: 'pest'}, chinaCity),
    'Akademie · Vorsorge Pest · 2 Gold'
  )
  assert.match(measureEffect({type: 'MEASURE', measure: 'vorsorge', bar: 'pest'}, chinaCity), /2 Gold/)

  const persiaCity = {
    disease: {variant: {id: 'satrapenpalast_hilfe', ready: true, detail: '1 Gold statt 3 Gold.'}},
  }
  assert.equal(measureShort({type: 'HELP'}, persiaCity), 'Satrapenpalast · Hilfe anbieten · 1 Gold')
  assert.equal(
    eventText({kind: 'help', city: 'Susa', target: 'Memphis', cost: 1, variant: 'satrapenpalast_hilfe'}),
    'Susa bietet Memphis Nachbarschaftshilfe an · Satrapenpalast · 1 Gold'
  )
  assert.equal(
    eventText({kind: 'nothilfe', city: 'Memphis', variant: 'nilometer_nothilfe'}),
    'Memphis · Nilometer-Nothilfe (4 Nahrung) · Bau läuft weiter'
  )
  assert.equal(
    eventText({kind: 'nothilfe', city: 'Jerusalem', variant: 'lehrhaus_nothilfe'}),
    'Jerusalem · Lehrhaus-Nothilfe (1 Gold) · Bau läuft weiter'
  )
})

test('diseaseSummaryLine avoids duplicate Pest label during calm/signs/warning phases', () => {
  assert.equal(diseaseSummaryLine(null), '')
  assert.equal(
    diseaseSummaryLine({phase: 'calm', focus: 'pest', risk: {pest: 0, malaria: 0, cholera: 0}}),
    'Seuchenlage · Ruhe · Pest 0/100 · Malaria 0/100 · Cholera 0/100'
  )
  assert.equal(
    diseaseSummaryLine({phase: 'warning', focus: 'malaria', risk: {pest: 12, malaria: 55, cholera: 4}}),
    'Seuchenlage · Warnung · Pest 12/100 · Malaria 55/100 · Cholera 4/100'
  )
  assert.match(
    diseaseSummaryLine({phase: 'crisis', remaining: 2, risk: {pest: 80, malaria: 0, cholera: 0}}),
    /Krise · noch 2 Züge/
  )
  assert.match(
    diseaseSummaryLine({phase: 'recovery', recovery: 3, risk: {pest: 0, malaria: 0, cholera: 0}}),
    /Erholung · geschützt 3 Züge/
  )
})
