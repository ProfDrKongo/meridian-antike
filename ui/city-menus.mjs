function compareCityIds(left, right) {
  const leftNumber = Number(left)
  const rightNumber = Number(right)
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber
  }
  return left.localeCompare(right)
}

export function completedCityProductions(previous, current) {
  return Object.keys(previous)
    .filter(id => previous[id] && Object.prototype.hasOwnProperty.call(current, id) && !current[id])
    .sort(compareCityIds)
}

export function enqueuePendingCityMenus(pending, completed) {
  const result = [...pending]
  const queued = new Set(result)
  for (const cityId of completed) {
    if (queued.has(cityId)) continue
    queued.add(cityId)
    result.push(cityId)
  }
  return result
}
