import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_STACK_MOVE,
  buildStackFortifyActions,
  buildStackMoveAction,
  commonMoveTargets,
  pruneStack,
  tileOrders,
  toggleStackUnit,
} from '../ui/unit-stack.mjs'
import {estimateCombatPreview} from '../ui/combat-feedback.mjs'

test('site orders survive escort selection and prefer the focused worker', () => {
  const units = {guard:{p:8}, settler:{p:8}, one:{p:8}, two:{p:8}, away:{p:9}}
  const found = {type:'FOUND_CITY',unit:'settler'}
  const road = unit => ({type:'BUILD',unit,improvement:'ROAD'})
  const cut = {type:'BUILD',unit:'one',improvement:'CLEAR_FOREST'}
  const opts = [found,road('one'),road('two'),cut,road('away')]
  assert.deepEqual(tileOrders(opts, units, 8, 'guard'), [found,road('one'),cut])
  assert.deepEqual(tileOrders(opts, units, 8, 'two'), [found,road('two'),cut])
  assert.deepEqual(tileOrders(opts, units, 8, 'away'), [found,road('one'),cut])
  assert.deepEqual(tileOrders([], units, 8, 'two'), [])
})

test('stack selection allows up to 5 units and rejects a 6th', () => {
  let stack = []
  for (let i = 1; i <= 5; i++) {
    const res = toggleStackUnit(stack, 'A' + i)
    assert.equal(res.limited, false)
    stack = res.stack
  }
  assert.equal(stack.length, MAX_STACK_MOVE)
  const sixth = toggleStackUnit(stack, 'A6')
  assert.equal(sixth.limited, true)
  assert.equal(sixth.stack.length, 5)

  // Toggling an existing unit removes it cleanly
  const removed = toggleStackUnit(stack, 'A3')
  assert.equal(removed.stack.length, 4)
  assert.ok(!removed.stack.includes('A3'))
})

test('commonMoveTargets intersects legal MOVE cells and builds MOVE_STACK', () => {
  const opts = [
    {type: 'MOVE', unit: 'A1', to: 10},
    {type: 'MOVE', unit: 'A1', to: 11},
    {type: 'MOVE', unit: 'A2', to: 11},
    {type: 'MOVE', unit: 'A2', to: 12},
    {type: 'FORTIFY', unit: 'A1'},
    {type: 'FORTIFY', unit: 'A2'},
  ]
  assert.deepEqual(commonMoveTargets(['A1', 'A2'], opts), [11])
  assert.deepEqual(buildStackMoveAction(['A1'], 11), {type: 'MOVE', unit: 'A1', to: 11})
  assert.deepEqual(buildStackMoveAction(['A1', 'A2'], 11), {type: 'MOVE_STACK', units: ['A1', 'A2'], to: 11})
  assert.equal(buildStackMoveAction(['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], 11), null)
  assert.equal(buildStackFortifyActions(['A1', 'A2'], opts).length, 2)
})

test('pruneStack removes disbanded, moved, or used units and combat preview reflects field fortify', () => {
  const units = {
    A1: {c: 'A', p: 37, used: false},
    A2: {c: 'A', p: 38, used: false}, // moved away
    A3: {c: 'A', p: 37, used: true},  // used
    // A4 was disbanded (missing)
  }
  assert.deepEqual(pruneStack(['A1', 'A2', 'A3', 'A4'], units, 37, 'A'), ['A1'])

  const fieldFort = estimateCombatPreview({
    attacker: {k: 'Wache', c: 'B', p: 36},
    targetKind: 'units',
    target: {c: 'A', p: 37, hp: 8},
    baseDamage: 3,
    defenderFortified: 'field',
    isHex: true,
  })
  assert.equal(fieldFort.damage, 2)
  assert.match(fieldFort.modifiers, /Befestigt −1/)
})
