// Only render entries included in the viewer's current snapshot.
export const resources = {
  Weizen:'🌾', Gerste:'🌱', Rinder:'🐂',
  Schafe:'🐑', Fische:'🐟', Datteln:'🌴',
  Kupfer:'🟠', Zinn:'⚪', Eisen:'⚒',
  Pferde:'🐎', Holz:'🪵', Stein:'🪨',
  Salz:'🧂', Gold:'🪙', Weihrauch:'🏺',
  Edelsteine:'💎', Seide:'🧵', Papyrus:'📜',
  Zedernholz:'🌲',
  Fischschwarm:'🐟🐟', Perlenbänke:'🦪', Korallenriffe:'🪸',
  Thunfisch:'🐠', Meersalz:'◈'
}

export function workerEffect(kind, deposit) {
  if (kind === 'QUARRY') return ['Stein', 'Marmor'].includes(deposit)
    ? '+2 Arbeit · Versorgung gibt +1 Arbeit für Stadtmauer, Aquädukt und Lehrhaus'
    : '+1 Arbeit, +1 Gold'
  if (kind === 'MINE') return ['Kupfer', 'Zinn', 'Eisen'].includes(deposit)
    ? '+1 Arbeit, +1 Gold · Versorgung gibt +1 Arbeit für Wachen'
    : '+1 Arbeit, +1 Gold'
  return ''
}

export function resourceName(name){
  return (resources[name] || '◆') + ' ' + name
}

export function terms({give,take},receiving=false){
  const sold = resourceName(give)
  const price = take === 'Gold' ? '3 Gold einmalig' : resourceName(take)
  return receiving ? price + ' → ' + sold : sold + ' → ' + price
}

export function partnerDeals(contracts,me,other){
  return (contracts || []).filter(d =>
    (d.seller===me && d.buyer===other) || (d.seller===other && d.buyer===me))
}

export function tradeLinks(contracts){
  const links = {}
  for(const d of contracts || []){
    if(d.active) links[[d.seller,d.buyer].sort().join('')] = true
  }
  return links
}

export function visibleResources(cells, entries){
  return Object.entries(entries || {}).filter(([i])=>cells[i]?.kind && !cells[i].explored)
}

export function visibleRoads(cells, improvements, roads){
  const result = new Set()
  for (const [i, imp] of Object.entries(improvements || {})){
    if (imp.kind === 'ROAD' && !imp.pillaged && cells[i]?.kind && !cells[i].explored)
      result.add(cells[i])
  }
  for (const [i, road] of Object.entries(roads || {})){
    if (!road.pillaged && cells[i]?.kind && !cells[i].explored) result.add(cells[i])
  }
  return [...result]
}
