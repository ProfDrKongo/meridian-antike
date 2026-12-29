import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildSeriesFromTimeline,
  computeEndgameScore,
  renderEndgameGraphSvg,
  renderReplayMiniMap,
} from '../ui/endgame-replay.mjs'
import {
  SAVE_FORMAT,
  deleteSaveSlot,
  loadStoredSaves,
  persistStoredSaves,
  recordAutosave,
  upsertManualSave,
  validateSaveBundle,
} from '../ui/save-manager.mjs'

const sampleTimeline = [
  {
    round: 1,
    n: 0,
    owners: ['A', 'A', 'B', null],
    cities: [{p: 0, c: 'A', name: 'Memphis', pop: 1}],
    civs: {
      A: {pop: 1, cities: 1, territory: 2, power: 14, culture: 0, science: 0, gold: 10, wonders: 0},
      B: {pop: 1, cities: 1, territory: 1, power: 12, culture: 0, science: 0, gold: 8, wonders: 0},
    },
  },
  {
    round: 12,
    n: 20,
    owners: ['A', 'A', 'A', 'B'],
    cities: [{p: 0, c: 'A', name: 'Memphis', pop: 4}, {p: 3, c: 'B', name: 'Susa', pop: 2}],
    civs: {
      A: {pop: 6, cities: 2, territory: 3, power: 55, culture: 120, science: 45, gold: 32, wonders: 1},
      B: {pop: 2, cities: 1, territory: 1, power: 20, culture: 30, science: 18, gold: 5, wonders: 0},
    },
  },
]

test('computeEndgameScore rewards victory, wonders, population and picks historical title', () => {
  const win = computeEndgameScore(sampleTimeline, 'A', 'A', 'Kultur')
  const loss = computeEndgameScore(sampleTimeline, 'B', 'A', 'Kultur')
  assert.equal(win.won, true)
  assert.equal(loss.won, false)
  assert.ok(win.score > loss.score)
  assert.equal(win.stats.wonders, 1)
  assert.equal(win.victoryReason, 'Kultur')
  assert.ok(win.title.length > 0)

  const draw = computeEndgameScore(sampleTimeline, 'A', 'Remis', null)
  assert.equal(draw.isDraw, true)
  assert.equal(draw.title, 'Archivar des Gleichgewichts')
})

test('buildSeriesFromTimeline and renderEndgameGraphSvg emit valid SVG curves', () => {
  const series = buildSeriesFromTimeline(sampleTimeline, 'culture')
  assert.deepEqual(series.map(s => s.civId), ['A', 'B'])
  assert.equal(series[0].points[1].value, 120)
  const svg = renderEndgameGraphSvg(sampleTimeline, 'culture', {A: {name: 'Ägypten'}, B: {name: 'Persien'}})
  assert.match(svg, /^<svg\b/)
  assert.match(svg, /<polyline\b/)
  assert.match(svg, /Ägypten/)
  assert.match(svg, /Runde 12/)
})

test('renderReplayMiniMap paints terrain, territory owners, and cities onto a 2D canvas stub', () => {
  const calls = {fillRect: 0, arc: 0}
  const canvas = {
    width: 240,
    height: 160,
    getContext: () => ({
      clearRect() {},
      fillRect() { calls.fillRect += 1 },
      strokeRect() {},
      beginPath() {},
      arc() { calls.arc += 1 },
      fill() {},
      stroke() {},
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
    }),
  }
  const ok = renderReplayMiniMap(canvas, {
    grid: {width: 2, height: 2, layout: 'hex'},
    tiles: ['Aue', 'Wüste', 'Wasser', 'Hügel'],
    timeline: sampleTimeline,
  }, 1)
  assert.equal(ok, true)
  assert.ok(calls.fillRect >= 5)
  assert.equal(calls.arc, 2)
})

test('save-manager enforces rolling 5-round autosaves, manual CRUD, and bundle validation', () => {
  const validBundle = {
    format: SAVE_FORMAT,
    game: 'g1',
    round: 1,
    player: 'A',
    summary: {cities: 1, pop: 2, gold: 5, realm: 'Ägypten'},
    world: {tiles: ['Aue'], civs: {A: {}}, cities: {}, units: {}, round: 1, active: 'A'},
  }
  assert.equal(validateSaveBundle(JSON.stringify(validBundle)).ok, true)
  assert.equal(validateSaveBundle({format: 'wrong'}).ok, false)
  assert.equal(validateSaveBundle('not json').ok, false)

  let autos = []
  for (let r = 1; r <= 7; r++) {
    autos = recordAutosave(autos, {gameId: 'g1', round: r, bundle: {...validBundle, round: r}}, 5)
  }
  assert.equal(autos.length, 5)
  assert.deepEqual(autos.map(s => s.round), [7, 6, 5, 4, 3])
  // Dedupes same (gameId, round)
  autos = recordAutosave(autos, {gameId: 'g1', round: 7, bundle: {...validBundle, round: 7}}, 5)
  assert.equal(autos.length, 5)

  let manual = upsertManualSave([], {id: 'm1', label: 'Vor Krieg', gameId: 'g1', round: 4, bundle: validBundle})
  assert.equal(manual.length, 1)
  manual = deleteSaveSlot(manual, 'm1')
  assert.equal(manual.length, 0)

  const mem = new Map()
  const storage = {getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v)}
  assert.equal(persistStoredSaves(storage, 'k', autos), true)
  assert.equal(loadStoredSaves(storage, 'k').length, 5)
})
