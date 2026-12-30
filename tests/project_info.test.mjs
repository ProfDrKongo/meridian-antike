import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {BUILDING_VISUALS, resolveQuickBuildPlan} from '../ui/city-view.mjs'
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

test('all buildings and 13 wonders exist in both manifests and on disk', () => {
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
  assert.equal(manifestEntries.length, 50 + Number(Object.hasOwn(uiManifest.entries, 'Hafen')))
  assert.equal(Object.keys(BUILDING_ASSETS).length, manifestEntries.length)

  for (const [name, entry] of manifestEntries) {
    assert.ok(BUILDING_ASSETS[name], `missing BUILDING_ASSETS entry for ${name}`)
    assert.equal(BUILDING_ASSETS[name].path, entry.path)
    assert.ok(entry.path.startsWith('/assets/images/') && entry.path.endsWith('.webp'))
    const rel = entry.path.replace(/^\/assets\/images\//, '')
    assert.ok(registeredFiles.has(rel), `${rel} must be registered in assets/images/manifest.json`)
    const diskPath = path.join(root, 'assets', 'images', rel)
    assert.ok(fs.existsSync(diskPath), `missing artwork on disk: ${diskPath}`)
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

test('Maya projects keep their distinct effects and allow a legal order from the info modal', () => {
  const state = {
    player: 'E',
    special: {E: {building: 'Observatorium', buildings: ['Observatorium', 'Stufenpyramide'], units: ['Holkan']}},
    catalogs: {E: {units: {Holkan: [12, 3, 4, 1, 'Kalenderkunde']}}},
    buildings: {Observatorium: [18, 4, 'Kalenderkunde'], Stufenpyramide: [24, 5, 'Maurer']},
  }
  const city = {c: 'E', buildings: [], disease: {}}
  for (const [name, cost, tech] of [['Holkan', 12, 'Kalenderkunde'], ['Observatorium', 18, 'Kalenderkunde'], ['Stufenpyramide', 24, 'Maurer']]) {
    const model = buildProjectInfoModel(name, {state, city})
    assert.equal(model.category, name === 'Holkan' ? 'Sondereinheit' : 'Sondergebäude')
    assert.equal(model.workCost, cost)
    assert.equal(model.requiredTech, tech)
    assert.equal(model.isWonder, false)
    const effects = Object.fromEntries(model.effects.map(e => [e.label, e.value]))
    if (model.isUnit) {
      assert.equal(effects.Lebenspunkte, '9 LP')
      assert.equal(effects.Kampfschaden, '4')
      assert.equal(effects.Reichweite, '1 Feld')
      assert.match(model.conditions.join(' '), /Forst.*Sumpf.*Hügel.*Nahkampf.*Reiter.*Ebene/)
    } else {
      assert.equal(BUILDING_VISUALS[name].category, 'special')
      assert.match(model.image, /maya\/.*\.webp$/)
      assert.match(model.fallback, /^data:image\/svg/)
      if (name === 'Observatorium') {
        assert.equal(effects.Wissen, '+2/R')
        assert.match(model.conditions.join(' '), /Nahrung.*vierten Runde/)
      } else {
        assert.equal(effects.Kultur, '+3/R')
        assert.equal(effects.Prestige, '+1')
        assert.equal(effects.Unterhalt, '2 Gold/R')
        assert.equal(effects.Seuchenschutz, undefined)
      }
    }
    const option = {type: 'PRODUCE', city: '27', item: name}
    const resolved = resolveQuickBuildPlan({cityId: '27', city, item: name, options: [option]})
    const action = resolveProjectInfoBuildAction({name, cityId: '27', city, resolved, manageGate: {allowed: true}})
    assert.equal(action.disabled, false)
    assert.deepEqual(action.actions, [option])
  }
})
