function compareCityIds(left, right) {
  const leftNumber = Number(left)
  const rightNumber = Number(right)
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber
  }
  return left.localeCompare(right)
}

// The live snapshot is authoritative even after a skipped poll or a same-turn preview.
export function productionQueue(cities, player, previous = [], pending = []) {
  const open = Object.keys(cities).filter(id => {
    const city = cities[id]
    return city.c === player && !city.autoProduction && !city.build &&
      !city.production && !city.queue?.length
  }).sort(compareCityIds)
  const waiting = pending.filter(id => open.includes(id))
  for (const id of open) {
    if (!previous.includes(id) && !waiting.includes(id)) waiting.push(id)
  }
  return {open, waiting}
}
