import test from 'node:test'
import assert from 'node:assert/strict'
import {productionQueue} from '../ui/city-menus.mjs'

test('empty own queues force a picker after completion, including skipped polls and same-turn changes', () => {
  const cities = {
    10: {c: 'A', build: 'Bote'}, 2: {c: 'A', build: 'Wache'},
    3: {c: 'A', queue: ['Bote']}, 4: {c: 'B', build: null},
    5: {c: 'A', autoProduction: true}, 6: {c: 'A', production: 'Hof'},
  }
  assert.deepEqual(productionQueue(cities, 'A').open, [])
  cities[10].build = cities[2].build = null
  const {open, waiting} = productionQueue(cities, 'A')
  assert.deepEqual(waiting, ['2', '10'])
  // A modal blocks display across a poll. Closing the first picker only defers it.
  assert.deepEqual(productionQueue(cities, 'A', open, waiting), {open, waiting})
  const deferred = productionQueue(cities, 'A', open, waiting.slice(1))
  assert.deepEqual(deferred, {open: ['2', '10'], waiting: ['10']})
  cities[10].build = 'Hof'
  assert.deepEqual(productionQueue(cities, 'A', open, deferred.waiting), {open: ['2'], waiting: []})
  cities[2].c = 'B'
  assert.deepEqual(productionQueue(cities, 'A', open, waiting), {open: [], waiting: []})
})
