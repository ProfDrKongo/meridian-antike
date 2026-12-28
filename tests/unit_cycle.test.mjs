import assert from 'node:assert/strict'
import test from 'node:test'

import {
  advanceTurnUnitCycle,
  createUnitCycleState,
  openManualUnits,
  primaryTurnButtonState,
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
