import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {terrain} from '../ui/world-terrain.js'
import {terrainColors, terrainLabel, terrainLegend, terrainNotes} from '../ui/terrain-info.mjs'

test('Legende trennt Relief, Mündung und Wassertiefe und lässt Fundstellen aus', () => {
  const keys = terrainLegend({Hügel: [], Ruinen: [], Glas: [], Gebirge: [], Meer: [], Fluss: []})
  assert.deepEqual(keys, ['Hügel', 'Gebirge', 'Küste', 'Hochsee', 'Fluss', 'Flussdelta'])
  assert.equal(new Set(keys.map(k => terrainColors[k])).size, keys.length)
  for (const key of keys) assert.ok(terrainNotes[key])
})

test('Feldnamen respektieren erkundete Varianten und alte Spielstände', () => {
  const v = {delta: [1], coast: [2], ruins: [3]}
  assert.equal(terrainLabel(v, 1, 'Fluss'), 'Flussdelta')
  assert.equal(terrainLabel(v, 2, 'Meer'), 'Küste')
  assert.equal(terrainLabel(v, 4, 'Meer'), 'Hochsee')
  assert.equal(terrainLabel(v, 3, 'Aue'), 'Aue · Fundstelle')
  assert.equal(terrainLabel(v, 3, undefined), 'Unbekannt')
  assert.equal(terrainLabel({}, 2, 'Meer'), 'Meer')
  assert.equal(terrainLabel({}, 3, 'Ruinen'), 'Aue · Fundstelle')
})

for (const resolution of [4, 10]) {
  test(`Beide Deltaarme erreichen das Meer im Höhenmodell (Auflösung ${resolution})`, () => {
    const half = Math.sqrt(3) / 2
    const cells = [
      {x: 0, z: 0, kind: 'Fluss', delta: true},
      {x: half, z: 1.5, kind: 'Fluss'},
      ...[-half, half].map(x => ({x, z: -1.5, kind: 'Meer', coast: true})),
      ...[-2 * half, 2 * half].map(x => ({x, z: 0, kind: 'Hügel'})),
    ]
    const {height} = terrain(T, new T.Group(), cells, resolution)
    for (const x of [-half, half]) {
      for (let i = 0; i <= 100; i++) {
        const t = i / 100
        assert.equal(height(x * t, -1.5 * t), 0)
      }
    }
    const relief = ['Aue', 'Hügel', 'Gebirge'].map(kind =>
      terrain(T, new T.Group(), [{x: 0, z: 0, kind}], resolution).height(0, 0))
    assert.ok(relief[0] < relief[1] && relief[1] < relief[2])
  })
}
