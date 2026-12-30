import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {estimateCombatPreview} from '../ui/combat-feedback.mjs'
import {mayaSelection} from '../ui/map-selector.mjs'
import {describeTechDetails, planResearchPath} from '../ui/research-tree.mjs'

const ui = file => readFileSync(new URL('../ui/' + file, import.meta.url), 'utf8')

test('Maya can be selected in both realm selectors and start with the correct leader', () => {
  const html = ui('index.html')
  for (const id of ['start-realm', 'realm']) {
    const select = html.split('<select id="' + id + '"')[1].split('</select>')[0]
    assert.match(select, /value="E">K’inich Janaab’ Pakal · Maya/)
  }
  const elements = {}
  const document = {getElementById(id) { return elements[id] ??= {focus() {}, addEventListener() {}} }}
  const window = {}
  runInNewContext(ui('meridian_screens.js'), {document, window})
  const screens = window.MeridianScreens
  screens.showStart({realm: 'E', seed: 19})
  assert.equal(screens.selection().realm, 'E')
  assert.equal(elements['start-leader-name'].textContent, 'K’inich Janaab’ Pakal')
  assert.match(elements['start-leader-realm'].textContent, /Ajaw · Maya · Palenque/)
  assert.match(elements['start-leader-portrait'].src, /maya\/pakal/)
})

test('AI Maya are opt-in outside tiny, playable Maya always participate', () => {
  for (const size of ['tiny', 'small', 'medium', 'large']) {
    assert.equal(mayaSelection('A', size, false).include, false)
    assert.equal(mayaSelection('A', size, true).include, size !== 'tiny')
    assert.equal(mayaSelection('E', size, false).include, true)
    assert.equal(mayaSelection('E', size, false).available, false)
  }
})

test('Calendar research unlocks Holkan and Observatory, masonry unlocks stepped pyramid', () => {
  const catalog = {Bogen: [12, []], Maurer: [14, []], Kalenderkunde: [12, ['Bogen']]}
  const data = {catalog, units: {Holkan: [12, 3, 4, 1, 'Kalenderkunde']},
    buildings: {Observatorium: [18, 4, 'Kalenderkunde'], Stufenpyramide: [24, 5, 'Maurer']}}
  const calendar = describeTechDetails('Kalenderkunde', data)
  assert.deepEqual(planResearchPath(catalog, [], null, 'Kalenderkunde'), ['Bogen', 'Kalenderkunde'])
  assert.match(calendar.artwork.src, /maya\/kalenderkunde/)
  assert.deepEqual(calendar.effects.map(e => e.label), ['Holkan', 'Observatorium'])
  assert.deepEqual(describeTechDetails('Maurer', data).effects.map(e => e.label), ['Stufenpyramide'])
})

test('Holkan attack bonus uses origin, defense stacks with forest for melee only', () => {
  const hit = (kind, attackerTile, targetTile, defender = 'Holkan') => estimateCombatPreview({
    attacker: {k: kind}, targetKind: 'units', target: {k: defender, hp: 9},
    attackerTile, targetTile, baseDamage: 4,
  }).damage
  for (const cover of ['Sumpf', 'Hügel', 'Forst']) {
    const forest = Number(cover === 'Forst')
    assert.equal(hit('Holkan', cover, 'Aue'), 5)
    assert.equal(hit('Holkan', 'Aue', cover, 'Wache'), 4 - forest)
    assert.equal(hit('Wache', 'Aue', cover), 3 - forest)
    assert.equal(hit('Schütze', 'Aue', cover), 4 - forest)
    for (const mounted of ['Reiter', 'Streitwagen']) {
      assert.equal(hit(mounted, 'Aue', cover), 4 - forest)
      assert.equal(hit(mounted, cover, 'Wüste'), 5)
    }
  }
})
