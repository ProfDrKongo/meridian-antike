// A manual resume acknowledges contact only for this exact position and turn.
export function routeContactKey(view, grid, unit, turn) {
  const adjacent = new Set(adjacentCells(grid, unit.p))
  const hostiles = (view.visibleEnemies || []).filter(([, realm, p]) =>
    adjacent.has(p) && realm !== unit.c && (realm === 'X' ||
      (view.wars || []).some(war => war.includes(realm) && war.includes(unit.c))))
    .map(([ref, , p]) => ref + '@' + p).sort()
  return hostiles.length ? [turn, unit.p, ...hostiles].join('|') : null
}

// View snapshots are replaced atomically by preview, undo and turn changes.
// A path search visits hundreds of cells but builds these indexes only once.
const routeIndexes = new WeakMap()
export function routeIndex(view) {
  let index = routeIndexes.get(view)
  if (!index) {
    const terrain = new Map(view.exploredTiles || [])
    const owners = new Map()
    for (const [p, kind, owner] of view.tiles || []) {
      terrain.set(p, kind)
      if (owner) owners.set(p, owner)
    }
    index = {terrain, owners}
    routeIndexes.set(view, index)
  }
  return index
}

export function routeBorderOpen(view, unit, cell, naval) {
  const atWar = realm => (view.wars || []).some(w => w.includes(unit.c) && w.includes(realm))
  const open = realm => view.diplomacy?.[[unit.c, realm].sort().join('|')]?.open_borders
  for (const [ref, realm, p] of view.visibleEnemies || []) {
    if (p !== cell) continue
    if (!ref.startsWith('cities:') || !naval || atWar(realm) || !open(realm)) return false
  }
  const owner = routeIndex(view).owners.get(cell)
  return !owner || owner === unit.c || atWar(owner) || Boolean(open(owner))
}

export function adjacentCells(grid, index) {
  const {width, height, layout} = grid
  const row = Math.floor(index / width)
  const col = index % width
  const adjacent = []
  if (layout === 'odd-r') {
    // Match engine/game.py's odd-r neighbor offsets exactly.
    const diagonal = col + (row % 2 ? 1 : -1)
    for (const [r, c] of [
      [row, col - 1], [row, col + 1],
      [row - 1, col], [row - 1, diagonal],
      [row + 1, col], [row + 1, diagonal],
    ]) {
      if (r >= 0 && r < height && c >= 0 && c < width) adjacent.push(r * width + c)
    }
  } else {
    for (let r = Math.max(0, row - 1); r <= Math.min(height - 1, row + 1); r++) {
      for (let c = Math.max(0, col - 1); c <= Math.min(width - 1, col + 1); c++) {
        if (r !== row || c !== col) adjacent.push(r * width + c)
      }
    }
  }
  return adjacent.sort((a, b) => a - b)
}

export const NUMPAD_HEX_DIRECTIONS = Object.freeze({
  Numpad9: 'NE',
  Numpad6: 'E',
  Numpad3: 'SE',
  Numpad1: 'SW',
  Numpad4: 'W',
  Numpad7: 'NW',
})

export function numpadCommand(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.isComposing) return null
  if (event.target?.closest?.('input, textarea, [contenteditable]:not([contenteditable="false"])')) return null
  const {code, key, location} = event
  if (code === 'Numpad5' || Object.hasOwn(NUMPAD_HEX_DIRECTIONS, code)) return code
  if (code && code !== 'Unidentified' && location !== 3) return null
  return /^[1345679]$/.test(key) ? 'Numpad' + key : null
}

/**
 * Resolve the single neighbor cell for a pointy-top hex (odd-r) or square grid
 * from a KeyboardEvent.code (Numpad 7/9/4/6/1/3). Numpad8 & Numpad2 return null.
 */
export function hexStepByNumpad(grid, index, code) {
  const dir = NUMPAD_HEX_DIRECTIONS[code]
  if (!dir || !grid || !Number.isInteger(index)) return null
  const {width, height, layout} = grid
  const row = Math.floor(index / width)
  const col = index % width
  let nr = row
  let nc = col
  if (layout === 'odd-r') {
    const odd = row % 2 !== 0
    if (dir === 'E') nc = col + 1
    else if (dir === 'W') nc = col - 1
    else if (dir === 'NE') { nr = row - 1; nc = odd ? col + 1 : col }
    else if (dir === 'NW') { nr = row - 1; nc = odd ? col : col - 1 }
    else if (dir === 'SE') { nr = row + 1; nc = odd ? col + 1 : col }
    else if (dir === 'SW') { nr = row + 1; nc = odd ? col : col - 1 }
  } else {
    if (dir === 'E') nc = col + 1
    else if (dir === 'W') nc = col - 1
    else if (dir === 'NE') { nr = row - 1; nc = col + 1 }
    else if (dir === 'NW') { nr = row - 1; nc = col - 1 }
    else if (dir === 'SE') { nr = row + 1; nc = col + 1 }
    else if (dir === 'SW') { nr = row + 1; nc = col - 1 }
  }
  if (nr < 0 || nr >= height || nc < 0 || nc >= width) return null
  return nr * width + nc
}

export function findPath(grid, start, goal, canEnter) {
  const size = grid.width * grid.height
  if (!Number.isInteger(start) || !Number.isInteger(goal) ||
      start < 0 || goal < 0 || start >= size || goal >= size) return null
  if (start === goal) return [start]

  const parents = new Map([[start, null]])
  const queue = [start]
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor]
    for (const next of adjacentCells(grid, current)) {
      if (parents.has(next) || !canEnter(next)) continue
      parents.set(next, current)
      if (next === goal) {
        const path = [goal]
        for (let cell = current; cell !== null; cell = parents.get(cell)) path.unshift(cell)
        return path
      }
      queue.push(next)
    }
  }
  return null
}

export function extendPath(grid, path, target, canEnter) {
  if (!path.length) return null
  const segment = findPath(grid, path[path.length - 1], target, canEnter)
  return segment ? [...path, ...segment.slice(1)] : null
}

export function selectPathMove(unitId, path, legalMoves, findAlternative) {
  const moves = legalMoves
    .filter(action => action.type === 'MOVE' && action.unit === unitId)
    .sort((a, b) => a.to - b.to)
  const positions = new Map(path.map((cell, index) => [cell, index]))
  const alongPath = moves
    .map(action => ({action, index: positions.get(action.to)}))
    .filter(entry => entry.index > 0)
    .sort((a, b) => b.index - a.index || a.action.to - b.action.to)
  if (alongPath.length) return {action: alongPath[0].action, path}

  const alternatives = moves.map(action => {
    const tail = findAlternative(action.to)
    return tail ? {action, path: [path[0], ...tail], distance: tail.length} : null
  }).filter(Boolean).sort((a, b) =>
    a.distance - b.distance || a.action.to - b.action.to
  )
  return alternatives[0] || null
}
