import test from 'node:test'
import assert from 'node:assert/strict'
import {appendRelations, relationParts} from '../ui/relation-panel.mjs'
import {advisorReport} from '../ui/advisor-council.mjs'

const relation = {
  score: -5, factors: {border: -6, troops: -4, trade: 3, commonEnemies: 2, breaches: -1, warFatigue: 0, history: 1},
  pactUntil: 23, reason: 'Truppen nahe der Grenze',
  links: [{kind: 'road', from: '37', to: '29'}, {kind: 'harbor', from: '37', to: null}],
}

test('relation labels use signed active factors and keep pacts through the reported turn', () => {
  const view = relationParts(relation, 18)
  assert.equal(view.pact, 'Nichtangriff bis Runde 23')
  assert.equal(view.routes, '1 Straße · 1 Hafenroute')
  assert.deepEqual(view.effects.map(e => e.text), [
    'Grenzdruck −6', 'Truppenaufmarsch −4', 'Handel +3', 'Gemeinsame Feinde +2',
    'Vertragsbrüche −1', 'Vorgeschichte +1',
  ])
  assert.equal(relationParts(relation, 23).pact, view.pact)
  assert.equal(relationParts(relation, 24).pact, '')
  assert.equal(relationParts({pactUntil: 0}).pact, '')
  assert.equal(relationParts({links: []}).routes, 'Keine Handelsroute')
})

test('F2 and F4 show the same known contacts, routes, pact, score and border pressure', () => {
  const state = {player: 'A', round: 18, profiles: {A: {}, B: {}, C: {}},
    v: {relations: {B: relation}, economySummary: {road_routes: [{kind:'harbor',from:'37',to:'29',gold:4,length:5}]}}}
  const before = structuredClone(state)
  const trade = advisorReport(1, state)
  assert.equal(trade.sections[1].rows[0].at(-1), '1 Straße · 1 Hafenroute')
  assert.equal(trade.sections[2].rows[0].at(-1), 'Hafenroute')
  const [known, unseen, matrix] = advisorReport(3, state).sections
  assert.equal(known.rows[0][2], -5)
  assert.match(known.rows[0][4], /Nichtangriff bis Runde 23/)
  assert.equal(unseen.rows[0][0].id, 'C')
  assert.equal(matrix.rows[0][4], -6)
  assert.deepEqual(matrix.rows[0][5].relation, relation)
  assert.deepEqual(state, before)
})

function node(tag) {
  return {
    tag, children: [], ownerDocument: {createElement: node},
    append(child) { this.children.push(child); child.remove = () => this.children.splice(this.children.indexOf(child), 1) },
    querySelector(selector) {
      return this.children.find(c => selector === c.tag || selector === ':scope > .' + c.className)
    },
    labels() { return [this.textContent, ...this.children.flatMap(c => c.labels())].filter(Boolean) },
  }
}

test('diplomacy redraw replaces old details, respects redaction and clears unknown partners', () => {
  const host = node('header')
  const panel = appendRelations(host, relation, 18)
  assert.ok(panel.labels().includes('Hafenroute · Feld 37 ↔ Unbekannt'))
  assert.ok(panel.labels().includes('Truppen nahe der Grenze'))
  assert.ok(panel.labels().includes('Beziehung −5'))
  panel.querySelector('details').open = true
  const next = appendRelations(host, relation, 19)
  assert.ok(next.querySelector('details').open)
  assert.equal(host.children.length, 1)
  appendRelations(host, undefined)
  assert.equal(host.children.length, 0)
})
