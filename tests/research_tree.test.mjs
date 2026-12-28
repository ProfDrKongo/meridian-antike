import test from 'node:test'
import assert from 'node:assert/strict'
import {requiresFirstResearch, researchLayout} from '../ui/research-tree.mjs'

test('Nur eine aktive erste Forschungswahl sperrt den menschlichen Live-Zug', () => {
  const options = [{type: 'RESEARCH', tech: 'Bogen'}]
  const start = {tech: [], goal: null}
  assert.equal(requiresFirstResearch(1, true, start, options), true)
  assert.equal(requiresFirstResearch(1, true, {...start, goal: 'Bogen'}, options), false)
  assert.equal(requiresFirstResearch(1, true, {...start, tech: ['Archiv']}, options), false)
  assert.equal(requiresFirstResearch(1, false, start, options), false)
  assert.equal(requiresFirstResearch(2, true, start, options), false)
  assert.equal(requiresFirstResearch(1, true, start, []), false)
})

test('Alle vier Reiche haben einen eigenen Zweig und vollständige Pfeile', () => {
  for (const unique of ['Wagenbau', 'Reichsstraße', 'Mechanik', 'Schriftrollen']) {
    const catalog = {
      Bogen: [12, []], Archiv: [16, []], Maurer: [30, []], Gilde: [18, []],
      [unique]: [12, ['Bogen']], Reiterei: [18, ['Bogen']], Belagerung: [34, ['Maurer']],
      Optik: [26, ['Archiv', 'Bogen']], Signal: [85, ['Optik', 'Gilde']],
    }
    const {nodes, edges} = researchLayout(catalog)
    assert.equal(new Set(nodes.map(n => [n.col,n.row].join())).size, 9)
    for (const node of nodes) {
      const incoming = edges.filter(e => e.to === node.name)
      assert.deepEqual(incoming.map(e => e.from), catalog[node.name][1])
      assert.ok(incoming.every(e => nodes.find(n => n.name === e.from).col < node.col))
    }
  }
})
