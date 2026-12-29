import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {
  WONDER_CATALOG,
  detectNewlyBuiltWonders,
  getWonderShowcase,
  wonderFallbackSvg,
} from '../ui/wonder-showcase.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const ALL_WONDERS = [
  'Große Pyramiden',
  'Große Bibliothek',
  'Hängende Gärten',
  'Apadana von Persepolis',
  'Terrakotta-Armee',
  'Große Mauer',
  'Großer Leuchtturm',
  'Seidenstraßen-Tor',
  'Tempel von Karnak',
  'Königlicher Garten',
  'Kaiserliches Observatorium',
  'Tempel von Jerusalem',
  'Monumentales Wasserwerk',
]

test('WONDER_CATALOG covers all 13 wonders and monuments with existing webp artwork', () => {
  assert.equal(Object.keys(WONDER_CATALOG).length, ALL_WONDERS.length)
  for (const name of ALL_WONDERS) {
    const entry = WONDER_CATALOG[name]
    assert.ok(entry, `missing catalog entry for ${name}`)
    assert.ok(entry.image.endsWith('.webp'), `expected webp image for ${name}`)
    const diskPath = path.join(root, entry.image.replace(/^\//, ''))
    assert.ok(fs.existsSync(diskPath), `missing artwork file ${diskPath}`)
    assert.ok(entry.lore.length > 20)
    assert.ok(entry.effectFallback.length > 5)
    assert.ok(wonderFallbackSvg(name).startsWith('data:image/svg+xml;utf8,'))
  }
})

test('detectNewlyBuiltWonders detects own and foreign completions without duplicates', () => {
  const prev = {'Große Pyramiden': {civ: 'A', city: '37', round: 12}}
  const next = {
    'Große Pyramiden': {civ: 'A', city: '37', round: 12},
    'Terrakotta-Armee': {civ: 'C', city: '173', round: 15},
    'Großer Leuchtturm': {civ: 'A', city: '25', round: 15},
  }
  const found = detectNewlyBuiltWonders(prev, next)
  assert.deepEqual(found.map(f => f.name), ['Großer Leuchtturm', 'Terrakotta-Armee'])
  assert.deepEqual(detectNewlyBuiltWonders(next, next), [])
})

test('getWonderShowcase formats own, foreign, and canceled rival metadata cleanly', () => {
  const own = getWonderShowcase('Große Pyramiden', {
    wonders: {'Große Pyramiden': [105, 10, 'Maurer']},
    wonderEffects: {'Große Pyramiden': '+2 Nahrung & +1 Arbeit in allen eigenen Städten'},
    info: {civ: 'A', city: '37', round: 14},
    civLabel: 'Echnaton · Ägypten',
    cityName: 'Memphis',
    isOwn: true,
  })
  assert.equal(own.headline, 'Weltwunder vollendet!')
  assert.match(own.locationText, /Echnaton · Ägypten · Memphis · Runde 14/)
  assert.ok(own.stats.includes('105 Arbeit'))
  assert.ok(own.stats.includes('Tech: Maurer'))
  assert.ok(own.stats.includes('0 Gold/R Unterhalt'))

  const foreign = getWonderShowcase('Tempel von Jerusalem', {
    wonders: {'Tempel von Jerusalem': [135, 0, 'Archiv']},
    info: {civ: 'D', city: '183', round: 28},
    civLabel: 'Salomon · Israel',
    cityName: 'Jerusalem',
    isOwn: false,
    canceledCityName: 'Memphis',
  })
  assert.equal(foreign.headline, 'Fremdes Kultur-Monument vollendet')
  assert.equal(foreign.canceledCityName, 'Memphis')
})
