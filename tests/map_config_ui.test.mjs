import assert from 'node:assert/strict'
import test from 'node:test'
import {applyMapSelection} from '../ui/map-selector.mjs'
import {
  DEFAULT_MAP_CONFIG,
  MAP_CONFIG_STORAGE_KEY,
  MAP_PRESETS,
  MAP_SIZES,
  MAP_TYPES,
  WORLD_SLIDERS,
  createPreviewScheduler,
  formatMapBadge,
  loadMapConfig,
  normalizeClientMapConfig,
  renderMapPreviewCanvas,
  saveMapConfig,
  serializeMapConfig,
} from '../ui/map-config.mjs'

test('map-config exposes all 7 types, 4 sizes, 4 3-way sliders and presets', () => {
  assert.equal(MAP_TYPES.length, 7)
  assert.deepEqual(MAP_TYPES.map(t => t.id), ['inland_sea', 'continents', 'pangaea', 'archipelago', 'river_valley', 'world_map', 'random'])
  assert.deepEqual(MAP_SIZES.map(s => s.id), ['tiny', 'small', 'medium', 'large'])
  assert.equal(WORLD_SLIDERS.length, 4)
  for (const s of WORLD_SLIDERS) assert.equal(s.options.length, 3)
  assert.ok(MAP_PRESETS.length >= 3)
})

test('normalizeClientMapConfig migrates invalid entries and persists cleanly in localStorage', () => {
  assert.deepEqual(normalizeClientMapConfig(null), DEFAULT_MAP_CONFIG)
  assert.deepEqual(normalizeClientMapConfig({map_type: 'bad', size: 'huge', seed: -5}), {
    ...DEFAULT_MAP_CONFIG,
    seed: 0,
  })
  const mem = new Map()
  const storage = {getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v)}
  const custom = {map_type: 'archipelago', size: 'tiny', water: 'high', climate: 'wet', age: 'old', resources: 'abundant', seed: 123}
  assert.equal(saveMapConfig(storage, custom), true)
  assert.deepEqual(loadMapConfig(storage), custom)
  assert.deepEqual(serializeMapConfig({...custom, extra: 'ignored'}), custom)
  mem.set(MAP_CONFIG_STORAGE_KEY, '{broken json')
  assert.deepEqual(loadMapConfig(storage), DEFAULT_MAP_CONFIG)
  assert.equal(formatMapBadge({map_type: 'random', resolved_map_type: 'archipelago'}), 'Archipel (Zufall)')
})

test('createPreviewScheduler debounces rapid changes, ignores stale responses, and surfaces errors', async () => {
  const calls = []
  const results = []
  const errors = []
  const scheduler = createPreviewScheduler(
    async payload => {
      calls.push(payload.seed)
      if (payload.seed === 999) throw new Error('offline')
      return {seed: payload.seed}
    },
    {
      delayMs: 25,
      onData: data => results.push(data.seed),
      onError: err => errors.push(err.message),
    }
  )
  scheduler.schedule({seed: 1})
  scheduler.schedule({seed: 2})
  scheduler.schedule({seed: 3})
  await new Promise(r => setTimeout(r, 60))
  assert.deepEqual(calls, [3])
  assert.deepEqual(results, [3])

  scheduler.schedule({seed: 999})
  await new Promise(r => setTimeout(r, 60))
  assert.deepEqual(errors, ['offline'])
})

test('renderMapPreviewCanvas draws hex polygons and capital markers onto a 2D canvas stub', () => {
  const counts = {beginPath: 0, fill: 0, arc: 0}
  const canvas = {
    width: 240,
    height: 150,
    getContext: () => ({
      clearRect() {},
      fillRect() {},
      beginPath() { counts.beginPath += 1 },
      moveTo() {},
      lineTo() {},
      closePath() {},
      fill() { counts.fill += 1 },
      stroke() {},
      arc() { counts.arc += 1 },
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    }),
  }
  const ok = renderMapPreviewCanvas(canvas, {
    grid: {width: 4, height: 3},
    tiles: ['Meer', 'Aue', 'Forst', 'Gebirge', 'Wüste', 'Fluss', 'Aue', 'Meer', 'Hügel', 'Aue', 'Forst', 'Meer'],
    starts: [{civ: 'A', col: 1, row: 1, p: 5}, {civ: 'B', col: 2, row: 2, p: 10}],
  })
  assert.equal(ok, true)
  assert.equal(counts.arc, 2)
  assert.equal(counts.fill, 14)
})

test('choosing Earth selects large, smaller sizes explicitly switch to continents', () => {
  for (const size of ['tiny', 'small', 'medium']) {
    const original = {...DEFAULT_MAP_CONFIG, size, seed: 387}
    const world = applyMapSelection(original, {map_type: 'world_map'})
    assert.equal(world.fallback, false)
    assert.deepEqual(serializeMapConfig(world.config), {...original, size: 'large', map_type: 'world_map'})
    assert.equal(formatMapBadge(world.config), 'Weltkarte')
    const smaller = applyMapSelection(world.config, {size})
    assert.equal(smaller.fallback, true)
    assert.deepEqual(smaller.config, {...original, map_type: 'continents'})
    assert.equal(formatMapBadge({...world.config, size, resolved_map_type: 'continents'}), 'Kontinente')
  }
})

test('Earth preview fits all 475 hexes and distinguishes desert and mountain peaks', () => {
  const fills = []
  const ctx = {
    beginPath() {}, closePath() {}, clearRect() {}, fillRect() {},
    fill() { fills.push(this.fillStyle) },
    moveTo(x, y) {
      assert.ok(x >= 0 && x <= 720 && y >= 0 && y <= 480)
    },
    lineTo(x, y) { this.moveTo(x, y) },
  }
  const canvas = {width: 720, height: 480, getContext: () => ctx}
  const tiles = Array(475).fill('Meer')
  tiles[1] = 'Wüste'
  tiles[2] = 'Gebirge'
  renderMapPreviewCanvas(canvas, {grid: {width: 25, height: 19}, tiles, resolved_map_type: 'world_map'})
  assert.equal(fills.length, 476)
  assert.equal(new Set(fills).size, 4)
})
