import test from 'node:test'
import assert from 'node:assert/strict'
import {routeIndex, routeContactKey, routeBorderOpen} from '../ui/unit-routes.mjs'
import {estimateCombatPreview, extractMapFeedback} from '../ui/combat-feedback.mjs'

const grid = {width: 5, height: 5, layout: 'odd-r'}
const unit = {p: 12, c: 'E', k: 'Holkan'}
const city = ['cities:13', 'B', 13, 'Susa', 10]

test('route indexes reuse one frame and discard old borders on undo or turn change', () => {
  const view = {tiles: [[11, 'Fluss', 'B']], exploredTiles: [[11, 'Aue']]}
  assert.equal(routeIndex(view).terrain.get(11), 'Fluss')
  assert.equal(routeIndex(view), routeIndex(view))
  assert.equal(routeIndex({...view, tiles: []}).owners.has(11), false)
})

test('war opens territory but not enemy towns, peace and allied berths are distinct', () => {
  const view = {tiles: [[11, 'Aue', 'B'], [13, 'Fluss', 'B']], visibleEnemies: [city], wars: []}
  assert.equal(routeBorderOpen(view, unit, 11, false), false)
  assert.equal(routeBorderOpen(view, unit, 12, false), true)
  view.wars.push('BE')
  assert.equal(routeBorderOpen(view, unit, 11, false), true)
  assert.equal(routeBorderOpen(view, unit, 13, true), false)
  view.diplomacy = {'B|E': {open_borders: true}}
  assert.equal(routeBorderOpen(view, unit, 13, true), false)
  view.wars = []
  assert.equal(routeBorderOpen(view, unit, 13, true), true)
  assert.equal(routeBorderOpen(view, unit, 13, false), false)
  view.visibleEnemies.push(['units:B1', 'B', 13, 'Wache', 8])
  assert.equal(routeBorderOpen(view, unit, 13, true), false)
})

test('contact can be acknowledged once, new opponents or a new turn require another pause', () => {
  const view = {wars: ['BE'], visibleEnemies: [city]}
  const key = routeContactKey(view, grid, unit, 't1')
  assert.ok(key)
  assert.equal(key, routeContactKey(view, grid, unit, 't1'))
  assert.notEqual(key, routeContactKey(view, grid, unit, 't2'))
  view.visibleEnemies.push(['units:B1', 'B', 11, 'Wache', 8])
  assert.notEqual(key, routeContactKey(view, grid, unit, 't1'))
  view.wars = []
  assert.equal(routeContactKey(view, grid, unit, 't1'), null)
})

test('the authoritative siege preview and fog-filtered AI impacts reach the overlay', () => {
  const preview = estimateCombatPreview({attacker: unit, targetKind: 'cities',
    target: {hp: 5}, baseDamage: 6, resolvedDamage: 3})
  assert.equal(preview.damage, 3)
  assert.equal(preview.lethal, false)
  assert.match(preview.headline, /5 → 2 LP/)
  const before = {game: 'battle', player: 'E', mode: 'human', v: {
    cities: {13: {p: 13, c: 'E', hp: 2}}, units: {E1: unit}}}
  const after = {...before, v: {visibleEnemies: [city],
    animationActions: [{type: 'ATTACK', target: 'units:E1'}]}}
  assert.deepEqual(extractMapFeedback(before, after).map(item => item.text),
    ['Stadt verloren!', 'Vernichtet!'])
})
