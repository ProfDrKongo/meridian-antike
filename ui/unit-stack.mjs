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
    return Boolean(u && u.c === player && u.p === cell && !u.used)
  }).slice(0, MAX_STACK_MOVE)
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

export function buildStackFortifyActions(stackIds, options = [], maxActions = 8) {
  const result = []
  for (const uid of stackIds || []) {
    if (result.length >= maxActions) break
    const action = options.find(a => a && a.type === 'FORTIFY' && a.unit === uid)
    if (action) result.push(action)
  }
  return result
}
