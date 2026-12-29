import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {
  adjacentCityId,
  buildCityViewModel,
  buildingBlockReasons,
  buildProductionProgressGrid,
  canManageOwnCity,
  computeScrollOverflowState,
  describeDeficitStatus,
  explainCityFoodAndGrowth,
  formatCityHeaderData,
  formatSectorTooltip,
  formatYieldSymbols,
  layoutCitySceneOverlays,
  renderCityDioramaSvg,
  requiresFirstCityProduction,
  resolveQuickBuildPlan,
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

test('layoutCitySceneOverlays prevents overlapping and edge-clipped labels in crowded 3D cities', () => {
  const model = buildCityViewModel({
    cityId: '37',
    city: {
      c: 'A',
      p: 37,
      name: 'Memphis',
      pop: 6,
      buildings: [
        'Palast', 'Versammlungshalle', 'Speicherhof', 'Brunnen', 'Zisterne',
        'Badeanlage', 'Heilhaus', 'Aquädukt', 'Heiligtum', 'Kaserne', 'Bibliothek',
      ],
      wonders: ['Große Pyramiden'],
      build: 'Stadtmauer',
    },
    grid: {width: 17, height: 13, layout: 'hex'},
    tiles: [
      [37, 'Aue', 'A'], [38, 'Fluss', 'A'], [36, 'Forst', 'A'],
      [20, 'Hügel', 'A'], [21, 'Aue', 'A'], [54, 'Sumpf', 'A'], [55, 'Wüste', 'A'],
    ],
    tileYields: {
      38: [3, 1, 1, 0], 36: [1, 3, 0, 0], 20: [0, 2, 3, 0],
      21: [3, 1, 0, 0], 54: [1, 0, 0, 1], 55: [0, 1, 0, 0],
    },
    improvements: {'38': {kind: 'IRRIGATION', built_round: 2}},
    roads: {'38': {civ: 'A', built_round: 3, pillaged: false}},
  })
  // Deliberately cluster raw projections near the center & extreme edges to stress-test de-overlapping & clamping
  const buildingProjections = [
    {id: 'core:Stadtkern', name: 'Stadtkern', icon: '🏛', u: 50, v: 52, inView: true, isCore: true},
    ...model.buildingLayers.map((b, i) => ({
      ...b,
      u: i === 0 ? 1 : i === 1 ? 99 : 48 + (i % 3) * 2,
      v: i === 0 ? 2 : i === 1 ? 98 : 50 + (i % 2) * 2,
      inView: true,
    })),
  ]
  const ringProjections = model.ringTiles.slice(1).map((t, i) => ({
    cell: t.cell,
    u: i % 2 === 0 ? 2 : 98,
    v: 15 + i * 14,
    inView: true,
  }))

  const placed = layoutCitySceneOverlays({
    buildingProjections,
    ringProjections,
    ringTiles: model.ringTiles,
    cityName: 'Memphis',
    pop: 6,
    buildingEffects: {Versammlungshalle: '+1 Stabilität'},
    workProgress: '8 / 20 Arbeit',
    width: 960,
    height: 340,
  })

  assert.ok(placed.some(p => p.isCore && p.text.includes('Stadtkern')))
  assert.ok(placed.some(p => p.underConstruction && p.text.includes('Stadtmauer') && p.tooltip.includes('8 / 20 Arbeit')))
  assert.ok(placed.filter(p => p.kind === 'building' && !p.isCore && !p.underConstruction).every(p => p.compact))

  for (let i = 0; i < placed.length; i++) {
    const a = placed[i]
    assert.ok(a.x - a.w / 2 >= 0 && a.x + a.w / 2 <= 960, `item ${a.id} clipped horizontally: ${a.x} ± ${a.w / 2}`)
    assert.ok(a.y - a.h / 2 >= 0 && a.y + a.h / 2 <= 340, `item ${a.id} clipped vertically: ${a.y} ± ${a.h / 2}`)
    for (let j = i + 1; j < placed.length; j++) {
      const b = placed[j]
      const overlapX = (a.w + b.w) / 2 - Math.abs(a.x - b.x)
      const overlapY = (a.h + b.h) / 2 - Math.abs(a.y - b.y)
      assert.ok(overlapX <= 0.01 || overlapY <= 0.01, `items ${a.id} and ${b.id} overlap (${overlapX.toFixed(1)}x${overlapY.toFixed(1)})`)
    }
  }
})

test('describeDeficitStatus and explainCityFoodAndGrowth expose locks, bankruptcy levels, and food deductions', () => {
  const stage2 = describeDeficitStatus({
    treasury: -7,
    net_per_turn: -3,
    deficit_rounds: 2,
    bankruptcy_level: 2,
    gold_locked: true,
    last_bankruptcy_action: 'Stufe 2 (Runde 2): Forschung −50 %',
  })
  assert.equal(stage2.inDeficit, true)
  assert.equal(stage2.goldLocked, true)
  assert.equal(stage2.bankruptcyLevel, 2)
  assert.match(stage2.pillText, /Bankrott St\. 2 \(2 R\.\) · Gold gesperrt/)
  assert.ok(stage2.lockItems.some(x => x.includes('Rush-Buy')))
  assert.ok(stage2.lockItems.some(x => x.includes('Spionage')))

  const foodReport = explainCityFoodAndGrowth({
    city: {
      c: 'B',
      pop: 5,
      income: [2, 4, 3, 2],
      buildings: ['Kornspeicher'],
      specialists: ['Gelehrter'],
      disease: {paused: true, loss: [1, 0, 0, 0]},
    },
    town: {growth: 0, capacity: 3, health: 1, stability: -2},
    economyPolicy: 'MERCANTILISM',
    ringTiles: [{terrain: 'Aue', yields: [3, 1, 0, 0]}],
  })
  assert.equal(foodReport.tone, 'stalled')
  assert.ok(foodReport.deductions.some(d => d.includes('Spezialist')))
  assert.ok(foodReport.deductions.some(d => d.includes('Merkantilismus')))
  assert.ok(foodReport.deductions.some(d => d.includes('Weide ruht')))
  assert.ok(foodReport.deductions.some(d => d.includes('Seuchenkrise')))
  assert.ok(foodReport.deductions.some(d => d.includes('Bevölkerungsbedarf')))
  assert.ok(foodReport.deductions.some(d => d.includes('Überlastung (5/3 Kapazität)')))
  assert.ok(foodReport.deductions.some(d => d.includes('Unruhen-Drossel')))
})

test('formatCityHeaderData, buildProductionProgressGrid, and resolveQuickBuildPlan power Civ-3 City Screen', () => {
  const hdr = formatCityHeaderData({
    city: {culture: 12},
    town: {culture: 14, rate: 3, nextBorder: 25},
    citySupply: {resources: ['Eisen', 'Weizen']},
    empireSupply: {Eisen: 2, Weizen: 1, Gold: 1},
  })
  assert.equal(hdr.resources[0].name, 'Eisen')
  assert.equal(hdr.resources[0].local, true)
  assert.equal(hdr.resources[0].count, 2)
  assert.ok(hdr.resources.some(r => r.name === 'Gold' && !r.local && r.category === 'luxury'))
  assert.equal(hdr.borderTurns, 4)

  const grid = buildProductionProgressGrid(7, 14, 16)
  assert.equal(grid.pct, 50)
  assert.equal(grid.total, 14)
  assert.equal(grid.filled, 7)

  // Empty city -> PRODUCE
  const produce = {type: 'PRODUCE', city: '37', item: 'Siedler'}
  assert.equal(resolveQuickBuildPlan({
    cityId: '37', city: {build: null, queue: []}, item: 'Siedler',
    options: [produce], planLength: 0, isCultureMode: true,
  }).kind, 'produce')

  // Active item -> active
  assert.equal(resolveQuickBuildPlan({
    cityId: '37', city: {build: 'Wache', queue: []}, item: 'Wache',
    options: [], planLength: 0, isCultureMode: true,
  }).kind, 'active')

  // Queued item -> PRIORITY promote
  const promote = {type: 'PRIORITY', city: '37', index: 1}
  assert.equal(resolveQuickBuildPlan({
    cityId: '37', city: {build: 'Wache', queue: ['Markt']}, item: 'Markt',
    options: [promote], planLength: 0, isCultureMode: true,
  }).kind, 'promote')

  // Active build switch in culture mode -> QUEUE + PRIORITY preserving previous work
  const qOpt = {type: 'QUEUE', city: '37', item: 'Kornspeicher'}
  const switched = resolveQuickBuildPlan({
    cityId: '37', city: {build: 'Wache', queue: []}, item: 'Kornspeicher',
    options: [qOpt], planLength: 0, isCultureMode: true,
  })
  assert.equal(switched.kind, 'switch')
  assert.deepEqual(switched.actions, [qOpt, {type: 'PRIORITY', city: '37', index: 1}])
  assert.deepEqual(switched.queueOnlyAction, qOpt)

  // Non-culture mode & full culture queue fallback -> direct PRODUCE switch
  const directSwitch = {type: 'PRODUCE', city: '37', item: 'Bote'}
  const classicSwitched = resolveQuickBuildPlan({
    cityId: '37', city: {build: 'Wache', queue: []}, item: 'Bote',
    options: [directSwitch], planLength: 0, isCultureMode: false,
  })
  assert.equal(classicSwitched.kind, 'switch')
  assert.deepEqual(classicSwitched.actions, [directSwitch])
  assert.equal(classicSwitched.queueOnlyAction, null)

  const fullQueueSwitched = resolveQuickBuildPlan({
    cityId: '37', city: {build: 'Wache', queue: ['A', 'B', 'C', 'D']}, item: 'Bote',
    options: [directSwitch], planLength: 0, isCultureMode: true,
  })
  assert.equal(fullQueueSwitched.kind, 'switch')
  assert.deepEqual(fullQueueSwitched.actions, [directSwitch])

  // canManageOwnCity ignores turn_owner/active and checks only ownership, live frame, mode, and winner
  assert.deepEqual(
    canManageOwnCity({mode: 'human', winner: null, n: 4, head: 4, player: 'A', city: {c: 'A'}}),
    {allowed: true, reason: null}
  )
  assert.equal(
    canManageOwnCity({mode: 'human', winner: null, n: 2, head: 4, player: 'A', city: {c: 'A'}}).reason,
    'Verlauf (auf Live wechseln)'
  )
  assert.equal(
    canManageOwnCity({mode: 'arena', winner: null, n: 4, head: 4, player: 'A', city: {c: 'A'}}).reason,
    'KI-Arena (Beobachtung)'
  )
  assert.equal(
    canManageOwnCity({mode: 'human', winner: 'A', n: 4, head: 4, player: 'A', city: {c: 'A'}}).reason,
    'Partie beendet'
  )
  assert.equal(
    canManageOwnCity({mode: 'human', winner: null, n: 4, head: 4, player: 'A', city: {c: 'B'}}).reason,
    'Fremde Stadt'
  )
})

test('computeScrollOverflowState tracks top/bottom overflow cues accurately', () => {
  // No overflow -> both cues hidden.
  assert.deepEqual(
    computeScrollOverflowState({scrollTop: 0, clientHeight: 240, scrollHeight: 240}),
    {hasOverflow: false, canScrollUp: false, canScrollDown: false, upLabel: '↑ Nach oben', downLabel: 'Weitere Aufträge ↓'}
  )
  // At top with overflow below.
  assert.deepEqual(
    computeScrollOverflowState({scrollTop: 0, clientHeight: 200, scrollHeight: 420, hiddenBelowCount: 6}),
    {hasOverflow: true, canScrollUp: false, canScrollDown: true, upLabel: '↑ Nach oben', downLabel: '+6 weitere ↓'}
  )
  // Mid-scroll -> both cues visible.
  assert.deepEqual(
    computeScrollOverflowState({scrollTop: 90, clientHeight: 200, scrollHeight: 420, hiddenAboveCount: 3, hiddenBelowCount: 4}),
    {hasOverflow: true, canScrollUp: true, canScrollDown: true, upLabel: '↑ +3 oben', downLabel: '+4 weitere ↓'}
  )
  // At bottom -> only up cue visible.
  assert.deepEqual(
    computeScrollOverflowState({scrollTop: 220, clientHeight: 200, scrollHeight: 420, hiddenAboveCount: 5}),
    {hasOverflow: true, canScrollUp: true, canScrollDown: false, upLabel: '↑ +5 oben', downLabel: 'Weitere Aufträge ↓'}
  )
})

test('buildingBlockReasons mirrors engine prerequisites for culture, disease, harbor, palace, and wonders', () => {
  const baseCity = {c: 'A', name: 'Memphis', buildings: [], build: null, queue: [], culture: 0}
  const otherCity = {c: 'A', name: 'Theben', buildings: ['Palast'], build: 'Große Bibliothek', queue: []}
  const allCities = {'37': baseCity, '70': otherCity}

  // Prerequisite buildings
  assert.deepEqual(
    buildingBlockReasons({item: 'Abwasserkanal', kind: 'Gebäude', city: baseCity, isDiseaseMode: true}),
    ['Benötigt Brunnen']
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Abwasserkanal', kind: 'Gebäude', city: {...baseCity, buildings: ['Brunnen']}, isDiseaseMode: true}),
    []
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Tempel', kind: 'Gebäude', city: baseCity, isCultureMode: true}),
    ['Benötigt Heiligtum']
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Arsenal', kind: 'Gebäude', city: baseCity, isCultureMode: true}),
    ['Benötigt Kaserne']
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Badeanlage', kind: 'Gebäude', city: baseCity, isCultureMode: true}),
    ['Benötigt Brunnen']
  )
  // Harbor needs river/sea neighbor
  assert.deepEqual(
    buildingBlockReasons({item: 'Hafenlager', kind: 'Gebäude', city: baseCity, neighborTerrains: ['Aue', 'Wald'], isCultureMode: true}),
    ['Benötigt Fluss oder Küste']
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Hafenlager', kind: 'Gebäude', city: baseCity, neighborTerrains: ['Aue', 'Fluss'], isCultureMode: true}),
    []
  )
  // Palace needs 30 culture & once per realm
  assert.deepEqual(
    buildingBlockReasons({item: 'Palast', kind: 'Gebäude', city: baseCity, allCities, isCultureMode: true}),
    ['Benötigt 30 Kultur', 'Einmal pro Reich']
  )
  // Monuments need 25 culture + required building
  assert.deepEqual(
    buildingBlockReasons({item: 'Tempel von Karnak', kind: 'Weltwunder', city: baseCity, isCultureMode: true}),
    ['Benötigt Tempel', 'Benötigt 25 Kultur']
  )
  // Wonder already in progress in another own city
  assert.deepEqual(
    buildingBlockReasons({item: 'Große Bibliothek', kind: 'Weltwunder', city: baseCity, allCities, isCultureMode: true}),
    ['Im Bau in Theben']
  )
  // Regular building with no hidden prerequisite stays unblocked
  assert.deepEqual(
    buildingBlockReasons({item: 'Kaserne', kind: 'Gebäude', city: baseCity, allCities, isCultureMode: true, isDiseaseMode: true}),
    []
  )
  // Water units require river or sea access
  assert.deepEqual(
    buildingBlockReasons({item: 'Nil-Bote', kind: 'Sondereinheit', city: baseCity, cityTerrain: 'Aue', neighborTerrains: ['Aue', 'Hügel', 'Wüste']}),
    ['Benötigt Fluss oder Küste']
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Nil-Bote', kind: 'Sondereinheit', city: baseCity, cityTerrain: 'Aue', neighborTerrains: ['Aue', 'Fluss']}),
    []
  )
  assert.deepEqual(
    buildingBlockReasons({item: 'Trireme', kind: 'Einheit', city: baseCity, cityTerrain: 'Aue', neighborTerrains: ['Wüste']}),
    ['Benötigt Fluss oder Küste']
  )
})
