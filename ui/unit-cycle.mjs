/**
 * Deterministic sequential unit-activation state machine for Meridian - Antike.
 *
 * Guarantees:
 * 1. Turn start deterministically activates Unit 1 (sorted by numeric unit ID).
 * 2. Completing a unit (move/attack/build/found/fortify/skip/route) advances
 *    1 -> 2 -> ... -> last unit without loops.
 * 3. Fortified units and active multi-turn routes are excluded from auto-cycling
 *    (remaining manually selectable).
 * 4. Open modals defer activation and flush immediately upon closing.
 * 5. Turn end is only unlocked/highlighted once 0 open units remain; while units
 *    are still open, the primary button cycles to the next open unit instead of
 *    ending the turn prematurely.
 * 6. Keyboard skip (Space) marks the selected open unit as skipped for the turn
 *    and advances to the next open unit; once nothing stays open the primary
 *    button switches to "Zug beenden".
 */

export function compareUnitIds(a, b) {
  return String(a).localeCompare(String(b), undefined, {numeric: true})
}

export function createUnitCycleState() {
  return {
    turnKey: null,
    skippedUnits: new Set(),
    actedUnits: new Set(),
    selectedUnitId: null,
    pendingAutoAdvanceFrom: null,
    pendingAutoSelect: false,
  }
}

const ACTIONABLE_UNIT_TYPES = new Set(['MOVE', 'ATTACK', 'BUILD', 'FOUND_CITY', 'EMBARK'])

export function hasActionableUnitOrder(unitId, options = []) {
  return options.some(action => action && action.unit === unitId && ACTIONABLE_UNIT_TYPES.has(action.type))
}

export function isUnitOpenForManualControl({
  unitId,
  unit,
  player,
  options = [],
  skippedUnits = new Set(),
  actedUnits = new Set(),
  unitRoutes = {},
  planFull = false,
}) {
  if (!unit || unit.c !== player) return false
  if (unit.used) return false
  if (unit.fortified === true) return false
  if (unit.busy === true || Boolean(unit.order) || Number(unit.work_turns) > 0 || unit.moves_left === 0) return false
  if (skippedUnits.has(unitId)) return false
  if (planFull) return false
  // Anti-loop guard: once acted this turn, skip unless the unit has an active
  // complementary workshop action (e.g. Bauarbeiter / Han-Pionier near own city).
  if (actedUnits.has(unitId) && !unit.workshop) return false
  const route = unitRoutes[unitId]
  if (route && !route.paused) return false
  return hasActionableUnitOrder(unitId, options)
}

export function openManualUnits(ctx) {
  const {units = {}} = ctx
  return Object.entries(units)
    .filter(([unitId, unit]) => isUnitOpenForManualControl({...ctx, unitId, unit}))
    .sort(([a], [b]) => compareUnitIds(a, b))
}

export function unitTabDirection(event, modalOpen) {
  if (modalOpen || event.key !== 'Tab' || event.defaultPrevented || event.isComposing ||
      event.altKey || event.ctrlKey || event.metaKey) return 0
  return event.shiftKey ? -1 : 1
}

export function nextOpenUnit(openUnits, afterUnitId = null, direction = 1) {
  if (!openUnits.length) return null
  if (direction < 0) {
    for (let i = openUnits.length - 1; i >= 0; i--) {
      if (!afterUnitId || compareUnitIds(openUnits[i][0], afterUnitId) < 0) return openUnits[i]
    }
    return openUnits.at(-1)
  }
  if (!afterUnitId) return openUnits[0]
  const next = openUnits.find(([id]) => compareUnitIds(id, afterUnitId) > 0)
  return next || openUnits[0]
}

/**
 * Keyboard skip (Space): decides which open unit the current selection would
 * skip and what stays open afterwards. Pure — the caller feeds `skipped` into
 * the regular skip/wait path (which adds it to cycle.skippedUnits and triggers
 * the auto advance) and re-renders. `endTurn` is true when no open unit
 * remains, i.e. primaryTurnButtonState switches to mode 'end_turn'.
 * Returns null when the selection is not an open unit of the player.
 */
export function skipSelectedUnit(cycle, {
  units = {},
  player,
  options = [],
  unitRoutes = {},
  selected = null,
  planFull = false,
} = {}) {
  if (selected === null || selected === undefined) return null
  const open = openManualUnits({
    units, player, options,
    skippedUnits: cycle.skippedUnits,
    actedUnits: cycle.actedUnits,
    unitRoutes,
    planFull,
  })
  const entry = open.find(([id, unit]) => id === cycle.selectedUnitId && unit.p === selected)
    ?? open.find(([, unit]) => unit.p === selected)
  if (!entry) return null
  const [unitId] = entry
  const skippedUnits = new Set(cycle.skippedUnits)
  skippedUnits.add(unitId)
  const remaining = openManualUnits({
    units, player, options,
    skippedUnits,
    actedUnits: cycle.actedUnits,
    unitRoutes,
    planFull,
  })
  const next = nextOpenUnit(remaining, unitId)
  return {
    skipped: unitId,
    next: next ? next[0] : null,
    remaining: remaining.length,
    endTurn: remaining.length === 0,
  }
}

export function advanceTurnUnitCycle(cycle, {
  game,
  round,
  active,
  player,
  atLiveTurn,
  busy = false,
  modalOpen = false,
  units = {},
  options = [],
  unitRoutes = {},
  selected = null,
  planFull = false,
}) {
  // Keyed on (game, round, active) — NOT head — so mid-turn diplomacy frames
  // never wipe skippedUnits / actedUnits.
  const turnKey = [game, round, active].join(':')
  if (cycle.turnKey !== turnKey) {
    cycle.turnKey = turnKey
    cycle.skippedUnits.clear()
    cycle.actedUnits.clear()
    cycle.selectedUnitId = null
    cycle.pendingAutoAdvanceFrom = null
    cycle.pendingAutoSelect = Boolean(atLiveTurn)
  }

  if (!atLiveTurn || busy) {
    return {selected, focus: false, changed: false}
  }

  // Defer auto-selection / advance while any modal is open.
  if (modalOpen) {
    if (cycle.pendingAutoAdvanceFrom) cycle.pendingAutoSelect = true
    return {selected, focus: false, changed: false}
  }

  const open = openManualUnits({
    units, player, options,
    skippedUnits: cycle.skippedUnits,
    actedUnits: cycle.actedUnits,
    unitRoutes,
    planFull,
  })

  // Case 1: Turn start or deferred selection after closing a modal.
  if (cycle.pendingAutoSelect) {
    cycle.pendingAutoSelect = false
    const afterId = cycle.pendingAutoAdvanceFrom
    cycle.pendingAutoAdvanceFrom = null
    const picked = nextOpenUnit(open, afterId)
    if (picked) {
      cycle.selectedUnitId = picked[0]
      return {selected: picked[1].p, focus: 'soft', changed: true}
    }
    cycle.selectedUnitId = null
    return {selected: null, focus: false, changed: selected !== null}
  }

  // Case 2: Auto-Advance after a unit completed an action, skip, fortify, or route.
  if (cycle.pendingAutoAdvanceFrom) {
    const finishedId = cycle.pendingAutoAdvanceFrom
    cycle.pendingAutoAdvanceFrom = null
    const finishedUnit = units[finishedId]
    // Keep unit active if it still has a complementary workshop action (e.g. Bauarbeiter).
    if (finishedUnit && finishedUnit.workshop && !finishedUnit.used && !planFull &&
        !cycle.skippedUnits.has(finishedId) &&
        !(unitRoutes[finishedId] && !unitRoutes[finishedId].paused) &&
        hasActionableUnitOrder(finishedId, options)) {
      cycle.selectedUnitId = finishedId
      return {selected: finishedUnit.p, focus: 'soft', changed: true}
    }
    cycle.actedUnits.add(finishedId)
    const remaining = openManualUnits({
      units, player, options,
      skippedUnits: cycle.skippedUnits,
      actedUnits: cycle.actedUnits,
      unitRoutes,
      planFull,
    })
    const picked = nextOpenUnit(remaining, finishedId)
    if (picked) {
      cycle.selectedUnitId = picked[0]
      return {selected: picked[1].p, focus: 'soft', changed: true}
    }
    cycle.selectedUnitId = null
    return {selected: null, focus: false, changed: true}
  }

  // Case 3: Subsequent re-renders must NOT overwrite the player's current selection,
  // and on shared multi-unit tiles must preserve the active unit ID (or prefer an open unit).
  if (selected !== null) {
    const current = cycle.selectedUnitId && units[cycle.selectedUnitId]
    if (current && current.p === selected && current.c === player) {
      return {selected, focus: false, changed: false}
    }
    const openOnTile = open.find(([, u]) => u.p === selected)
    if (openOnTile) {
      cycle.selectedUnitId = openOnTile[0]
    } else {
      const entry = Object.entries(units).find(([, u]) => u.p === selected && u.c === player)
      cycle.selectedUnitId = entry ? entry[0] : null
    }
  } else {
    cycle.selectedUnitId = null
  }
  return {selected, focus: false, changed: false}
}

/**
 * Pure visual-state resolver for unit tokens and map indicators:
 * cleanly separates active-on-turn, stacked (x/5), fortified [F], skipped [Space], and exhausted units.
 */
export function describeUnitVisualState({
  unitId = null,
  piece,
  viewer,
  activeUnitId = null,
  isOpenManual = false,
  skippedUnits = new Set(),
  stackIds = [],
  maxStack = 5,
  options = null,
  planFull = false,
} = {}) {
  const isOwn = Boolean(piece && piece.c === viewer)
  const isFocused = Boolean(isOwn && unitId && unitId === activeUnitId)
  const stackIndex = unitId ? stackIds.indexOf(unitId) : -1
  const inStack = stackIndex >= 0
  const isFortified = Boolean(piece?.fortified)
  const isSkipped = Boolean(isOwn && unitId && skippedUnits.has(unitId) && !piece?.used)
  const isExhausted = Boolean(piece?.used)
  const isWorking = Boolean(isOwn && (piece?.busy === true || Boolean(piece?.order) || Number(piece?.work_turns) > 0))
  const hasActionable = Array.isArray(options) ? hasActionableUnitOrder(unitId, options) : true
  const isWaiting = Boolean(
    isOwn && !isExhausted && !isSkipped && !isFortified && !isWorking &&
    (!hasActionable || planFull || piece?.moves_left === 0)
  )
  const isActivePulse = Boolean(isFocused && isOpenManual && !isWorking && !isWaiting)

  const badges = []
  if (isActivePulse) {
    badges.push({kind: 'active', text: '▶ Am Zug', title: 'Aktive Einheit — bereit für Bewegung oder Aktion'})
  } else if (isWorking) {
    badges.push({kind: 'working', text: '⚒ In Arbeit', title: 'Einheit führt laufenden Auftrag aus'})
  } else if (isWaiting) {
    badges.push({
      kind: 'waiting',
      text: '⏳ Wartet',
      title: planFull
        ? 'Zugplan voll (8/8 Befehle) — Zug beenden oder Befehl zurücknehmen'
        : 'Derzeit keine Bewegung oder Bauaktion auf diesem Feld verfügbar',
    })
  } else if (isFocused && isOwn && !isExhausted && !isSkipped && !isFortified) {
    badges.push({kind: 'focused', text: '◆ Ausgewählt', title: 'Aktuell fokussierte Einheit auf diesem Feld'})
  }
  if (inStack) {
    badges.push({
      kind: 'stack',
      text: `⊞ Stapel ${stackIds.length}/${maxStack}`,
      title: `Teil des Bewegungsstapels (${stackIndex + 1}. von ${stackIds.length}, max. ${maxStack})`,
    })
  }
  if (isFortified) {
    badges.push({
      kind: 'fortified',
      text: '🛡 Befestigt [F]',
      title: 'Befestigte Stellung: −2 Schaden in eigener Stadt, −1 Schaden im Feld',
    })
  }
  if (isSkipped) {
    badges.push({
      kind: 'skipped',
      text: '⏭ Erledigt [Space]',
      title: 'Für diese Runde per Leertaste übersprungen — blockiert nicht das Rundenende',
    })
  } else if (isExhausted) {
    badges.push({
      kind: 'done',
      text: '✓ Zug beendet',
      title: 'Bewegung / Aktion in dieser Runde bereits abgeschlossen',
    })
  }

  return {
    isOwn,
    isFocused,
    isActivePulse,
    isWorking,
    isWaiting,
    inStack,
    stackCount: stackIds.length,
    maxStack,
    isFortified,
    isSkipped,
    isExhausted,
    isDoneForTurn: isSkipped || isExhausted,
    badges,
  }
}

export function endTurnButtonState({
  mode = 'human',
  atLiveTurn = false,
  busy = false,
  auto = false,
  winner = null,
  openCount = 0,
} = {}) {
  const hidden = mode !== 'human'
  const disabled = hidden || !atLiveTurn || busy || auto || Boolean(winner)
  const title = !atLiveTurn
    ? 'Nur im eigenen Live-Zug verfügbar'
    : openCount > 0
      ? `Runde sofort beenden (${openCount} offene ${openCount === 1 ? 'Einheit wird' : 'Einheiten werden'} übersprungen)`
      : 'Runde beenden'
  return {
    hidden,
    disabled,
    label: 'Runde beenden',
    title,
    hasOpenUnits: openCount > 0,
  }
}

export function primaryTurnButtonState({human, atLiveTurn, busy, auto, openCount}) {
  if (atLiveTurn && openCount > 0) {
    return {
      mode: 'next_unit',
      label: `Nächste Einheit (${openCount} offen)`,
      isTurnReady: false,
      isUnitsPending: true,
    }
  }
  if (atLiveTurn && openCount === 0) {
    return {
      mode: 'end_turn',
      label: 'Zug beenden',
      isTurnReady: !busy && !auto,
      isUnitsPending: false,
    }
  }
  return {
    mode: 'ai_turn',
    label: human ? 'Zug beenden' : 'KI-Zug',
    isTurnReady: false,
    isUnitsPending: false,
  }
}
