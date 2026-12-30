import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {
  BUILDING_ASSETS,
  PROJECT_DESCRIPTIONS,
  buildProjectInfoModel,
  buildingFallbackSvg,
  resolveBuildingAsset,
  resolveProjectInfoBuildAction,
} from '../ui/project-info.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('all 35 buildings and 13 wonders exist in UI manifest, asset manifest, and on disk as WebP', () => {
  const uiManifest = JSON.parse(
    fs.readFileSync(path.join(root, 'ui', 'assets', 'buildings', 'manifest.json'), 'utf8')
  )
  const assetManifest = JSON.parse(
    fs.readFileSync(path.join(root, 'assets', 'images', 'manifest.json'), 'utf8')
  )
  const registeredFiles = new Set(
    Object.values(assetManifest.images || {}).map(entry => entry.file)
  )

  const manifestEntries = Object.entries(uiManifest.entries || {})
  assert.equal(manifestEntries.length, 48)
  assert.equal(Object.keys(BUILDING_ASSETS).length, 48)

  for (const [name, entry] of manifestEntries) {
    assert.ok(BUILDING_ASSETS[name], `missing BUILDING_ASSETS entry for ${name}`)
    assert.equal(BUILDING_ASSETS[name].path, entry.path)
    assert.ok(entry.path.startsWith('/assets/images/') && entry.path.endsWith('.webp'))
    const rel = entry.path.replace(/^\/assets\/images\//, '')
    assert.ok(registeredFiles.has(rel), `${rel} must be registered in assets/images/manifest.json`)
    const diskPath = path.join(root, 'assets', 'images', rel)
    assert.ok(fs.existsSync(diskPath), `missing WebP file on disk: ${diskPath}`)
    assert.ok(PROJECT_DESCRIPTIONS[name]?.length >= 25, `missing description for ${name}`)
  }

  const unknown = resolveBuildingAsset('Unbekanntes Bauwerk')
  assert.ok(unknown.path.startsWith('data:image/svg+xml;utf8,'))
  assert.ok(buildingFallbackSvg('Test').startsWith('data:image/svg+xml;utf8,'))
})

test('buildProjectInfoModel returns structured effects, Brunnen dual hygiene/culture info, and conditions', () => {
  const sampleState = {
    player: 'A',
    buildings: {
      Brunnen: [12, 0, null],
      Nilometer: [12, 4, 'Wagenbau'],
    },
    wonders: {
      'Große Pyramiden': [105, 10, 'Maurer'],
    },
    units: {
      Wache: [9, 2, 4, 1, null],
    },
    catalogs: {A: {units: {Wache: [9, 2, 4, 1, null]}}},
    special: {A: {building: 'Nilometer', units: ['Streitwagen', 'Nil-Bote']}},
    v: {disease: {enabled: true}},
  }

  const well = buildProjectInfoModel('Brunnen', {state: sampleState})
  assert.equal(well.category, 'Gebäude')
  assert.equal(well.era, 'Antike')
  assert.ok(well.effects.some(e => e.label === 'Gesundheit' && e.value === '+1'))
  assert.ok(well.effects.some(e => e.label === 'Versorgung' && e.value === '+1'))
  assert.ok(well.effects.some(e => e.label === 'Seuchenschutz' && e.value === '+25 Hygiene'))
  assert.ok(well.conditions.some(c => c.includes('Stein')))

  const pyramid = buildProjectInfoModel('Große Pyramiden', {state: sampleState})
  assert.equal(pyramid.isWonder, true)
  assert.ok(pyramid.conditions.some(c => c.includes('Einmalig pro Partie')))
  assert.ok(pyramid.effects.some(e => e.label === 'Unterhalt' && e.value === 'Kein Unterhalt'))

  const guard = buildProjectInfoModel('Wache', {state: sampleState})
  assert.equal(guard.isUnit, true)
  assert.ok(guard.effects.some(e => e.label === 'Kampfschaden' && e.value === '4'))
})

test('City Screen wires (i) buttons with stopPropagation, diorama toggle, and cleaned tautology texts', () => {
  const html = fs.readFileSync(path.join(root, 'ui', 'index.html'), 'utf8')
  assert.match(html, /id="project-info-modal"/)
  assert.match(html, /id="project-info-effects"/)
  assert.match(html, /id="project-info-conditions"/)

  const gameJs = fs.readFileSync(path.join(root, 'ui', 'game.js'), 'utf8')
  assert.match(gameJs, /city-build-tile/)
  assert.match(gameJs, /city-info-btn/)
  assert.match(gameJs, /event\.stopPropagation\(\)/)
  assert.match(gameJs, /city-diorama-toggle/)
  assert.match(gameJs, /project-info-modal/)

  const antikePy = fs.readFileSync(path.join(root, 'rules', 'antike.py'), 'utf8')
  assert.doesNotMatch(antikePy, /Elite-Streitwagen/)
  assert.doesNotMatch(antikePy, /Steinschleuderer/)
  assert.match(antikePy, /Nilometer-Nothilfe/)
  assert.match(antikePy, /Nachbarschaftshilfe \(1 statt 3 Gold\)/)
  assert.match(html, /id="project-info-build"/)
  assert.match(html, /id="project-info-queue"/)
  assert.match(html, /id="project-info-action-hint"/)
})

test('resolveProjectInfoBuildAction covers buildable, built, unique, active+queue, and locked states', () => {
  const baseCity = {c: 'A', p: 37, build: 'Wache', buildings: ['Kornspeicher'], wonders: []}
  const ok = resolveProjectInfoBuildAction({
    name: 'Kaserne',
    cityId: '37',
    city: baseCity,
    resolved: {kind: 'switch', actions: [{type: 'PRODUCE', city: '37', item: 'Kaserne'}], queueOnlyAction: {type: 'QUEUE', city: '37', item: 'Kaserne'}},
    roundsShort: '2R',
    manageGate: {allowed: true, reason: ''},
  })
  assert.equal(ok.disabled, false)
  assert.equal(ok.label, 'Bauauftrag setzen · 2R')
  assert.equal(ok.actions.length, 1)
  assert.ok(ok.queueAction)

  const built = resolveProjectInfoBuildAction({
    name: 'Kornspeicher',
    cityId: '37',
    city: baseCity,
    manageGate: {allowed: true, reason: ''},
  })
  assert.equal(built.disabled, true)
  assert.equal(built.label, 'Bereits errichtet')

  const uniqueWonder = resolveProjectInfoBuildAction({
    name: 'Große Pyramiden',
    isWonder: true,
    cityId: '37',
    city: baseCity,
    wondersBuilt: {'Große Pyramiden': {civ: 'B'}},
    profileName: c => ({B: 'Persien'}[c] || c),
  })
  assert.equal(uniqueWonder.disabled, true)
  assert.equal(uniqueWonder.label, 'Nur einmal baubar')
  assert.match(uniqueWonder.hint, /Persien/)

  const active = resolveProjectInfoBuildAction({
    name: 'Wache',
    cityId: '37',
    city: baseCity,
    resolved: {kind: 'active', actions: [], queueOnlyAction: {type: 'QUEUE', city: '37', item: 'Wache'}},
    manageGate: {allowed: true, reason: ''},
  })
  assert.equal(active.disabled, true)
  assert.equal(active.label, 'Bereits in Bau')
  assert.ok(active.queueAction)

  const locked = resolveProjectInfoBuildAction({
    name: 'Bibliothek',
    cityId: '37',
    city: baseCity,
    resolved: {kind: 'blocked', actions: []},
    blockReasons: ['Benötigt Archiv'],
    manageGate: {allowed: true, reason: ''},
  })
  assert.equal(locked.disabled, true)
  assert.equal(locked.hint, 'Benötigt Archiv')
})
