const factors = {
  border: 'Grenzdruck', troops: 'Truppenaufmarsch', trade: 'Handel',
  commonEnemies: 'Gemeinsame Feinde', breaches: 'Vertragsbrüche',
  warFatigue: 'Kriegsmüdigkeit', history: 'Vorgeschichte',
}

const signed = value => value > 0 ? '+' + value : String(value).replace('-', '−')
const endpoint = value => /^\d+$/.test(value) ? 'Feld ' + value : value || 'Unbekannt'

export function relationParts(relation, round = 0) {
  const effects = []
  for (const [key, name] of Object.entries(factors)) {
    const value = relation?.factors?.[key]
    if (Number.isFinite(value) && value !== 0) effects.push({text: name + ' ' + signed(value), value})
  }
  const links = relation?.links || []
  const roads = links.filter(link => link.kind === 'road').length
  const ports = links.filter(link => link.kind === 'harbor').length
  const routes = [roads && roads + (roads === 1 ? ' Straße' : ' Straßen'),
    ports && ports + (ports === 1 ? ' Hafenroute' : ' Hafenrouten')].filter(Boolean).join(' · ')
  const pact = relation?.pactUntil > 0 && relation.pactUntil >= round ? 'Nichtangriff bis Runde ' + relation.pactUntil : ''
  return {effects, routes: routes || 'Keine Handelsroute', pact}
}

function add(parent, tag, text, className) {
  const element = parent.ownerDocument.createElement(tag)
  if (text) element.textContent = text
  if (className) element.className = className
  parent.append(element)
  return element
}

// Safe to call on each live frame, including a change to an unknown ruler.
export function appendRelations(parent, relation, round = 0) {
  const previous = parent.querySelector(':scope > .relation-panel')
  const expanded = previous?.querySelector('details')?.open
  previous?.remove()
  if (!relation) return
  const {effects, routes, pact} = relationParts(relation, round)
  const panel = add(parent, 'div', '', 'relation-panel')
  const line = add(panel, 'div', '', 'relation-effects')
  if (Number.isFinite(relation.score)) add(line, 'strong', 'Beziehung ' + signed(relation.score))
  for (const {text, value} of effects) {
    add(line, 'span', text, value > 0 ? 'is-favorable' : 'is-adverse')
  }
  if (pact) add(line, 'span', pact, 'relation-pact')
  if (relation.reason && relation.reason !== pact) add(panel, 'div', relation.reason, 'relation-reason')
  if (relation.links?.length) {
    const details = add(panel, 'details')
    details.open = Boolean(expanded)
    add(details, 'summary', routes)
    const list = add(details, 'ul')
    for (const link of relation.links) {
      const kind = link.kind === 'harbor' ? 'Hafenroute' : 'Straße'
      add(list, 'li', kind + ' · ' + endpoint(link.from) + ' ↔ ' + endpoint(link.to))
    }
  } else add(panel, 'span', routes, 'relation-disconnected')
  return panel
}
