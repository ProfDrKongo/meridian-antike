import test from 'node:test'
import assert from 'node:assert/strict'
import {
  estimateCombatPreview,
  extractMapFeedback,
  summarizeAiTurn,
} from '../ui/combat-feedback.mjs'

test('estimateCombatPreview matches engine bonuses and reductions', () => {
  const catapultVsWalledCity = estimateCombatPreview({
    attacker: {k: 'Katapult', c: 'A', p: 10},
    targetKind: 'cities',
    target: {c: 'B', p: 11, hp: 10, buildings: ['Stadtmauer']},
    baseDamage: 4,
    defenderFortified: true,
    attackerWonders: ['Terrakotta-Armee'],
    defenderWonders: ['Große Mauer'],
    isHex: true,
  })
  // 4 base + 2 Katapult vs city + 1 Terrakotta = 7; -2 Garnison -2 Stadtmauer -2 Große Mauer = -6 -> 1
  assert.equal(catapultVsWalledCity.damage, 1)
  assert.equal(catapultVsWalledCity.targetHpAfter, 9)
  assert.equal(catapultVsWalledCity.lethal, false)
  assert.match(catapultVsWalledCity.summary, /Belagerung \+2/)
  assert.match(catapultVsWalledCity.summary, /Stadtmauer −2/)

  const slingerOnHillVsForest = estimateCombatPreview({
    attacker: {k: 'Schleuderer', c: 'D', p: 20},
    targetKind: 'units',
    target: {c: 'B', p: 21, hp: 4},
    baseDamage: 4,
    attackerTile: 'Hügel',
    targetTile: 'Forst',
    isHex: true,
  })
  // 4 + 1 Hügel - 1 Forst = 4 -> lethal
  assert.equal(slingerOnHillVsForest.damage, 4)
  assert.equal(slingerOnHillVsForest.targetHpAfter, 0)
  assert.equal(slingerOnHillVsForest.lethal, true)
  assert.match(slingerOnHillVsForest.headline, /Vernichtet!/)

  const maccabeeHome = estimateCombatPreview({
    attacker: {k: 'Makkabäer', c: 'D', p: 5},
    targetKind: 'units',
    target: {c: 'A', p: 6, hp: 8},
    baseDamage: 4,
    attackerTile: 'Aue',
    attackerInOwnBorder: true,
    isHex: true,
  })
  assert.equal(maccabeeHome.damage, 5)
  assert.match(maccabeeHome.modifiers, /Heimat \+1/)
})

test('extractMapFeedback emits damage, kill, loot, capture, and wonder floaters', () => {
  const prev = {
    game: 'g1',
    n: 5,
    v: {
      units: {u1: {c: 'A', p: 10, k: 'Wache', hp: 8}},
      cities: {'20': {c: 'B', p: 20, name: 'Susa', hp: 3}},
      visibleEnemies: [['units:b1', 'X', 11, 'Barbar', 3]],
      wondersBuilt: {},
    },
  }
  const next = {
    game: 'g1',
    n: 6,
    event: {actions: [{type: 'ATTACK', unit: 'u1', target: 'units:b1'}]},
    v: {
      units: {u1: {c: 'A', p: 10, k: 'Wache', hp: 6}},
      cities: {'20': {c: 'A', p: 20, name: 'Susa', hp: 6}},
      visibleEnemies: [],
      wondersBuilt: {'Große Pyramiden': {civ: 'A', city: '20', round: 6}},
    },
  }
  const items = extractMapFeedback(prev, next)
  assert.ok(items.some(i => i.cell === 10 && i.text === '−2 LP' && i.kind === 'damage'))
  assert.ok(items.some(i => i.cell === 11 && i.text === 'Vernichtet!' && i.kind === 'kill'))
  assert.ok(items.some(i => i.cell === 11 && i.text === '+3 Gold' && i.kind === 'gold'))
  assert.ok(items.some(i => i.cell === 20 && i.text.includes('Stadt erobert') && i.kind === 'capture'))
  assert.ok(items.some(i => i.cell === 20 && i.text.includes('Große Pyramiden') && i.kind === 'wonder'))
})

test('summarizeAiTurn highlights wars, losses, and AI wonders concisely', () => {
  const prev = {
    game: 'g1',
    n: 10,
    v: {
      wars: [],
      units: {u1: {c: 'A', p: 5, k: 'Wache', hp: 8}, u2: {c: 'A', p: 6, k: 'Bote', hp: 8}},
      cities: {'5': {c: 'A', p: 5, name: 'Memphis', hp: 14}},
      wondersBuilt: {},
    },
  }
  const next = {
    game: 'g1',
    n: 11,
    v: {
      wars: ['AB'],
      units: {u1: {c: 'A', p: 5, k: 'Wache', hp: 5}},
      cities: {},
      wondersBuilt: {'Hängende Gärten': {civ: 'C', city: '99', round: 11}},
    },
  }
  const names = code => ({A: 'Ägypten', B: 'Persien', C: 'China'})[code] || code
  const digest = summarizeAiTurn(prev, next, 'A', names)
  assert.ok(digest.some(line => line.includes('Krieg mit Persien')))
  assert.ok(digest.some(line => line.includes('Stadt verloren: Memphis')))
  assert.ok(digest.some(line => line.includes('1 Einheit verloren')))
  assert.ok(digest.some(line => line.includes('China errichtete Hängende Gärten')))
})

test('extractMapFeedback emits growth, building, disease outbreak, and loot gold floaters', () => {
  const prev = {
    game: 'g2',
    n: 12,
    v: {
      units: {},
      cities: {'1': {c: 'A', p: 4, name: 'Memphis', hp: 14, pop: 2, buildings: ['Palast'], disease: {phase: 'warning'}}},
      visibleEnemies: [],
      wondersBuilt: {},
      economyEvents: {loot: 0},
    },
  }
  const next = {
    game: 'g2',
    n: 13,
    event: {actions: [{type: 'ATTACK', to: 9}]},
    v: {
      units: {},
      cities: {'1': {c: 'A', p: 4, name: 'Memphis', hp: 14, pop: 3, buildings: ['Palast', 'Kornspeicher'], disease: {phase: 'crisis'}}},
      visibleEnemies: [],
      wondersBuilt: {},
      economyEvents: {loot: 12},
    },
  }
  const items = extractMapFeedback(prev, next)
  assert.ok(items.some(i => i.cell === 4 && i.kind === 'growth' && i.text === '▲ Größe 3'))
  assert.ok(items.some(i => i.cell === 4 && i.kind === 'building' && i.text.includes('Kornspeicher')))
  assert.ok(items.some(i => i.cell === 4 && i.kind === 'disease' && i.text.includes('Seuche')))
  assert.ok(items.some(i => i.cell === 9 && i.kind === 'gold' && i.text === '+12 Gold'))
})
