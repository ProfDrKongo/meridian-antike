import assert from 'node:assert/strict'
import test from 'node:test'

import {
  ROUND1_GATE_MESSAGES,
  createRound1Gate,
  firstOwnCityId,
  markRound1MenuOpened,
  normalizeRound1Gate,
  round1GateMessage,
  round1GateStatus,
} from '../ui/round1-gate.mjs'

const cities = {
  '10': {c: 'A', p: 10, name: 'Memphis'},
  '2': {c: 'A', p: 2, name: 'Theben'},
}

function status(patch = {}) {
  return round1GateStatus({
    gate: 'cityBuildMenu' in patch || 'techMenu' in patch
      ? {cityBuildMenu: patch.cityBuildMenu, techMenu: patch.techMenu}
      : createRound1Gate(),
    round: patch.round ?? 1,
    mode: patch.mode ?? 'human',
    player: patch.player ?? 'A',
    active: patch.active ?? 'A',
    cities: 'cities' in patch ? patch.cities : cities,
    atLiveTurn: patch.atLiveTurn ?? true,
  })
}

test('both round-1 menus opened unlock turn end', () => {
  const gate = {cityBuildMenu: true, techMenu: true}
  const state = round1GateStatus({gate, round: 1, mode: 'human', player: 'A', active: 'A', cities, atLiveTurn: true})
  assert.equal(state.active, true)
  assert.equal(state.cityId, '2')
  assert.equal(state.complete, true)
  assert.equal(state.blocked, false)
  assert.deepEqual(state.missing, [])
  assert.equal(state.message, '')
})

test('missing menu blocks turn end and names exactly the missing obligation', () => {
  const onlyTech = status({cityBuildMenu: false, techMenu: true})
  assert.equal(onlyTech.active, true)
  assert.equal(onlyTech.blocked, true)
  assert.equal(onlyTech.complete, false)
  assert.deepEqual(onlyTech.missing, ['city'])
  assert.equal(onlyTech.message, ROUND1_GATE_MESSAGES.city)
  assert.match(onlyTech.message, /Runde 1: Baumenü der ersten Stadt öffnen\./)

  const onlyCity = status({cityBuildMenu: true, techMenu: false})
  assert.deepEqual(onlyCity.missing, ['tech'])
  assert.equal(onlyCity.message, ROUND1_GATE_MESSAGES.tech)
  assert.match(onlyCity.message, /Runde 1: Wissenschaftsmenü öffnen\./)

  const both = status({cityBuildMenu: false, techMenu: false})
  assert.deepEqual(both.missing, ['city', 'tech'])
  assert.equal(both.message, ROUND1_GATE_MESSAGES.both)
  assert.equal(both.message, 'Runde 1: Baumenü der ersten Stadt und Wissenschaftsmenü öffnen.')
  assert.equal(round1GateMessage([]), '')
})

test('rounds after round 1, foreign turns and arena mode stay unrestricted', () => {
  for (const patch of [
    {round: 2},
    {round: 7, cityBuildMenu: false, techMenu: false},
    {active: 'B'},
    {mode: 'arena'},
    {atLiveTurn: false},
  ]) {
    const state = status(patch)
    assert.equal(state.active, false, JSON.stringify(patch))
    assert.equal(state.blocked, false, JSON.stringify(patch))
    assert.equal(state.complete, true, JSON.stringify(patch))
    assert.deepEqual(state.missing, [], JSON.stringify(patch))
    assert.equal(state.message, '', JSON.stringify(patch))
  }
})

test('round 1 without an own city never activates the obligation', () => {
  assert.equal(status({cities: {}}).active, false)
  assert.equal(status({cities: {'9': {c: 'B', p: 9, name: 'Susa'}}}).active, false)
  assert.equal(status({cities: null}).active, false)
  assert.equal(firstOwnCityId(null, 'A'), null)
  assert.equal(firstOwnCityId(cities, 'B'), null)
  assert.equal(firstOwnCityId(cities, 'A'), '2')
})

test('old saves without flags fall back cleanly and stay deterministic per game', () => {
  assert.deepEqual(normalizeRound1Gate(null, 'g1'), {cityBuildMenu: false, techMenu: false})
  assert.deepEqual(normalizeRound1Gate(undefined, 'g1'), {cityBuildMenu: false, techMenu: false})
  assert.deepEqual(normalizeRound1Gate('kaputt', 'g1'), {cityBuildMenu: false, techMenu: false})
  assert.deepEqual(normalizeRound1Gate({game: 'g1'}, 'g1'), {cityBuildMenu: false, techMenu: false})
  assert.deepEqual(
    normalizeRound1Gate({game: 'g2', cityBuildMenu: true, techMenu: true}, 'g1'),
    {cityBuildMenu: false, techMenu: false},
  )
  assert.deepEqual(
    normalizeRound1Gate({game: 'g1', cityBuildMenu: 1, techMenu: 'ja'}, 'g1'),
    {cityBuildMenu: false, techMenu: false},
  )
  assert.deepEqual(
    normalizeRound1Gate({game: 'g1', cityBuildMenu: true, techMenu: true, extra: 'x'}, 'g1'),
    {cityBuildMenu: true, techMenu: true},
  )

  // Geladene Altpartie in Runde 1 ohne Flags: Pflicht greift, kein Absturz.
  const legacyGate = normalizeRound1Gate(null, 'g1')
  const legacy = round1GateStatus({
    gate: legacyGate, round: 1, mode: 'human', player: 'A', active: 'A', cities, atLiveTurn: true,
  })
  assert.equal(legacy.blocked, true)
  assert.deepEqual(legacy.missing, ['city', 'tech'])

  // Geladene Altpartie ab Runde 2: frei.
  const later = round1GateStatus({
    gate: legacyGate, round: 2, mode: 'human', player: 'A', active: 'A', cities, atLiveTurn: true,
  })
  assert.equal(later.blocked, false)
})

test('opening a menu sets only its own flag and keeps the input untouched', () => {
  const first = createRound1Gate()
  const withCity = markRound1MenuOpened(first, 'city')
  assert.deepEqual(first, {cityBuildMenu: false, techMenu: false})
  assert.deepEqual(withCity, {cityBuildMenu: true, techMenu: false})

  const withBoth = markRound1MenuOpened(withCity, 'tech')
  assert.deepEqual(withCity, {cityBuildMenu: true, techMenu: false})
  assert.deepEqual(withBoth, {cityBuildMenu: true, techMenu: true})
  assert.deepEqual(markRound1MenuOpened(withBoth, 'tech'), withBoth)
  assert.deepEqual(markRound1MenuOpened(null, 'unbekannt'), {cityBuildMenu: false, techMenu: false})

  // Partie-Kennung bleibt erhalten, damit die Persistenz pro Partie gilt.
  const persisted = markRound1MenuOpened({game: 'g1', cityBuildMenu: false, techMenu: false}, 'city')
  assert.deepEqual(persisted, {game: 'g1', cityBuildMenu: true, techMenu: false})
  const status = round1GateStatus({
    gate: persisted, round: 1, mode: 'human', player: 'A', active: 'A', cities, atLiveTurn: true,
  })
  assert.deepEqual(status.missing, ['tech'])
})
