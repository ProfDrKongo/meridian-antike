import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {navalCargoState, navalCommands, pruneStack, WATER_UNIT_KINDS} from '../ui/unit-stack.mjs'
import {buildingBlockReasons} from '../ui/city-view.mjs'
import {buildProjectInfoModel} from '../ui/project-info.mjs'
import {resolveMapSprite} from '../ui/world-sprites.mjs'

const fleet = {
  ship: {k: 'Großtransporter', c: 'E', p: 9, cargo_capacity: 3, cargo_ids: ['guard', 'horse'], ocean_capable: true},
  guard: {k: 'Holkan', c: 'E', p: 9, loaded_in: 'ship', slot_cost: 1},
  horse: {k: 'Reiter', c: 'E', p: 9, loaded_in: 'ship', slot_cost: 2},
}
const land = {type: 'DISEMBARK', unit: 'guard', to: 10}
const all = {type: 'DISEMBARK_ALL', ship: 'ship', to: 10}

test('Maya transport switches focus, counts heavy slots and warns before losing passengers', () => {
  for (const id of ['ship', 'guard', 'horse']) {
    const cargo = navalCargoState(id, fleet, [land, all])
    assert.equal(cargo.shipId, 'ship')
    assert.deepEqual(cargo.focusTargets.filter(t => t.active).map(t => t.id), [id])
    assert.equal(cargo.cargoUsed, 3)
    assert.equal(cargo.cargoCapacity, 3)
    assert.match(cargo.sinkWarning, /3.3.*Versenkung/)
    assert.equal(cargo.oceanCapable, true)
  }
  assert.deepEqual(pruneStack(Object.keys(fleet), fleet, 9, 'E'), ['ship'])
  assert.equal(navalCargoState('ship', {ship: {...fleet.ship, cargo_ids: []}}).sinkWarning, '')
})

test('E only boards a legal adjacent transport and preserves the exact action', () => {
  const units = {ship: {...fleet.ship, cargo_ids: []}, guard: {p: 10, c: 'E', k: 'Holkan'}}
  const embark = {type: 'EMBARK', unit: 'guard', ship: 'ship'}
  const commands = navalCommands(navalCargoState('guard', units, [embark, all]), units)
  assert.equal(commands.length, 1)
  assert.equal(commands[0].key, 'e')
  assert.equal(commands[0].action, embark)
  assert.equal(commands[0].cell, 9)
  assert.deepEqual(navalCommands(navalCargoState('guard', units, []), units), [])
})

test('L lands only focused passenger, or the whole party from ship focus', () => {
  for (const [id, expected] of [['guard', land], ['ship', all]]) {
    const state = navalCargoState(id, fleet, [land, all, {...all, ship: 'other'}])
    const commands = navalCommands(state, fleet).filter(x => x.key === 'l')
    assert.deepEqual(commands.map(x => x.action), [expected])
    assert.equal(commands[0].cell, 10)
    assert.equal(commands[0].kind, 'land')
  }
  assert.deepEqual(navalCommands(navalCargoState('ship', fleet, []), fleet), [])
})

test('Harbor and all vessel classes require water access, new ships have local fallback images', () => {
  const manifest = JSON.parse(readFileSync(new URL('../assets/images/manifest.json', import.meta.url))).images
  for (const item of ['Hafen', ...WATER_UNIT_KINDS]) {
    const args = {city: {c: 'E'}, item, cityTerrain: 'Hügel'}
    assert.deepEqual(buildingBlockReasons(args), [item === 'Hafen' ? 'Küste oder Flussmündung erforderlich' : 'Benötigt Fluss oder Küste'])
    assert.equal(buildingBlockReasons({...args, neighborTerrains: ['Fluss']}).length, item === 'Hafen' ? 1 : 0)
    assert.deepEqual(buildingBlockReasons({...args, neighborTerrains: ['Fluss'], hasEstuary: true}), [])
    assert.deepEqual(buildingBlockReasons({...args, neighborTerrains: ['Meer']}), [])
  }
  for (const kind of ['Flussbarke','Galeere','Großtransporter','Kriegsgaleone']) {
    const {src, fallback} = resolveMapSprite(kind, 'E')
    assert.ok(Object.values(manifest).some(x => x.unit === kind && x.path === src))
    for (const path of [src, fallback]) assert.ok(existsSync(new URL('..' + path, import.meta.url)))
  }
  const harbor = buildProjectInfoModel('Hafen')
  assert.ok(existsSync(new URL('..' + harbor.image, import.meta.url)))
  assert.match(harbor.conditions.join(' '), /Flussmündung/)
})

test('Ship info uses doctrine slots and explains protection against storms', () => {
  const state = {units: {Großtransporter: [20, 1, 2, 1, 'Optik']}, v: {
    shipSpecs: {Großtransporter: {cargo_capacity: 3, ocean_capable: true}},
    navalBonuses: {C: {extra_cargo_slots: 1}}
  }}
  for (const realm of 'ABCDE') {
    const info = buildProjectInfoModel('Großtransporter', {state, realm})
    assert.equal(info.effects.find(e => e.label === 'Frachtplätze').value, realm === 'C' ? '4' : '3')
    assert.match(info.conditions.join(' '), /Optik und Gilde oder Signal/)
  }
})
