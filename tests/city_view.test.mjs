import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {
  adjacentCityId,
  buildCityViewModel,
  formatSectorTooltip,
  formatYieldSymbols,
  renderCityDioramaSvg,
  requiresFirstCityProduction,
} from '../ui/city-view.mjs'

const sampleCities = {
  '37': {c: 'A', p: 37, name: 'Memphis', pop: 3, build: null, queue: []},
  '55': {c: 'A', p: 55, name: 'Theben', pop: 1, build: null, queue: []},
}
const produceOpts = [{type: 'PRODUCE', city: '37', item: 'Wache'}]

test('Round 1 requires production for the first own city and unlocks once started', () => {
  const blocked = requiresFirstCityProduction({
    round: 1,
    mode: 'human',
    player: 'A',
    active: 'A',
    cities: sampleCities,
    atLiveTurn: true,
    options: produceOpts,
    isLoadedSave: false,
  })
  assert.equal(blocked.required, true)
  assert.equal(blocked.cityId, '37')
  assert.match(blocked.reason, /Memphis/)

  const started = requiresFirstCityProduction({
    round: 1,
    mode: 'human',
    player: 'A',
    active: 'A',
    cities: {'37': {...sampleCities['37'], build: 'Kaserne'}},
    atLiveTurn: true,
    options: produceOpts,
    isLoadedSave: false,
  })
  assert.equal(started.required, false)
  assert.equal(started.cityId, null)
})

test('Round > 1, loaded saves, arena mode and foreign turns never force city menu', () => {
  for (const patch of [
    {round: 2},
    {isLoadedSave: true},
    {mode: 'arena'},
    {active: 'B'},
    {atLiveTurn: false},
    {winner: 'A'},
    {options: []},
  ]) {
    const res = requiresFirstCityProduction({
      round: 1,
      mode: 'human',
      player: 'A',
      active: 'A',
      cities: sampleCities,
      atLiveTurn: true,
      options: produceOpts,
      isLoadedSave: false,
      ...patch,
    })
    assert.equal(res.required, false, JSON.stringify(patch))
  }
})

test('City view model & SVG dynamically reflect buildings, wonders, irrigation, roads and construction', () => {
  const model = buildCityViewModel({
    cityId: '37',
    city: {
      c: 'A',
      p: 37,
      name: 'Memphis',
      pop: 4,
      buildings: ['Palast', 'Kaserne', 'Brunnen', 'Aquädukt', 'Entwässerung', 'UnbekanntesBauwerk'],
      wonders: ['Große Pyramiden'],
      build: 'Speicherhof',
      specialists: ['Gelehrter'],
    },
    town: {stage: 'Stadt', happiness: 2},
    round: 9,
    grid: {width: 17, height: 13, layout: 'hex'},
    tiles: [
      [37, 'Aue', 'A'],
      [38, 'Fluss', 'A'],
      [36, 'Sumpf', 'A'],
      [20, 'Hügel', 'A'],
    ],
    improvements: {
      '38': {kind: 'IRRIGATION', built_round: 4},
      '20': {kind: 'MINE', built_round: 6},
    },
    roads: {'38': {civ: 'A', built_round: 5, pillaged: false}},
    plan: [{type: 'BUILD', unit: 'A2', improvement: 'FARM'}],
    units: {A2: {c: 'A', p: 36, k: 'Bauarbeiter'}},
  })

  assert.equal(model.name, 'Memphis')
  assert.equal(model.citizens.length, 4)
  assert.equal(model.citizens[0].isSpecialist, true)
  assert.equal(model.citizens[0].mood, 'happy')

  // Buildings + wonder + active build (construction) + graceful fallback
  const names = model.buildingLayers.map(b => b.name)
  assert.ok(names.includes('Palast'))
  assert.ok(names.includes('Aquädukt'))
  assert.ok(names.includes('Große Pyramiden'))
  assert.ok(model.buildingLayers.some(b => b.name === 'Speicherhof' && b.underConstruction))
  assert.ok(model.buildingLayers.some(b => b.name === 'UnbekanntesBauwerk' && b.fallback))

  // Terraforming layers: irrigation, road, mine, drainage on swamp, planned farm under construction
  const allTf = model.ringTiles.flatMap(t => t.terraforms)
  assert.ok(allTf.some(tf => tf.kind === 'IRRIGATION'))
  assert.ok(allTf.some(tf => tf.kind === 'ROAD'))
  assert.ok(allTf.some(tf => tf.kind === 'MINE'))
  assert.ok(allTf.some(tf => tf.kind === 'DRAINAGE'))
  assert.ok(allTf.some(tf => tf.kind === 'FARM' && tf.underConstruction))

  const svg = renderCityDioramaSvg(model)
  assert.doesNotMatch(svg, /class="cv-tile"/, 'legacy 7-hex tile layout must be gone')
  assert.match(svg, /viewBox="0 0 960 340"/)
  assert.match(svg, /data-building="Stadtkern"/)
  assert.match(svg, /data-building="Aquädukt"/)
  assert.match(svg, /data-building="Große Pyramiden"/)
  assert.match(svg, /class="cv-scaffold"/, 'active build must render visible construction scaffolding')
  assert.match(svg, /data-terraform="IRRIGATION"/)
  assert.match(svg, /data-terraform="ROAD"/)

  assert.equal(adjacentCityId(sampleCities, 'A', '37', 1), '55')
  assert.equal(adjacentCityId(sampleCities, 'A', '37', -1), '55')
})

test('Yield symbols and 3D civic buildings avoid mini numbers and render real 3D structures', () => {
  const symbols = formatYieldSymbols([3, 1, 2, 0])
  assert.deepEqual(symbols.map(s => s.pips), ['🌾🌾🌾', '⚒', '🪙🪙'])
  const tip = formatSectorTooltip({
    cell: 38,
    terrain: 'Fluss',
    resource: 'Weizen',
    yields: [3, 1, 2, 0],
    terraforms: [{label: 'Bewässerung'}, {label: 'Straße'}],
  })
  assert.match(tip, /3 Nahrung/)
  assert.match(tip, /Bewässerung, Straße/)

  const baseGroup = new T.Group()
  models(T, baseGroup, {pieces: [{k: 'Stadt', p: 0, c: 'A', pop: 3, buildings: []}]}, [{x: 0, z: 0, kind: 'Aue'}], () => 0)
  const baseCount = baseGroup.children.reduce((n, m) => n + m.count, 0)

  const builtGroup = new T.Group()
  models(
    T,
    builtGroup,
    {
      pieces: [{
        k: 'Stadt',
        p: 0,
        c: 'A',
        pop: 3,
        build: 'Heilhaus',
        work: 8,
        buildCost: 20,
        buildings: ['Versammlungshalle', 'Speicherhof', 'Brunnen', 'Heiligtum', 'Aquädukt', 'Kaserne', 'Bibliothek', 'Zisterne'],
      }],
    },
    [{x: 0, z: 0, kind: 'Aue'}],
    () => 0
  )
  const builtCount = builtGroup.children.reduce((n, m) => n + m.count, 0)
  assert.ok(builtCount > baseCount + 40, `expected civic buildings to add 3D geometry (${builtCount} vs ${baseCount})`)
  assert.ok(builtGroup.children.length <= 20, `expected <= 20 instanced batches, got ${builtGroup.children.length}`)
})

test('Werkstatt behält den Bauort auch nach Bewegung und zählt die Vorschau einmal', () => {
  const view = buildCityViewModel({
    city: {p: 37, c: 'A'}, grid: {width: 17, height: 13, layout: 'odd-r'},
    planStartUnits: {A3: {p: 36}}, units: {A3: {p: 37}},
    plan: [{type: 'BUILD', unit: 'A3', improvement: 'IRRIGATION'}, {type: 'MOVE', unit: 'A3', to: 37}],
    improvements: {'36': {kind: 'IRRIGATION'}}, roads: {'36': {pillaged: false}},
  })
  assert.equal(view.ringTiles.length, 7)
  const sites = view.ringTiles.flatMap(t => t.terraforms.filter(f => f.underConstruction).map(f => [t.cell, f.kind]))
  assert.deepEqual(sites, [[36, 'IRRIGATION']])
  assert.equal(view.ringTiles.find(t => t.cell === 36).terraforms.length, 2)
})

test('Alte Quadratkarten zeigen nur die vier direkten Nachbarn ohne erfundene Erträge', () => {
  const view = buildCityViewModel({city: {p: 10, c: 'A'}, grid: {width: 9, height: 9, layout: 'square'},
    defaultYields: {Aue: [3, 1, 0, 0]}})
  assert.deepEqual(view.ringTiles.map(t => t.cell), [10, 1, 9, 11, 19])
  assert.ok(view.ringTiles.every(t => !t.yields.some(Boolean)))
})
