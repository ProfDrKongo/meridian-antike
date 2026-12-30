import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import {fileURLToPath} from 'node:url'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {
  CIV_UNIT_SPRITES,
  MAP_UNIT_SPRITES,
  allMapSpriteEntries,
  computeSpriteDrawRect,
  normalizeSpriteCiv,
  normalizeSpriteUnit,
  resolveMapSprite,
  unitSpriteSlot,
} from '../ui/world-sprites.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ALL_UNITS = [
  'Wache', 'Bote', 'Siedler', 'Bauarbeiter', 'Schütze', 'Reiter', 'Katapult',
  'Streitwagen', 'Nil-Bote', 'Unsterbliche', 'Königsbote', 'Armbrustschütze',
  'Han-Pionier', 'Schleuderer', 'Makkabäer',
]

function buildScene(pieces) {
  const group = new T.Group()
  const maxCell = Math.max(0, ...pieces.map(p => p.p || 0))
  const cells = Array.from({length: maxCell + 1}, (_, i) => ({x: 2 * i, z: 0, kind: 'Aue'}))
  models(T, group, {pieces, colors: {A: '#f4c76b', B: '#e97d63', C: '#6fd2cf', D: '#a79eff'}}, cells, () => 0)
  const count = group.children.reduce((sum, m) => sum + m.count, 0)
  return {group, count}
}

function geometrySignature(group) {
  return JSON.stringify(
    group.children.map(m => [m.geometry.type, m.count, m.instanceMatrix.array.slice(0, 16).map(v => Math.round(v * 1000))])
  )
}

test('All 15 unit types build finite 3D miniatures across all 4 realms within batch budget', () => {
  const pieces = []
  let idx = 0
  for (const c of ['A', 'B', 'C', 'D']) {
    for (const k of ALL_UNITS) {
      pieces.push({id: `units:${idx}`, k, c, p: idx, hp: 8, maxHp: 8, fortified: idx % 5 === 0, used: idx % 7 === 0})
      idx++
    }
  }
  const {group, count} = buildScene(pieces)
  assert.ok(count > 1500, `expected rich miniature detail, got ${count} instances`)
  assert.ok(group.children.length <= 20, `expected <= 20 batched meshes, got ${group.children.length}`)
  for (const mesh of group.children) {
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite), 'non-finite matrix entry found')
  }
})

test('Cultural helmets & shields give each realm distinct 3D guard geometry and bespoke special units differ', () => {
  const guardSigs = ['A', 'B', 'C', 'D'].map(c =>
    geometrySignature(buildScene([{id: 'units:1', k: 'Wache', c, p: 0, hp: 8, maxHp: 8}]).group)
  )
  assert.equal(new Set(guardSigs).size, 4, 'each realm Wache should have distinct cultural 3D geometry')

  const specialSigs = [
    ['A', 'Streitwagen'],
    ['A', 'Nil-Bote'],
    ['B', 'Unsterbliche'],
    ['B', 'Königsbote'],
    ['C', 'Armbrustschütze'],
    ['C', 'Han-Pionier'],
    ['D', 'Schleuderer'],
    ['D', 'Makkabäer'],
  ].map(([c, k]) => geometrySignature(buildScene([{id: 'units:1', k, c, p: 0, hp: 8, maxHp: 8}]).group))
  assert.equal(new Set(specialSigs).size, 8, 'every special unit should have bespoke 3D miniature geometry')
})

test('3D tile stacks render up to 5 miniatures visibly in formation', () => {
  let prev = 0
  for (let size = 1; size <= 5; size++) {
    const stack = Array.from({length: size}, (_, i) => ({
      id: `units:${i}`, k: 'Wache', c: 'A', p: 0, hp: 8, maxHp: 8,
    }))
    const {count} = buildScene(stack)
    assert.ok(count > prev, `stack size ${size} should render more instances than ${size - 1}`)
    prev = count
  }
})

test('MeridianScreens resolves every catalog unit to an existing painted image and provides SVG fallback', () => {
  const jsSource = fs.readFileSync(path.join(root, 'ui', 'meridian_screens.js'), 'utf8')
  const cssSource = fs.readFileSync(path.join(root, 'ui', 'meridian_screens.css'), 'utf8')

  const unitSpriteRule = cssSource.split('.unit-sprite')[1].split('}')[0]
  assert.ok(!unitSpriteRule.includes('mix-blend-mode: multiply'), '.unit-sprite must not darken portraits via multiply')

  const sandbox = {
    window: {requestAnimationFrame: () => {}},
    document: {
      getElementById: () => ({
        value: 'A',
        hidden: false,
        inert: false,
        disabled: false,
        textContent: '',
        addEventListener: () => {},
        focus: () => {},
      }),
    },
  }
  vm.runInNewContext(jsSource, sandbox)
  const screens = sandbox.window.MeridianScreens
  assert.ok(screens, 'MeridianScreens global initialized')
  assert.equal(screens.unitSprite('Stadt', 'A'), null, 'Stadt must not render as a unit token')

  for (const civ of ['A', 'B', 'C', 'D']) {
    for (const kind of ALL_UNITS) {
      const asset = screens.resolveUnitAsset(kind, civ)
      assert.equal(asset.mode, 'sprite', `expected painted sprite for ${civ}/${kind}`)
      assert.ok(asset.sprite.startsWith('/assets/images/'), `unexpected path ${asset.sprite}`)
      const diskFile = path.join(root, asset.sprite.slice(1))
      assert.ok(fs.existsSync(diskFile), `missing sprite file on disk: ${diskFile}`)
    }
  }

  const fallback = screens.resolveUnitAsset('Unbekannte Garde', 'A')
  assert.equal(fallback.mode, 'vector')
  assert.ok(fallback.sprite.startsWith('data:image/svg+xml;utf8,'))

  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'images', 'manifest.json'), 'utf8'))
  assert.ok(manifest.sprites, 'manifest.json must declare sprites section')
  for (const [slug, kind, facing] of [['barke', 'Flussbarke', -1], ['galeere', 'Galeere', -1],
    ['transportschiff', 'Großtransporter', 1]]) {
    const key = 'maya-' + slug
    const entry = manifest.sprites[key]
    assert.deepEqual(entry, manifest.images[key])
    const map = resolveMapSprite(kind, 'maya')
    assert.equal(map.src, entry.path)
    assert.equal(map.nativeFacing, facing)
    assert.equal(map.fallback, resolveMapSprite(kind, 'A').src)
    assert.equal(screens.resolveUnitAsset(kind, 'E').sprite, map.src)
    assert.equal(screens.resolveUnitAsset(kind, 'E').fallback, map.fallback)
    assert.equal(entry.fallback, map.fallback)
  }
  assert.equal(screens.leaderInfo('E').portrait, '/assets/images/maya/pakal.webp')
  for (const kind of ['Wache', 'Bote', 'Siedler', 'Bauarbeiter']) {
    const entry = manifest.sprites[kind.toLowerCase()].civs.E
    assert.equal(screens.resolveUnitAsset(kind, 'E').sprite, entry.path)
    assert.equal(resolveMapSprite(kind, 'E').src, entry.path)
    assert.ok(fs.existsSync(path.join(root, 'assets', 'images', entry.file)))
  }
  const holkan = screens.resolveUnitAsset('Holkan', 'E')
  assert.equal(holkan.sprite, manifest.sprites.holkan.path)
  assert.equal(holkan.sprite, resolveMapSprite('holkan', 'Maya').src)
  assert.equal(holkan.fallback, resolveMapSprite('Holkan', 'E').fallback)
  assert.equal(normalizeSpriteCiv('Maya'), 'E')
  for (const slug of ['pakal', 'holkan', 'kalenderkunde', 'observatorium', 'stufenpyramide']) {
    const file = manifest.images['maya-' + slug].file
    assert.equal(file, 'maya/' + slug + '.webp')
    const webp = fs.readFileSync(path.join(root, 'assets', 'images', file))
    assert.equal(webp.toString('ascii', 8, 12), 'WEBP')
    const svg = fs.readFileSync(path.join(root, 'data', 'maya', 'artwork', slug + '.svg'), 'utf8')
    assert.match(svg, /<svg .*viewBox=/)
    assert.doesNotMatch(svg, /<script|<image|href="(?!#)/)
  }
  for (const [key, unitName] of [
    ['archer', 'Schütze'],
    ['chariot', 'Streitwagen'],
    ['hoplite', 'Hoplit'],
    ['trireme', 'Trireme'],
  ]) {
    const entry = manifest.sprites[key]
    assert.ok(entry, `missing manifest sprite entry for ${key}`)
    assert.ok(fs.existsSync(path.join(root, 'assets', 'images', entry.file)), `missing file ${entry.file}`)
    assert.ok(fs.existsSync(path.join(root, entry.fallback.slice(1))), `missing fallback ${entry.fallback}`)
    const resolved = screens.resolveUnitAsset(unitName, 'A')
    assert.equal(resolved.mode, 'sprite')
    assert.equal(resolved.sprite, entry.path)
    assert.equal(resolved.fallback, entry.fallback)
  }
})

test('world-sprites anchors all 4 webp billboards onto hex footpoints and world-models skips duplicates', () => {
  for (const [kind, entry] of Object.entries(MAP_UNIT_SPRITES)) {
    const resolved = resolveMapSprite(kind)
    assert.deepEqual(resolved, entry)
    assert.ok(fs.existsSync(path.join(root, entry.src.slice(1))), `missing map sprite ${entry.src}`)
    const rect = computeSpriteDrawRect({
      x: 200,
      y: 300,
      hexScale: 48,
      imgWidth: 1024,
      imgHeight: 1024,
      entry,
      unitScale: 1,
    })
    assert.equal(Math.round(rect.dw), Math.round(rect.dh), 'square source must keep 1:1 aspect ratio')
    const footY = rect.dy + rect.dh * entry.footAnchorY
    assert.ok(Math.abs(footY - 300) < 0.01, `${kind} footpoint must sit exactly on projected hex center`)
    const slot = unitSpriteSlot(0, 1, false)
    assert.equal(slot.unitScale, 1)
  }
  assert.equal(resolveMapSprite('Unbekannt'), null)

  // Verify world-models.js cleanly skips sprite-backed units when requested (no duplicate 3D figure)
  const cells = [{x: 0, z: 0, kind: 'Aue'}]
  const pieces = [{id: 'units:1', k: 'Schütze', c: 'A', p: 0, hp: 8, maxHp: 8}]
  const fullGroup = new T.Group()
  models(T, fullGroup, {pieces}, cells, () => 0)
  const fullCount = fullGroup.children.reduce((s, m) => s + m.count, 0)
  const skipGroup = new T.Group()
  models(T, skipGroup, {pieces, skipSpriteUnits: new Set(['Schütze'])}, cells, () => 0)
  const skipCount = skipGroup.children.reduce((s, m) => s + m.count, 0)
  assert.ok(fullCount > 20 && skipCount === 0, `expected Schütze 3D figure skipped (${skipCount} vs ${fullCount})`)
})

test('manifest, world-sprites, world-models, and MeridianScreens wire all 20 faction sprites with fallbacks', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'images', 'manifest.json'), 'utf8'))
  const civEntries = [
    ['wache', 'Wache'],
    ['bote', 'Bote'],
    ['siedler', 'Siedler'],
    ['bauarbeiter', 'Bauarbeiter'],
  ]
  const civAliases = [
    ['A', 'Egypt'],
    ['B', 'Persia'],
    ['C', 'China'],
    ['D', 'Israel'],
    ['E', 'Maya'],
  ]
  const seenPaths = new Set()

  for (const [manifestKey, unitName] of civEntries) {
    const block = manifest.sprites[manifestKey]
    assert.ok(block, `missing manifest sprite block for ${manifestKey}`)
    assert.equal(block.unit, unitName)
    assert.ok(fs.existsSync(path.join(root, block.fallback.slice(1))), `missing block fallback ${block.fallback}`)
    for (const [civId, realmName] of civAliases) {
      const civEntry = block.civs?.[civId]
      assert.ok(civEntry, `missing ${manifestKey}.civs.${civId}`)
      assert.equal(civEntry.realm, realmName)
      assert.ok(fs.existsSync(path.join(root, 'assets', 'images', civEntry.file)), `missing file ${civEntry.file}`)
      assert.ok(fs.existsSync(path.join(root, civEntry.fallback.slice(1))), `missing fallback ${civEntry.fallback}`)
      assert.ok(!seenPaths.has(civEntry.path), `duplicate faction sprite path ${civEntry.path}`)
      seenPaths.add(civEntry.path)

      assert.equal(normalizeSpriteCiv(realmName), civId)
      assert.equal(normalizeSpriteUnit(manifestKey), unitName)
      const resolvedById = resolveMapSprite(unitName, civId)
      const resolvedByAlias = resolveMapSprite(manifestKey, realmName)
      assert.deepEqual(resolvedById, resolvedByAlias)
      assert.equal(resolvedById.src, civEntry.path)
      assert.equal(resolvedById.fallback, civEntry.fallback)
      assert.equal(CIV_UNIT_SPRITES[civId][unitName].src, civEntry.path)
    }
  }
  assert.equal(seenPaths.size, 20, 'expected 20 unique faction sprite files')

  // All entries must have grounded footpoints in [0.84, 0.90]
  const allEntries = allMapSpriteEntries()
  assert.ok(allEntries.length >= 20, `expected >= 20 sprite entries, got ${allEntries.length}`)
  for (const {key, entry} of allEntries) {
    assert.ok(entry.footAnchorY >= 0.84 && entry.footAnchorY <= 0.90, `${key} footAnchorY out of range: ${entry.footAnchorY}`)
    assert.ok(fs.existsSync(path.join(root, entry.src.slice(1))), `missing sprite file for ${key}: ${entry.src}`)
    if (entry.fallback) {
      assert.ok(fs.existsSync(path.join(root, entry.fallback.slice(1))), `missing fallback file for ${key}: ${entry.fallback}`)
    }
    const rect = computeSpriteDrawRect({
      x: 150, y: 240, hexScale: 44, imgWidth: 1024, imgHeight: 1024, entry, unitScale: 1,
    })
    assert.equal(Math.round(rect.dw), Math.round(rect.dh), `${key} must keep 1:1 aspect ratio`)
    assert.ok(Math.abs(rect.dy + rect.dh * entry.footAnchorY - 240) < 0.01, `${key} footpoint mismatch`)
  }

  // world-models.js skips only exact civ:kind keys while keeping unskipped fallback units
  const cells = [
    {x: 0, z: 0, kind: 'Aue'},
    {x: 2, z: 0, kind: 'Aue'},
    {x: 4, z: 0, kind: 'Aue'},
    {x: 6, z: 0, kind: 'Aue'},
  ]
  const skippedPieces = [
    {id: 'units:1', k: 'Wache', c: 'A', p: 0, hp: 8, maxHp: 8},
    {id: 'units:2', k: 'Bote', c: 'B', p: 1, hp: 6, maxHp: 6},
    {id: 'units:3', k: 'Siedler', c: 'C', p: 2, hp: 4, maxHp: 4},
    {id: 'units:4', k: 'Bauarbeiter', c: 'D', p: 3, hp: 4, maxHp: 4},
  ]
  const skipSet = new Set(['A:Wache', 'B:Bote', 'C:Siedler', 'D:Bauarbeiter'])
  const allSkippedGroup = new T.Group()
  models(T, allSkippedGroup, {pieces: skippedPieces, skipSpriteUnits: skipSet}, cells, () => 0)
  assert.equal(allSkippedGroup.children.reduce((s, m) => s + m.count, 0), 0, 'all 4 civ:kind sprites should skip 3D meshes')

  const mixedGroup = new T.Group()
  models(T, mixedGroup, {
    pieces: [...skippedPieces, {id: 'units:5', k: 'Wache', c: 'B', p: 0, hp: 8, maxHp: 8}],
    skipSpriteUnits: skipSet,
  }, cells, () => 0)
  assert.ok(mixedGroup.children.reduce((s, m) => s + m.count, 0) > 20, 'unskipped B:Wache must retain 3D fallback mesh')

  // MeridianScreens resolves all 16 faction sprites and valid on-disk fallbacks
  const jsSource = fs.readFileSync(path.join(root, 'ui', 'meridian_screens.js'), 'utf8')
  const sandbox = {
    window: {requestAnimationFrame: () => {}},
    document: {
      getElementById: () => ({
        value: 'A', hidden: false, inert: false, disabled: false, textContent: '', addEventListener: () => {}, focus: () => {},
      }),
    },
  }
  vm.runInNewContext(jsSource, sandbox)
  const screens = sandbox.window.MeridianScreens
  for (const [manifestKey, unitName] of civEntries) {
    for (const [civId] of civAliases) {
      const expected = manifest.sprites[manifestKey].civs[civId]
      const asset = screens.resolveUnitAsset(unitName, civId)
      assert.equal(asset.mode, 'sprite')
      assert.equal(asset.sprite, expected.path)
      assert.equal(asset.fallback, expected.fallback)
      assert.equal(screens.unitSpriteFallback(unitName, civId), expected.fallback)
      assert.ok(fs.existsSync(path.join(root, asset.sprite.slice(1))), `missing ${asset.sprite}`)
      assert.ok(fs.existsSync(path.join(root, asset.fallback.slice(1))), `missing ${asset.fallback}`)
    }
  }
})
