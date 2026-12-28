import test from 'node:test'
import assert from 'node:assert/strict'
import {completedCityProductions, enqueuePendingCityMenus} from '../ui/city-menus.mjs'

test('completed builds enter the FIFO queue once in deterministic city order', () => {
  const previous = {'10': 'Wache', '2': 'Bote', '3': null, '4': 'Siedler'}
  const current = {'10': null, '2': null, '3': 'Wache', '4': 'Siedler', '5': null}
  const completed = completedCityProductions(previous, current)
  assert.deepEqual(completed, ['2', '10'])

  const pending = enqueuePendingCityMenus(['8'], completed)
  assert.deepEqual(enqueuePendingCityMenus(pending, ['10', '7']), ['8', '2', '10', '7'])
})
