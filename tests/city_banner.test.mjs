import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {drawCityBanner, formatCityBanner, visibleCityFields} from '../ui/city-banner.mjs'

function mockCtx() {
  const texts = []
  return {
    texts,
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    measureText(s) { return {width: String(s).length * 6.5} },
    fillText(s, x, y) { texts.push({text: String(s), x, y}) },
  }
}

test('formatCityBanner covers capital star, growth turns, active build, idle and foreign cities', () => {
  const active = formatCityBanner({
    name: 'Memphis', pop: 3, capital: true, isOwn: true,
    build: 'Siedler', buildTurns: 2, growthTurns: 4,
  })
  assert.equal(active.popText, '3')
  assert.equal(active.isCapital, true)
  assert.equal(active.nameText, 'Memphis')
  assert.equal(active.rightTop, '4R')
  assert.equal(active.prodText, 'Siedler · 2')
  assert.equal(active.prodIdle, false)

  const idle = formatCityBanner({name: 'Theben', pop: 1, isOwn: true, build: null})
  assert.equal(idle.prodText, 'Produktion offen')
  assert.equal(idle.prodIdle, true)

  const foreign = formatCityBanner({name: 'Susa', pop: 2, isOwn: false})
  assert.equal(foreign.prodText, '–')
  assert.equal(foreign.rightTop, '')

  const culture = formatCityBanner(
    {name: 'Memphis', pop: 3, isOwn: true, build: 'Kornspeicher', buildTurns: 4},
    {showCulture: true, town: {culture: 18, rate: 3}}
  )
  assert.equal(culture.rightTop, '♜ 18 (+3)')
  assert.equal(culture.prodText, 'Kornspeicher · 4')
})

test('visible foreign population reaches the painted badge and old frames stay unknown', () => {
  const ref = 'cities:54'
  const view = {visibleCityStats: {[ref]: {pop: 6, stage: 'Stadt', build: 'Wache'}}}
  const piece = {isOwn: false, name: 'Susa', ...visibleCityFields(view, ref)}
  assert.equal(piece.stage, 'Stadt')
  assert.equal(formatCityBanner(piece).prodText, '–')
  const ctx = mockCtx()
  drawCityBanner(ctx, {piece, x: 200, y: 120, scale: 48, color: '#154ec0', canvasWidth: 400, canvasHeight: 240})
  assert.ok(ctx.texts.some(t => t.text === '6'))
  assert.equal(formatCityBanner(visibleCityFields({}, ref)).popText, '?')
  assert.equal(formatCityBanner(visibleCityFields(view, 'cities:30')).popText, '?')
  assert.equal(formatCityBanner({pop: 1}).popText, '1')
})

test('drawCityBanner renders badge, star, 2-line plate, and clamps inside canvas bounds', () => {
  const ctx = mockCtx()
  const box = drawCityBanner(ctx, {
    x: 4, y: 120, scale: 48, color: '#154ec0',
    piece: {
      name: 'Memphis', pop: 2, capital: true, isOwn: true,
      build: 'Kornspeicher', buildTurns: 4, growthTurns: 3, hp: 12, maxHp: 14,
    },
    canvasWidth: 640, canvasHeight: 400,
  })
  assert.ok(box.left >= 6)
  assert.ok(box.left + box.width <= 634)
  const labels = ctx.texts.map(t => t.text)
  assert.ok(labels.includes('2'))
  assert.ok(labels.includes('★'))
  assert.ok(labels.includes('Memphis'))
  assert.ok(labels.includes('3R'))
  assert.ok(labels.includes('Kornspeicher · 4'))
})

test('3D city cluster grows from stage 1 to 3+ and displays modular Civ-3 buildings & coastal harbor', () => {
  function countParts(piece, cells = [{x: 0, z: 0, kind: 'Aue'}]) {
    const g = new T.Group()
    models(T, g, {pieces: [{k: 'Stadt', p: 0, c: 'A', ...piece}]}, cells, () => 0)
    assert.ok(g.children.every(m => m.instanceMatrix.array.every(Number.isFinite)))
    return g.children.reduce((s, m) => s + m.count, 0)
  }
  const p1 = countParts({pop: 1})
  const p2 = countParts({pop: 2})
  const p3 = countParts({pop: 3})
  assert.ok(p2 > p1 && p3 > p2, `expected monotonic cluster growth: ${p1}, ${p2}, ${p3}`)

  // Immediate Stadtmauer walls at pop=1
  assert.ok(countParts({pop: 1, buildings: ['Stadtmauer']}) > p1)
  // Modular buildings add distinct structures
  assert.ok(countParts({pop: 1, buildings: ['Kornspeicher']}) > p1)
  assert.ok(countParts({pop: 1, buildings: ['Kaserne']}) > p1)
  assert.ok(countParts({pop: 1, buildings: ['Tempel']}) > p1)

  // Coastal harbor pier appears toward an adjacent Meer tile
  const inland = countParts({pop: 1, buildings: ['Hafenlager']}, [{x: 0, z: 0, kind: 'Aue'}])
  const coastal = countParts(
    {pop: 1, buildings: ['Hafenlager']},
    [{x: 0, z: 0, kind: 'Aue'}, {x: 1.73, z: 0, kind: 'Meer'}]
  )
  assert.ok(coastal > inland)
})
