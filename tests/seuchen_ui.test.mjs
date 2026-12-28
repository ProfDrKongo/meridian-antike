import test from 'node:test'
import assert from 'node:assert/strict'
import {chronicle, eventLine, eventText} from '../ui/seuchen.mjs'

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
