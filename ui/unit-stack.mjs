/**
 * Pure helpers for own-unit stacking (unlimited per tile) and stack movement (max 5).
 */
export const MAX_STACK_MOVE = 5

export function toggleStackUnit(stack, unitId, max = MAX_STACK_MOVE) {
  const list = Array.isArray(stack) ? [...stack] : []
  const idx = list.indexOf(unitId)
  if (idx >= 0) {
    list.splice(idx, 1)
    return {stack: list, limited: false}
  }
  if (list.length >= max) {
    return {stack: list, limited: true}
  }
  list.push(unitId)
  return {stack: list, limited: false}
}

export function pruneStack(stack, units, cell, player) {
  if (!Array.isArray(stack) || !units || cell === null || cell === undefined) return []
  return stack.filter(uid => {
    const u = units[uid]
    return Boolean(u && u.c === player && u.p === cell && !u.used && !u.loaded_in)
  }).slice(0, MAX_STACK_MOVE)
}

// A movement selection does not restrict orders performed by a single unit.
export function tileOrders(options, units, cell, preferredId) {
  const orders = new Map()
  for (const action of options) {
    if (action.type !== 'FOUND_CITY' && action.type !== 'BUILD') continue
    const unit = units[action.unit]
    if (!unit || unit.p !== cell || unit.loaded_in || unit.used) continue
    const key = action.improvement ?? action.type
    if (!orders.has(key) || action.unit === preferredId) orders.set(key, action)
  }
  return [...orders.values()]
}

export function commonMoveTargets(stackIds, options = []) {
  if (!Array.isArray(stackIds) || stackIds.length === 0) return []
  let common = null
  for (const uid of stackIds) {
    const dests = new Set(
      options
        .filter(a => a && a.type === 'MOVE' && a.unit === uid)
        .map(a => a.to)
    )
    common = common === null ? dests : new Set([...common].filter(cell => dests.has(cell)))
    if (common.size === 0) return []
  }
  return [...common].sort((a, b) => a - b)
}

export function buildStackMoveAction(stackIds, targetCell) {
  if (!Array.isArray(stackIds) || stackIds.length === 0 || stackIds.length > MAX_STACK_MOVE) {
    return null
  }
  if (stackIds.length === 1) {
    return {type: 'MOVE', unit: stackIds[0], to: targetCell}
  }
  return {type: 'MOVE_STACK', units: [...stackIds], to: targetCell}
}

export const WATER_UNIT_KINDS = Object.freeze([
  'Nil-Bote', 'Trireme', 'Flussbarke', 'Galeere', 'Großtransporter', 'Kriegsgaleone',
])

export function isNavalUnitKind(kind) {
  return WATER_UNIT_KINDS.includes(kind)
}

/**
 * Compute pure UI state for the naval focus switcher (Schiff <-> Geladene Einheit),
 * cargo slot bar, boarding [E] / disembarking [L] / disembark-all actions, and sink warning.
 */
export function navalCargoState(selectedId, units = {}, options = []) {
  const unit = selectedId ? units?.[selectedId] : null
  if (!unit) return null
  const opts = Array.isArray(options) ? options : []
  const isShip = isNavalUnitKind(unit.k)
  const loadedIn = unit.loaded_in || null

  const shipId = isShip ? selectedId : (loadedIn && units?.[loadedIn] ? loadedIn : null)
  const ship = shipId ? units[shipId] : null
  const cargoIds = ship && Array.isArray(ship.cargo_ids)
    ? ship.cargo_ids.filter(cid => Boolean(units?.[cid]))
    : []
  const cargoUnits = cargoIds.map(cid => ({id: cid, ...units[cid]}))
  const cargoCapacity = ship ? Number(ship.cargo_capacity ?? 0) : 0
  const cargoUsed = ship ? Number(ship.cargo_used ?? cargoUnits.reduce((n, u) => n + (u.slot_cost ?? 1), 0)) : 0

  const embarkActions = (!isShip && !loadedIn)
    ? opts.filter(a => a && a.type === 'EMBARK' && a.unit === selectedId)
    : []
  const disembarkActions = loadedIn
    ? opts.filter(a => a && a.type === 'DISEMBARK' && a.unit === selectedId)
    : []
  const disembarkAllActions = shipId
    ? opts.filter(a => a && a.type === 'DISEMBARK_ALL' && a.ship === shipId)
    : []

  const focusTargets = []
  if (shipId && ship) {
    focusTargets.push({
      id: shipId,
      kind: ship.k,
      label: `Schiff: ${ship.k} (${shipId})`,
      role: 'ship',
      active: selectedId === shipId,
    })
    for (const passenger of cargoUnits) {
      focusTargets.push({
        id: passenger.id,
        kind: passenger.k,
        label: `An Bord: ${passenger.k} (${passenger.id})`,
        role: 'passenger',
        active: selectedId === passenger.id,
      })
    }
  }

  const hasCargo = cargoUnits.length > 0
  const sinkWarning = hasCargo
    ? `⚠ Fracht an Bord (${cargoUsed}/${cargoCapacity}): Geht bei Versenkung verloren.`
    : ''

  if (!ship && embarkActions.length === 0) return null
  return {
    mode: isShip ? 'ship' : (loadedIn ? 'passenger' : 'land'),
    selectedId,
    shipId,
    ship,
    cargoIds,
    cargoUnits,
    cargoUsed,
    cargoCapacity,
    focusTargets,
    embarkActions,
    disembarkActions,
    disembarkAllActions,
    hasCargo,
    sinkWarning,
    coastalBombard: ship ? Number(ship.coastal_bombard ?? 0) : 0,
    oceanCapable: ship ? Boolean(ship.ocean_capable) : false,
  }
}

export function buildStackFortifyActions(stackIds, options = [], maxActions = 8) {
  const result = []
  for (const uid of stackIds || []) {
    if (result.length >= maxActions) break
    const action = options.find(a => a && a.type === 'FORTIFY' && a.unit === uid)
    if (action) result.push(action)
  }
  return result
}

// Keep boarding and landing bound to the engine's exact legal actions.
// Ambiguous destinations are selected explicitly in the dock or on the map.
export function navalCommands(cargo, units) {
  if (!cargo) return []
  const commands = []
  for (const action of cargo.embarkActions) {
    const ship = units[action.ship]
    if (ship) commands.push({action, cell: ship.p, kind: 'embark', key: 'e',
      label: '⚓ Einsteigen [E] · ' + ship.k + ' ' + action.ship + ' · Feld ' + ship.p})
  }
  for (const action of [...cargo.disembarkActions, ...cargo.disembarkAllActions]) {
    const all = action.type === 'DISEMBARK_ALL'
    const key = !all || cargo.mode === 'ship' ? 'l' : ''
    commands.push({action, cell: action.to, kind: 'land', key,
      label: '⇩ ' + (all ? 'Alle anlanden' : 'Anlanden') + (key ? ' [L]' : '') + ' · Feld ' + action.to})
  }
  return commands
}
