import assert from 'node:assert/strict'
import test from 'node:test'
import {adjacentCells, extendPath, findPath, hexStepByNumpad, numpadCommand, selectPathMove} from '../ui/unit-routes.mjs'

test('odd-r neighbors match the engine offsets and stay within map edges', () => {
  const grid = {width: 17, height: 13, layout: 'odd-r'}
  assert.deepEqual(adjacentCells(grid, 2 * 17 + 3), [19, 20, 36, 38, 53, 54])
  assert.deepEqual(adjacentCells(grid, 0), [1, 17])
})

test('pathfinding fills skipped hexes deterministically and goes around blocked cells', () => {
  const grid = {width: 5, height: 4, layout: 'odd-r'}
  const blocked = new Set([7])
  const path = findPath(grid, 5, 9, cell => !blocked.has(cell))
  assert.deepEqual(path, [5, 1, 2, 3, 4, 9])
  assert.deepEqual(extendPath(grid, [5, 1], 9, cell => !blocked.has(cell)), [5, 1, 2, 3, 4, 9])
  assert.equal(findPath(grid, 5, 9, () => false), null)
})

test('route move picks the furthest legal waypoint and routes around a blocked next step', () => {
  const path = [10, 11, 12, 13]
  const moves = [
    {type: 'MOVE', unit: 'A1', to: 11},
    {type: 'MOVE', unit: 'A1', to: 12},
    {type: 'MOVE', unit: 'B1', to: 13},
  ]
  assert.deepEqual(
    selectPathMove('A1', path, moves, () => null),
    {action: moves[1], path}
  )
  const blockedStep = {type: 'MOVE', unit: 'A1', to: 14}
  const detour = selectPathMove('A1', path, [blockedStep], cell =>
    cell === 14 ? [14, 12, 13] : null
  )
  assert.deepEqual(detour, {action: blockedStep, path: [10, 14, 12, 13], distance: 3})
})

test('numpad hex movement maps all 6 pointy-top odd-r neighbors accurately and ignores 8/2', () => {
  const grid = {width: 17, height: 13, layout: 'odd-r'}
  // Even row (row 2, col 3 = 37)
  const even = 2 * 17 + 3
  assert.equal(hexStepByNumpad(grid, even, 'Numpad7'), 19) // NW
  assert.equal(hexStepByNumpad(grid, even, 'Numpad9'), 20) // NE
  assert.equal(hexStepByNumpad(grid, even, 'Numpad4'), 36) // W
  assert.equal(hexStepByNumpad(grid, even, 'Numpad6'), 38) // E
  assert.equal(hexStepByNumpad(grid, even, 'Numpad1'), 53) // SW
  assert.equal(hexStepByNumpad(grid, even, 'Numpad3'), 54) // SE
  assert.equal(hexStepByNumpad(grid, even, 'Numpad8'), null)
  assert.equal(hexStepByNumpad(grid, even, 'Numpad2'), null)

  // Odd row (row 1, col 3 = 20)
  const odd = 1 * 17 + 3
  const oddResults = ['Numpad7', 'Numpad9', 'Numpad4', 'Numpad6', 'Numpad1', 'Numpad3']
    .map(code => hexStepByNumpad(grid, odd, code))
    .sort((a, b) => a - b)
  assert.deepEqual(oddResults, adjacentCells(grid, odd))
})

test('numpad handles NumLock on/off, key-only events and focused buttons/selects', () => {
  for (const digit of '7946135') {
    const code = 'Numpad' + digit
    for (const tag of ['button', 'select', 'canvas']) {
      const target = {closest: selector => selector.includes(tag)}
      assert.equal(numpadCommand({code, key: 'Home', target}), code)
      assert.equal(numpadCommand({key: digit, target}), code)
      assert.equal(numpadCommand({code: 'Unidentified', key: digit, location: 3, target}), code)
    }
    assert.equal(numpadCommand({code: 'Digit' + digit, key: digit}), null)
    for (const tag of ['input', 'textarea']) {
      assert.equal(numpadCommand({code, target: {closest: selector => selector.includes(tag)}}), null)
    }
  }
  assert.equal(numpadCommand({code: 'Numpad8', key: '8'}), null)
  assert.equal(numpadCommand({code: 'Numpad5', ctrlKey: true}), null)
})
