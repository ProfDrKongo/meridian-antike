import assert from 'node:assert/strict'
import test from 'node:test'

import {
  advanceTurnUnitCycle,
  createUnitCycleState,
  describeUnitVisualState,
  endTurnButtonState,
  isUnitOpenForManualControl,
  openManualUnits,
  nextOpenUnit,
  unitTabDirection,
  primaryTurnButtonState,
  skipSelectedUnit,
} from '../ui/unit-cycle.mjs'

function makeUnits() {
  return {
    A1: {c: 'A', p: 37, k: 'Wache', used: false, fortified: false},
    A2: {c: 'A', p: 38, k: 'Bote', used: false, fortified: false},
    A3: {c: 'A', p: 39, k: 'Siedler', used: false, fortified: false},
    A4: {c: 'A', p: 40, k: 'Wache', used: false, fortified: true},
    A5: {c: 'A', p: 41, k: 'Bote', used: false, fortified: false},
    B1: {c: 'B', p: 47, k: 'Wache', used: false, fortified: false},
  }
}

function makeOptions(units) {
  const opts = []
  for (const [id, u] of Object.entries(units)) {
    if (u.c !== 'A') continue
    if (u.fortified) opts.push({type: 'UNFORTIFY', unit: id})
    else if (!u.used) opts.push({type: 'MOVE', unit: id, to: u.p + 1})
  }
  return opts
}

test('sequential activation cycles 1 -> 2 -> last unit and only enables turn-end afterwards', () => {
  const cycle = createUnitCycleState()
  const units = makeUnits()
  const unitRoutes = {A5: {path: [41, 42, 43], target: 43, paused: false}}

  // Turn start: A4 (fortified) and A5 (active multi-turn route) are excluded; A1 is selected first.
  let out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options: makeOptions(units), unitRoutes, selected: null,
  })
  assert.equal(cycle.selectedUnitId, 'A1')
  assert.equal(out.selected, 37)
  assert.equal(out.focus, 'soft')

  // Primary button must NOT allow premature END_TURN while 3 units are open.
  let btn = primaryTurnButtonState({
    human: true, atLiveTurn: true, busy: false, auto: false,
    openCount: openManualUnits({units, player: 'A', options: makeOptions(units), skippedUnits: cycle.skippedUnits, actedUnits: cycle.actedUnits, unitRoutes}).length,
  })
  assert.equal(btn.mode, 'next_unit')
  assert.equal(btn.label, 'Nächste Einheit (3 offen)')
  assert.equal(btn.isTurnReady, false)

  // Subsequent re-render does NOT overwrite selection or trigger focus loop.
  out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options: makeOptions(units), unitRoutes, selected: 37,
  })
  assert.equal(out.selected, 37)
  assert.equal(out.focus, false)
  assert.equal(out.changed, false)

  // A1 finishes move -> auto-advances to A2.
  units.A1.used = true
  cycle.pendingAutoAdvanceFrom = 'A1'
  out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options: makeOptions(units), unitRoutes, selected: 37,
  })
  assert.equal(cycle.selectedUnitId, 'A2')
  assert.equal(out.selected, 38)
  assert.equal(out.focus, 'soft')

  // A2 is skipped -> auto-advances to A3 (last open unit).
  cycle.skippedUnits.add('A2')
  cycle.pendingAutoAdvanceFrom = 'A2'
  out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options: makeOptions(units), unitRoutes, selected: 38,
  })
  assert.equal(cycle.selectedUnitId, 'A3')
  assert.equal(out.selected, 39)

  // Still 1 unit open -> button still cycles, does NOT end turn.
  btn = primaryTurnButtonState({
    human: true, atLiveTurn: true, busy: false, auto: false,
    openCount: openManualUnits({units, player: 'A', options: makeOptions(units), skippedUnits: cycle.skippedUnits, actedUnits: cycle.actedUnits, unitRoutes}).length,
  })
  assert.equal(btn.mode, 'next_unit')
  assert.equal(btn.label, 'Nächste Einheit (1 offen)')

  // A3 finishes (e.g. FOUND_CITY / MOVE) -> 0 open units -> clears selection & enables Zug beenden!
  units.A3.used = true
  cycle.pendingAutoAdvanceFrom = 'A3'
  out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options: makeOptions(units), unitRoutes, selected: 39,
  })
  assert.equal(cycle.selectedUnitId, null)
  assert.equal(out.selected, null)

  btn = primaryTurnButtonState({
    human: true, atLiveTurn: true, busy: false, auto: false,
    openCount: openManualUnits({units, player: 'A', options: makeOptions(units), skippedUnits: cycle.skippedUnits, actedUnits: cycle.actedUnits, unitRoutes}).length,
  })
  assert.equal(btn.mode, 'end_turn')
  assert.equal(btn.label, 'Zug beenden')
  assert.equal(btn.isTurnReady, true)
})

test('open modal buffers activation and flushes immediately after closing', () => {
  const cycle = createUnitCycleState()
  const units = makeUnits()
  const opts = makeOptions(units)

  let out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 2, active: 'A', player: 'A', atLiveTurn: true,
    modalOpen: true, units, options: opts, unitRoutes: {}, selected: null,
  })
  assert.equal(out.selected, null)
  assert.equal(cycle.pendingAutoSelect, true)

  // Modal closes -> immediately activates A1.
  out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 2, active: 'A', player: 'A', atLiveTurn: true,
    modalOpen: false, units, options: opts, unitRoutes: {}, selected: null,
  })
  assert.equal(cycle.selectedUnitId, 'A1')
  assert.equal(out.selected, 37)
  assert.equal(out.focus, 'soft')
})

test('space skips the selected unit, advances to the next open unit and ends the turn when none is left', () => {
  const cycle = createUnitCycleState()
  const units = makeUnits()
  const unitRoutes = {A5: {path: [41, 42, 43], target: 43, paused: false}}
  const turn = () => ({
    game: 'g1', round: 4, active: 'A', player: 'A', atLiveTurn: true,
    units, options: makeOptions(units), unitRoutes,
  })
  const openCount = () => openManualUnits({
    units, player: 'A', options: makeOptions(units),
    skippedUnits: cycle.skippedUnits, actedUnits: cycle.actedUnits, unitRoutes,
  }).length
  // Mirrors game.js skipUnit(): the decision is applied to the regular skip path.
  const pressSpace = selected => {
    const outcome = skipSelectedUnit(cycle, {
      units, player: 'A', options: makeOptions(units), unitRoutes, selected,
    })
    assert.ok(outcome, 'space must resolve an open unit')
    cycle.skippedUnits.add(outcome.skipped)
    cycle.pendingAutoAdvanceFrom = outcome.skipped
    return outcome
  }

  // Turn start selects A1 (A4 fortified, A5 on an active route).
  let out = advanceTurnUnitCycle(cycle, {...turn(), selected: null})
  assert.equal(cycle.selectedUnitId, 'A1')
  assert.equal(out.selected, 37)
  assert.equal(openCount(), 3)

  // Space on A1 skips it and jumps straight to A2 — even though the workshop
  // anti-loop rule would otherwise keep a Bauarbeiter with a BUILD option active.
  units.A1.workshop = 'BUILD'
  let outcome = pressSpace(units.A1.p)
  assert.deepEqual(outcome, {skipped: 'A1', next: 'A2', remaining: 2, endTurn: false})
  out = advanceTurnUnitCycle(cycle, {...turn(), selected: units.A1.p})
  assert.equal(cycle.selectedUnitId, 'A2')
  assert.equal(out.selected, 38)
  assert.equal(out.focus, 'soft')
  delete units.A1.workshop
  assert.equal(primaryTurnButtonState({
    human: true, atLiveTurn: true, busy: false, auto: false, openCount: openCount(),
  }).mode, 'next_unit')

  // Space on A2 skips it and jumps to A3 (last open unit).
  outcome = pressSpace(units.A2.p)
  assert.deepEqual(outcome, {skipped: 'A2', next: 'A3', remaining: 1, endTurn: false})
  out = advanceTurnUnitCycle(cycle, {...turn(), selected: units.A2.p})
  assert.equal(cycle.selectedUnitId, 'A3')
  assert.equal(out.selected, 39)
  assert.equal(primaryTurnButtonState({
    human: true, atLiveTurn: true, busy: false, auto: false, openCount: openCount(),
  }).label, 'Nächste Einheit (1 offen)')

  // Space on the last open unit leaves nothing open -> primärer Button wird "Zug beenden".
  outcome = pressSpace(units.A3.p)
  assert.deepEqual(outcome, {skipped: 'A3', next: null, remaining: 0, endTurn: true})
  out = advanceTurnUnitCycle(cycle, {...turn(), selected: units.A3.p})
  assert.equal(cycle.selectedUnitId, null)
  assert.equal(out.selected, null)
  const button = primaryTurnButtonState({
    human: true, atLiveTurn: true, busy: false, auto: false, openCount: openCount(),
  })
  assert.equal(button.mode, 'end_turn')
  assert.equal(button.label, 'Zug beenden')
  assert.equal(button.isTurnReady, true)
})

test('space skip ignores selections that are not open units', () => {
  const cycle = createUnitCycleState()
  const units = makeUnits()
  const ctx = {
    units, player: 'A', options: makeOptions(units),
    unitRoutes: {A5: {path: [41, 42], target: 42, paused: false}},
  }
  assert.equal(skipSelectedUnit(cycle, {...ctx, selected: null}), null)
  assert.equal(skipSelectedUnit(cycle, {...ctx, selected: units.A4.p}), null) // verschanzt
  assert.equal(skipSelectedUnit(cycle, {...ctx, selected: units.B1.p}), null) // fremde Einheit
  assert.equal(skipSelectedUnit(cycle, {...ctx, selected: 999}), null) // leeres Feld
  assert.equal(cycle.skippedUnits.size, 0)
  assert.equal(cycle.pendingAutoAdvanceFrom, null)
})

test('anti-loop guard prevents repeating an acted unit unless workshop action remains', () => {
  const cycle = createUnitCycleState()
  const units = {
    A1: {c: 'A', p: 37, k: 'Bauarbeiter', used: false, fortified: false, workshop: 'BUILD'},
    A2: {c: 'A', p: 38, k: 'Wache', used: false, fortified: false},
  }
  const opts = [
    {type: 'BUILD', unit: 'A1', improvement: 'FARM'},
    {type: 'MOVE', unit: 'A2', to: 39},
  ]

  advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 3, active: 'A', player: 'A', atLiveTurn: true,
    units, options: opts, unitRoutes: {}, selected: null,
  })
  // Bauarbeiter moved near own city and still has complementary BUILD action -> stays active!
  cycle.pendingAutoAdvanceFrom = 'A1'
  let out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 3, active: 'A', player: 'A', atLiveTurn: true,
    units, options: opts, unitRoutes: {}, selected: 37,
  })
  assert.equal(cycle.selectedUnitId, 'A1')

  // Once workshop is gone, advancing marks A1 acted and moves strictly to A2 (even if backend lag left used=false).
  delete units.A1.workshop
  cycle.pendingAutoAdvanceFrom = 'A1'
  out = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 3, active: 'A', player: 'A', atLiveTurn: true,
    units, options: opts, unitRoutes: {}, selected: 37,
  })
  assert.equal(cycle.selectedUnitId, 'A2')
  assert.equal(out.selected, 38)
  assert.equal(cycle.actedUnits.has('A1'), true)
})

test('describeUnitVisualState and shared-tile cycling distinguish active, stacked, fortified, and skipped units', () => {
  const cycle = createUnitCycleState()
  const units = {
    A1: {c: 'A', p: 37, k: 'Wache', used: true, fortified: false},
    A2: {c: 'A', p: 37, k: 'Schütze', used: false, fortified: false},
    A3: {c: 'A', p: 37, k: 'Wache', used: false, fortified: true},
    A4: {c: 'A', p: 37, k: 'Bote', used: false, fortified: false},
  }
  const opts = [
    {type: 'MOVE', unit: 'A2', to: 38},
    {type: 'UNFORTIFY', unit: 'A3'},
    {type: 'MOVE', unit: 'A4', to: 38},
  ]

  // Turn start skips used A1 and fortified A3, activating A2 on shared tile 37
  advanceTurnUnitCycle(cycle, {
    game: 'g2', round: 2, active: 'A', player: 'A', atLiveTurn: true,
    units, options: opts, unitRoutes: {}, selected: null,
  })
  assert.equal(cycle.selectedUnitId, 'A2')

  // Subsequent re-render on shared tile 37 preserves A2 instead of snapping back to A1
  advanceTurnUnitCycle(cycle, {
    game: 'g2', round: 2, active: 'A', player: 'A', atLiveTurn: true,
    units, options: opts, unitRoutes: {}, selected: 37,
  })
  assert.equal(cycle.selectedUnitId, 'A2')

  cycle.skippedUnits.add('A4')
  const stackIds = ['A2', 'A4']

  const activeVis = describeUnitVisualState({
    unitId: 'A2', piece: units.A2, viewer: 'A', activeUnitId: 'A2',
    isOpenManual: true, skippedUnits: cycle.skippedUnits, stackIds, maxStack: 5,
  })
  assert.equal(activeVis.isActivePulse, true)
  assert.equal(activeVis.inStack, true)
  assert.ok(activeVis.badges.some(b => b.kind === 'active'))
  assert.ok(activeVis.badges.some(b => b.kind === 'stack' && b.text.includes('2/5')))

  const fortVis = describeUnitVisualState({
    unitId: 'A3', piece: units.A3, viewer: 'A', activeUnitId: 'A2',
    isOpenManual: false, skippedUnits: cycle.skippedUnits, stackIds, maxStack: 5,
  })
  assert.equal(fortVis.isFortified, true)
  assert.equal(fortVis.isActivePulse, false)
  assert.ok(fortVis.badges.some(b => b.kind === 'fortified'))

  const skipVis = describeUnitVisualState({
    unitId: 'A4', piece: units.A4, viewer: 'A', activeUnitId: 'A2',
    isOpenManual: false, skippedUnits: cycle.skippedUnits, stackIds, maxStack: 5,
  })
  assert.equal(skipVis.isSkipped, true)
  assert.equal(skipVis.isDoneForTurn, true)
  assert.ok(skipVis.badges.some(b => b.kind === 'skipped'))

  const doneVis = describeUnitVisualState({
    unitId: 'A1', piece: units.A1, viewer: 'A', activeUnitId: 'A2',
    isOpenManual: false, skippedUnits: cycle.skippedUnits, stackIds: [], maxStack: 5,
  })
  assert.equal(doneVis.isExhausted, true)
  assert.ok(doneVis.badges.some(b => b.kind === 'done'))
})

test('Tab and Shift+Tab wrap in numeric order and handle a closed or absent selection', () => {
  const open = [['A2', {}], ['A10', {}], ['A11', {}]]
  assert.equal(nextOpenUnit(open, 'A2')[0], 'A10')
  assert.equal(nextOpenUnit(open, 'A11')[0], 'A2')
  assert.equal(nextOpenUnit(open, 'A2', -1)[0], 'A11')
  assert.equal(nextOpenUnit(open, 'A11', -1)[0], 'A10')
  assert.equal(nextOpenUnit(open, 'A7', -1)[0], 'A2')
  assert.equal(nextOpenUnit(open, null, -1)[0], 'A11')
  assert.equal(nextOpenUnit([], null, -1), null)
})

test('Tab only cycles available own units and Space respects the chosen stack member', () => {
  const units = makeUnits()
  units.A2.p = units.A1.p
  const options = [...makeOptions(units), {type: 'MOVE', unit: 'B1'}]
  units.A3.used = true
  const ctx = {units, options, player: 'A', unitRoutes: {A5: {paused: false}}}
  const cycle = createUnitCycleState()
  const open = openManualUnits(ctx)
  assert.deepEqual(open.map(([id]) => id), ['A1', 'A2'])
  cycle.selectedUnitId = nextOpenUnit(open, 'A1')[0]
  assert.equal(skipSelectedUnit(cycle, {...ctx, selected: units.A1.p}).skipped, 'A2')
  cycle.skippedUnits.add('A1')
  cycle.actedUnits.add('A2')
  assert.deepEqual(openManualUnits({...ctx, ...cycle}), [])
})

test('modal dialogs keep native Tab navigation in both directions', () => {
  for (const shiftKey of [false, true]) {
    const event = {key: 'Tab', shiftKey}
    assert.equal(unitTabDirection(event, false), shiftKey ? -1 : 1)
    assert.equal(unitTabDirection(event, true), 0)
    assert.equal(unitTabDirection({...event, ctrlKey: true}, false), 0)
  }
})

test('stuck worker without actionable orders never shows Am Zug and auto-advances past it', () => {
  const cycle = createUnitCycleState()
  const units = {
    A1: {c: 'A', p: 36, k: 'Bauarbeiter', hp: 6, maxHp: 6, used: false, fortified: false, workshop: 'BUILD'},
    A2: {c: 'A', p: 42, k: 'Wache', hp: 8, maxHp: 8, used: false, fortified: false},
    A3: {c: 'A', p: 45, k: 'Bauarbeiter', hp: 6, maxHp: 6, used: false, fortified: false, work_turns: 2},
  }
  // A1 only has passive FORTIFY/DISBAND orders (no MOVE/BUILD/ATTACK/FOUND_CITY).
  const options = [
    {type: 'FORTIFY', unit: 'A1'},
    {type: 'DISBAND', unit: 'A1'},
    {type: 'MOVE', unit: 'A2', to: 43},
    {type: 'MOVE', unit: 'A3', to: 46},
  ]

  assert.equal(isUnitOpenForManualControl({unitId: 'A1', unit: units.A1, player: 'A', options}), false)
  assert.equal(isUnitOpenForManualControl({unitId: 'A3', unit: units.A3, player: 'A', options}), false)
  assert.equal(isUnitOpenForManualControl({unitId: 'A2', unit: units.A2, player: 'A', options, planFull: true}), false)

  // Turn start skips A1 and A3 and activates A2 directly.
  const start = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options, unitRoutes: {}, selected: null,
  })
  assert.equal(cycle.selectedUnitId, 'A2')
  assert.equal(start.selected, 42)

  // Even when manually selected, A1 shows Wartet (never Am Zug), and A3 shows In Arbeit.
  const workerVis = describeUnitVisualState({
    unitId: 'A1', piece: units.A1, viewer: 'A', activeUnitId: 'A1',
    isOpenManual: false, options,
  })
  assert.equal(workerVis.isActivePulse, false)
  assert.equal(workerVis.isWaiting, true)
  assert.ok(workerVis.badges.some(b => b.kind === 'waiting' && b.text.includes('Wartet')))
  assert.ok(!workerVis.badges.some(b => b.kind === 'active'))

  const workingVis = describeUnitVisualState({
    unitId: 'A3', piece: units.A3, viewer: 'A', activeUnitId: 'A3',
    isOpenManual: false, options,
  })
  assert.equal(workingVis.isActivePulse, false)
  assert.equal(workingVis.isWorking, true)
  assert.ok(workingVis.badges.some(b => b.kind === 'working' && b.text.includes('In Arbeit')))

  // Workshop retention must NOT lock onto A1 when it lacks actionable orders.
  cycle.pendingAutoAdvanceFrom = 'A1'
  const adv = advanceTurnUnitCycle(cycle, {
    game: 'g1', round: 1, active: 'A', player: 'A', atLiveTurn: true,
    units, options, unitRoutes: {}, selected: 36,
  })
  assert.equal(cycle.selectedUnitId, 'A2')
  assert.equal(adv.selected, 42)
})

test('endTurnButtonState stays clickable despite open units during live human turn', () => {
  const open = endTurnButtonState({mode: 'human', atLiveTurn: true, busy: false, auto: false, winner: null, openCount: 3})
  assert.equal(open.hidden, false)
  assert.equal(open.disabled, false)
  assert.equal(open.label, 'Runde beenden')
  assert.equal(open.hasOpenUnits, true)
  assert.match(open.title, /3 offene Einheiten/)

  const foreign = endTurnButtonState({mode: 'human', atLiveTurn: false, busy: false, auto: false, winner: null, openCount: 0})
  assert.equal(foreign.hidden, false)
  assert.equal(foreign.disabled, true)

  const arena = endTurnButtonState({mode: 'arena', atLiveTurn: false, busy: false, auto: false, winner: null, openCount: 0})
  assert.equal(arena.hidden, true)
  assert.equal(arena.disabled, true)

  const won = endTurnButtonState({mode: 'human', atLiveTurn: true, busy: false, auto: false, winner: 'A', openCount: 0})
  assert.equal(won.disabled, true)
})
