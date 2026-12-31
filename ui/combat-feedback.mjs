function hasWonder(wonders, name) {
  if (!wonders) return false
  if (wonders instanceof Set) return wonders.has(name)
  if (Array.isArray(wonders)) return wonders.includes(name)
  return Boolean(wonders[name])
}

const holkanCover = new Set(['Forst', 'Sumpf', 'Hügel'])
const rangedUnits = new Set(['Schütze', 'Armbrustschütze', 'Schleuderer', 'Katapult', 'Kriegsgaleone'])

export function estimateCombatPreview({
  attacker,
  targetKind,
  target,
  baseDamage,
  resolvedDamage,
  attackerRange = rangedUnits.has(attacker?.k) ? 2 : 1,
  attackerTile = '',
  targetTile = '',
  attackerInOwnBorder = false,
  defenderFortified = false,
  attackerWonders = null,
  defenderWonders = null,
  isHex = true,
}) {
  const base = Math.max(0, Number(baseDamage) || 0)
  let damage = base
  const bonuses = []
  const reductions = []

  if (attacker?.k === 'Katapult' && targetKind === 'cities') {
    damage += 2
    bonuses.push({label: 'Belagerung', value: 2})
  }
  if (attacker?.k === 'Armbrustschütze') {
    damage += 1
    bonuses.push({label: 'Armbrust', value: 1})
  }
  if (attacker?.k === 'Schleuderer' && (attackerTile === 'Hügel' || targetTile === 'Hügel')) {
    damage += 1
    bonuses.push({label: 'Hügel', value: 1})
  }
  if (attacker?.k === 'Makkabäer' && (attackerTile === 'Hügel' || attackerInOwnBorder)) {
    damage += 1
    bonuses.push({label: attackerTile === 'Hügel' ? 'Hügel' : 'Heimat', value: 1})
  }
  if (hasWonder(attackerWonders, 'Terrakotta-Armee')) {
    damage += 1
    bonuses.push({label: 'Terrakotta-Armee', value: 1})
  }

  let reduction = 0
  if (attacker?.k === 'Holkan' && holkanCover.has(attackerTile)) {
    damage += 1
    bonuses.push({label: 'Holkan · ' + attackerTile, value: 1})
  }
  if (targetKind === 'units' && target?.k === 'Holkan') {
    const mounted = attacker?.k === 'Reiter' || attacker?.k === 'Streitwagen'
    if (holkanCover.has(targetTile) && attackerRange === 1 && !mounted) {
      reduction += 1
      reductions.push({label: 'Holkan-Deckung', value: 1})
    } else if (mounted && targetTile && !holkanCover.has(targetTile)) {
      damage += 1
      bonuses.push({label: 'Offenes Gelände', value: 1})
    }
  }
  if (isHex && targetKind === 'units' && targetTile === 'Forst') {
    reduction += 1
    reductions.push({label: 'Forst', value: 1})
  }
  if (targetKind === 'units' && defenderFortified) {
    const bonus = defenderFortified === 'field' ? 1 : 2
    reduction += bonus
    reductions.push({label: bonus === 2 ? 'Verschanzt' : 'Befestigt', value: bonus})
  } else if (targetKind === 'cities') {
    if (defenderFortified) {
      reduction += 2
      reductions.push({label: 'Garnison', value: 2})
    }
    if (Array.isArray(target?.buildings) && target.buildings.includes('Stadtmauer')) {
      reduction += 2
      reductions.push({label: 'Stadtmauer', value: 2})
    }
    if (hasWonder(defenderWonders, 'Große Mauer')) {
      reduction += 2
      reductions.push({label: 'Große Mauer', value: 2})
    }
  }

  // Server knows defenses and supporting units omitted from the public tuple.
  const estimate = Math.max(1, damage - reduction)
  const finalDamage = Number.isSafeInteger(resolvedDamage) && resolvedDamage > 0 ? resolvedDamage : estimate
  if (finalDamage !== estimate) {
    const delta = finalDamage - estimate
    const list = delta > 0 ? bonuses : reductions
    list.push({label: 'Gefechtslage', value: Math.abs(delta)})
  }
  const targetHpBefore = Math.max(0, Number(target?.hp) || 0)
  const targetHpAfter = Math.max(0, targetHpBefore - finalDamage)
  const lethal = targetHpBefore > 0 && targetHpAfter <= 0

  const modifierParts = [
    ...bonuses.map(item => `${item.label} +${item.value}`),
    ...reductions.map(item => `${item.label} −${item.value}`),
  ]
  const outcome = lethal
    ? (targetKind === 'cities' ? 'Eroberung!' : 'Vernichtet!')
    : `${targetHpBefore} → ${targetHpAfter} LP`
  const headline = `⚔ −${finalDamage} LP · ${outcome}`
  const modifiers = modifierParts.join(', ')
  const summary = modifiers ? `${headline} (${modifiers})` : headline

  return {
    damage: finalDamage,
    baseDamage: base,
    bonuses,
    reductions,
    targetHpBefore,
    targetHpAfter,
    lethal,
    headline,
    modifiers,
    summary,
  }
}

function collectVisibleEntities(view) {
  const units = new Map()
  const cities = new Map()
  if (!view) return {units, cities}
  for (const [id, unit] of Object.entries(view.units || {})) {
    units.set(`units:${id}`, {id: `units:${id}`, c: unit.c, p: unit.p, k: unit.k, hp: unit.hp})
  }
  for (const [id, city] of Object.entries(view.cities || {})) {
    cities.set(`cities:${id}`, {id: `cities:${id}`, c: city.c, p: city.p, name: city.name || `Stadt ${id}`, hp: city.hp})
  }
  for (const entry of view.visibleEnemies || []) {
    const [id, c, p, kindOrName, hp] = entry
    if (id.startsWith('units:') && !units.has(id)) {
      units.set(id, {id, c, p, k: kindOrName, hp})
    } else if (id.startsWith('cities:') && !cities.has(id)) {
      cities.set(id, {id, c, p, name: kindOrName || 'Stadt', hp})
    }
  }
  return {units, cities}
}

export function extractMapFeedback(prevState, nextState, actions = []) {
  if (!prevState || !nextState || prevState.game !== nextState.game) return []
  const prev = collectVisibleEntities(prevState.v)
  const next = collectVisibleEntities(nextState.v)
  const floaters = []

  const allActions = [
    ...(actions || []),
    ...(nextState.v?.animationActions || nextState.event?.actions || []),
  ]
  const attackedTargets = new Set(
    allActions.filter(action => action?.type === 'ATTACK' && action.target).map(action => action.target)
  )

  for (const [id, city] of next.cities.entries()) {
    const before = prev.cities.get(id)
    if (!before) {
      floaters.push({cell: city.p, text: '✦ Neue Stadt', kind: 'found'})
    } else if (before.c !== city.c) {
      const lost = before.c === nextState.player && nextState.mode === 'human'
      floaters.push({cell: city.p, text: lost ? 'Stadt verloren!' : '⚔ Stadt erobert!', kind: 'capture'})
    } else if (city.hp < before.hp) {
      floaters.push({cell: city.p, text: `−${before.hp - city.hp} LP`, kind: 'damage'})
    }
  }

  const prevOwnCities = prevState.v?.cities || {}
  const nextOwnCities = nextState.v?.cities || {}
  for (const [id, city] of Object.entries(nextOwnCities)) {
    const before = prevOwnCities[id]
    if (!before) continue
    if (Number(city.pop) > Number(before.pop)) {
      floaters.push({cell: city.p, text: `▲ Größe ${city.pop}`, kind: 'growth'})
    }
    const prevBuildings = new Set(Array.isArray(before.buildings) ? before.buildings : [])
    for (const bName of (Array.isArray(city.buildings) ? city.buildings : [])) {
      if (!prevBuildings.has(bName)) {
        floaters.push({cell: city.p, text: `🏛 ${bName}`, kind: 'building'})
      }
    }
    if (city.disease?.phase === 'crisis' && before.disease?.phase !== 'crisis') {
      floaters.push({cell: city.p, text: '☣ Seuche!', kind: 'disease'})
    }
  }

  for (const [id, unit] of next.units.entries()) {
    const before = prev.units.get(id)
    if (before && unit.hp < before.hp) {
      floaters.push({cell: unit.p, text: `−${before.hp - unit.hp} LP`, kind: 'damage'})
    }
  }

  let lootedGoldEmitted = false
  for (const [id, before] of prev.units.entries()) {
    if (!next.units.has(id) && attackedTargets.has(id)) {
      floaters.push({cell: before.p, text: 'Vernichtet!', kind: 'kill'})
      if (before.c === 'X') {
        floaters.push({cell: before.p, text: '+3 Gold', kind: 'gold'})
        lootedGoldEmitted = true
      }
    }
  }
  const prevLoot = Number(prevState.v?.economyEvents?.loot ?? 0)
  const nextLoot = Number(nextState.v?.economyEvents?.loot ?? 0)
  if (!lootedGoldEmitted && nextLoot > prevLoot) {
    const pillage = allActions.find(a => a?.type === 'PILLAGE' || a?.type === 'ATTACK')
    const targetCell = pillage?.to ?? pillage?.cell ?? Object.values(nextOwnCities)[0]?.p
    if (targetCell != null) {
      floaters.push({cell: targetCell, text: `+${nextLoot - prevLoot} Gold`, kind: 'gold'})
    }
  }

  const prevWonders = prevState.v?.wondersBuilt || {}
  const nextWonders = nextState.v?.wondersBuilt || {}
  for (const [wonderName, info] of Object.entries(nextWonders)) {
    if (Object.prototype.hasOwnProperty.call(prevWonders, wonderName)) continue
    const city = next.cities.get(`cities:${info.city}`)
    if (city) {
      floaters.push({cell: city.p, text: `✦ ${wonderName}`, kind: 'wonder'})
    }
  }

  return floaters.slice(0, 8)
}

export function summarizeAiTurn(prevState, nextState, playerCiv, profileName = code => code) {
  if (!prevState || !nextState || prevState.game !== nextState.game || nextState.n <= prevState.n) {
    return []
  }
  if (!playerCiv) return []
  const items = []

  const prevWars = new Set((prevState.v?.wars || []).filter(pair => pair.includes(playerCiv)))
  const nextWars = new Set((nextState.v?.wars || []).filter(pair => pair.includes(playerCiv)))
  for (const pair of nextWars) {
    if (!prevWars.has(pair)) {
      const other = pair.replace(playerCiv, '')
      if (other && other !== 'X') items.push(`⚔ Krieg mit ${profileName(other)}`)
    }
  }
  for (const pair of prevWars) {
    if (!nextWars.has(pair)) {
      const other = pair.replace(playerCiv, '')
      if (other && other !== 'X') items.push(`🕊 Frieden mit ${profileName(other)}`)
    }
  }

  const prevOwnCities = Object.entries(prevState.v?.cities || {}).filter(([, c]) => c.c === playerCiv)
  const nextOwnCities = new Map(
    Object.entries(nextState.v?.cities || {}).filter(([, c]) => c.c === playerCiv)
  )
  for (const [id, city] of prevOwnCities) {
    if (!nextOwnCities.has(id)) {
      items.push(`🏚 Stadt verloren: ${city.name || `Stadt ${id}`}`)
    }
  }

  const prevOwnUnits = Object.entries(prevState.v?.units || {}).filter(([, u]) => u.c === playerCiv)
  const nextOwnUnits = new Map(
    Object.entries(nextState.v?.units || {}).filter(([, u]) => u.c === playerCiv)
  )
  let lostUnits = 0
  let damagedUnits = 0
  for (const [id, unit] of prevOwnUnits) {
    const after = nextOwnUnits.get(id)
    if (!after) lostUnits += 1
    else if (after.hp < unit.hp) damagedUnits += 1
  }
  if (lostUnits > 0) {
    items.push(`💀 ${lostUnits} ${lostUnits === 1 ? 'Einheit' : 'Einheiten'} verloren`)
  } else if (damagedUnits > 0) {
    items.push(`⚔ ${damagedUnits} ${damagedUnits === 1 ? 'Einheit' : 'Einheiten'} unter Beschuss`)
  }

  const prevWonders = prevState.v?.wondersBuilt || {}
  const nextWonders = nextState.v?.wondersBuilt || {}
  for (const [wonderName, info] of Object.entries(nextWonders)) {
    if (!Object.prototype.hasOwnProperty.call(prevWonders, wonderName) && info.civ !== playerCiv) {
      items.push(`✦ ${profileName(info.civ)} errichtete ${wonderName}`)
    }
  }

  return items
}
