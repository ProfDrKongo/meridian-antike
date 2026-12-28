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
