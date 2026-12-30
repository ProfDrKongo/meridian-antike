import test from 'node:test'
import assert from 'node:assert/strict'
import {drawCityBanner, formatCityBanner} from '../ui/city-banner.mjs'
import {healthAdvice} from '../ui/seuchen.mjs'

function city(focus, risk, phase = 'warning') {
  return {isOwn: true, name: 'Susa', build: null, disease: {focus, risk: {[focus]: risk}, phase}}
}

test('map warning is private and disappears during recovery', () => {
  for (const phase of ['calm', 'signs', 'recovery']) {
    assert.equal(formatCityBanner(city('pest', 59, phase)).alert, null)
  }
  const town = city('cholera', 80)
  assert.equal(formatCityBanner(town).alert.label, '⚠ Cholera 80/100')
  assert.equal(formatCityBanner({...town, isOwn: false}).alert, null)
  assert.equal(formatCityBanner(city('pest', 100, 'crisis')).alert.label, '⚠ Pest · Ausbruch')
})

test('warning badge stays attached to banner at both canvas edges', () => {
  const rendered = []
  const ctx = {
    beginPath() {}, roundRect() {}, moveTo() {}, lineTo() {}, arcTo() {}, closePath() {},
    save() {}, restore() {}, fillRect() {}, stroke() {}, fill() {},
    measureText(text) { return {width: text.length * 6} },
    fillText(label, x, y) { if (label.startsWith('⚠')) rendered.push({label, x, y}) },
  }
  for (const y of [0, 320]) {
    const box = drawCityBanner(ctx, {x: 400, y, canvasWidth: 400, canvasHeight: 320,
      piece: city('malaria', 60)})
    const tab = rendered.pop()
    assert.equal(tab.label, '⚠ Malaria 60/100')
    assert.ok(tab.x < 400 && tab.y > 0 && tab.y < 320)
    assert.ok(tab.y < box.top || tab.y > box.top + box.height)
  }
})

test('health advice reflects existing, queued or active prevention', () => {
  const t = city('cholera', 80)
  assert.match(healthAdvice(t), /Brunnen bauen/)
  t.buildings = ['Brunnen']
  assert.match(healthAdvice(t), /Abwasserkanal bauen/)
  t.queue = ['Abwasserkanal']
  assert.match(healthAdvice(t), /Abwasserkanal geplant/)
  t.build = t.queue.pop()
  assert.match(healthAdvice(t), /Abwasserkanal im Bau/)
  t.buildings.push(t.build)
  assert.match(healthAdvice(t), /vorhanden/)
  assert.match(healthAdvice(city('pest', 50, 'signs')), /Speicherhof bauen/)
  assert.match(healthAdvice(city('malaria', 100, 'crisis')), /Entwässerung bauen/)
  assert.equal(healthAdvice({}), '')
  assert.equal(healthAdvice(city('malaria', 0, 'calm')), '')
})
