// Seuchenanzeige der Kampagne: reine Beschriftungen und Ableitungen aus der
// gefilterten Stadtansicht (Phase, Leisten, Auslöser, Prognose, Restzüge).
export const DISEASE_BARS = ['pest', 'malaria', 'cholera']
export const DISEASE_NAMES = {pest: 'Pest', malaria: 'Malaria', cholera: 'Cholera'}
export const PHASE_NAMES = {
  calm: 'Ruhe', signs: 'Vorzeichen', warning: 'Warnung', crisis: 'Krise', recovery: 'Erholung',
}
export const MEASURE_NAMES = {
  vorsorge: 'Vorsorge', nothilfe: 'Nothilfe', weide: 'Weide ruhen lassen',
  wache: 'Stadtwache', hilfe: 'Nachbarschaftshilfe',
}
const LOSS_NAMES = ['Nahrung', 'Arbeit', 'Gold', 'Wissen']

export function diseaseState(city) {
  const state = city?.disease
  return state && state.phase ? state : null
}

const PREVENTION = {
  pest: ['Speicherhof'],
  malaria: ['Entwässerung'],
  cholera: ['Brunnen', 'Abwasserkanal'],
}

export function healthAdvice(city) {
  const state = diseaseState(city)
  if (city?.isOwn === false || !state || !['signs', 'warning', 'crisis'].includes(state.phase)) return ''
  const projects = PREVENTION[state.focus]
  if (!projects) return ''
  const next = projects.find(name => !city.buildings?.includes(name))
  const name = DISEASE_NAMES[state.focus]
  if (!next) return name + ' · ' + projects.join(' und ') + ' vorhanden'
  if (city.build === next) return name + ' · ' + next + ' im Bau'
  if (city.queue?.includes(next)) return name + ' · ' + next + ' geplant'
  return name + ' vorbeugen · ' + next + ' bauen'
}

export const turnsText = n => n + (n === 1 ? ' Zug' : ' Züge')
export const signedText = value => (value > 0 ? '+' : value < 0 ? '−' : '±') + Math.abs(value)

export function phaseText(state) {
  if (!state) return ''
  const name = PHASE_NAMES[state.phase] || state.phase
  if (state.phase === 'crisis') return name + ' · noch ' + turnsText(state.remaining)
  if (state.phase === 'recovery') return name + ' · geschützt ' + turnsText(state.recovery)
  const focus = state.focus || DISEASE_BARS[0]
  return name + ' · ' + DISEASE_NAMES[focus] + ' ' + (state.risk?.[focus] ?? 0) + '/100'
}

export function riskText(state) {
  return DISEASE_BARS.map(bar => DISEASE_NAMES[bar] + ' ' + (state.risk?.[bar] ?? 0)).join(' · ')
}

export function diseaseSummaryLine(state) {
  if (!state) return ''
  if (state.phase === 'crisis' || state.phase === 'recovery') {
    return 'Seuchenlage · ' + phaseText(state) + ' · ' + riskText(state)
  }
  const name = PHASE_NAMES[state.phase] || state.phase
  const bars = DISEASE_BARS.map(bar => DISEASE_NAMES[bar] + ' ' + (state.risk?.[bar] ?? 0) + '/100').join(' · ')
  return 'Seuchenlage · ' + name + ' · ' + bars
}

export function barHint(state, bar) {
  const change = state.change?.[bar] ?? 0
  const trigger = state.triggers?.[bar] ?? 0
  const protection = state.shield?.[bar]
  const parts = []
  if (state.remaining || state.recovery) parts.push('Krise ruht in dieser Phase')
  else if (state.grace) parts.push('geschützte Startzüge')
  else if (protection) parts.push('Vorsorge schützt noch ' + turnsText(protection))
  else if (trigger) parts.push('Auslöser +' + trigger)
  else parts.push('kein Auslöser')
  parts.push('Änderung ' + signedText(change) + ' je Zug')
  return parts.join(' · ')
}

export function lossText(loss) {
  if (!Array.isArray(loss) || !loss.some(Boolean)) return 'keine'
  return loss
    .map((value, index) => (value ? '−' + value + ' ' + LOSS_NAMES[index] : ''))
    .filter(Boolean)
    .join(', ')
}

export function measureShort(action, city) {
  const variant = city?.disease?.variant
  switch (action.type) {
    case 'MEASURE':
      if (action.measure === 'vorsorge') {
        if (variant?.id === 'akademie_vorsorge' && variant.ready)
          return 'Akademie · Vorsorge ' + DISEASE_NAMES[action.bar] + ' · 2 Gold'
        return 'Vorsorge ' + DISEASE_NAMES[action.bar] + ' · 4 Gold'
      }
      if (action.measure === 'nothilfe') {
        if (variant?.id === 'nilometer_nothilfe' && variant.ready)
          return 'Nilometer · Nothilfe · 4 Nahrung (kein Bauzug)'
        if (variant?.id === 'lehrhaus_nothilfe' && variant.ready)
          return 'Lehrhaus · Nothilfe · 1 Gold (kein Bauzug)'
        return 'Nothilfe · Krise −1 Zug · Bauzug'
      }
      if (action.measure === 'wache') return 'Stadtwache · Spion fassen · Bauzug'
      if (action.measure === 'weide')
        return city?.disease?.paused ? 'Weide wieder aktivieren' : 'Weide ruhen lassen'
      return MEASURE_NAMES[action.measure] || action.measure
    case 'HELP':
      if (variant?.id === 'satrapenpalast_hilfe' && variant.ready)
        return 'Satrapenpalast · Hilfe anbieten · 1 Gold'
      return 'Nachbarschaftshilfe anbieten · 3 Gold'
    case 'ACCEPT_HELP': return 'Nachbarschaftshilfe annehmen · ohne Baupause'
    case 'SPY': return 'Spion · Pest einschleppen · 8 Gold'
    default: return ''
  }
}

export function measureOrder(action, city) {
  const short = measureShort(action, city)
  if (!short) return undefined
  if (action.type === 'SPY') return short
  return (city?.name || ('Stadt ' + action.city)) + ' · ' + short
}

export function measureEffect(action, city = null) {
  const variant = city?.disease?.variant
  switch (action.type) {
    case 'MEASURE':
      if (action.measure === 'vorsorge') {
        const base = 'Senkt die Leiste um 35 Punkte und schützt 4 eigene Züge vor einem Anstieg.'
        return variant?.id === 'akademie_vorsorge' && variant.ready
          ? base + ' ' + variant.detail : base
      }
      if (action.measure === 'nothilfe') {
        if (variant?.measure === 'nothilfe' && variant.ready)
          return 'Lässt einen Krisenzug entfallen. ' + variant.detail
        return 'Lässt einen Krisenzug entfallen; der laufende Bauauftrag ruht diese Runde.'
      }
      if (action.measure === 'wache')
        return 'Fasst den enttarnten Spion; der laufende Bauauftrag ruht diese Runde.'
      if (action.measure === 'weide')
        return 'Der Weideauslöser entfällt; jede Weide kostet 1 Nahrung und 1 Arbeit.'
      return ''
    case 'HELP':
      return variant?.id === 'satrapenpalast_hilfe' && variant.ready
        ? 'Angebot an ein Nachbarreich; ' + variant.detail
        : 'Angebot an ein Nachbarreich; bei Annahme Nothilfe ohne Baupause für 3 Gold.'
    case 'ACCEPT_HELP': return 'Nimmt Nachbarschaftshilfe an: ein Krisenzug entfällt, kein Bauzug.'
    case 'SPY': return 'Nur im Krieg ab Runde 15, einmal je Reich und Krieg; Handelssperre 5 Runden.'
    default: return ''
  }
}

// Chronik: deutsche Kurztexte aus den maschinenlesbaren Einträgen des
// gefilterten Snapshots (Ausbruch, Erholung, Maßnahmen, Spion, Handelssperre).
export function eventText(event, profiles) {
  if (!event) return ''
  const bar = name => DISEASE_NAMES[name] || name
  const realm = id => profiles?.[id]?.name || id
  switch (event.kind) {
    case 'outbreak': return event.city + ' · ' + bar(event.bar) + ' bricht aus'
    case 'recovery': return event.city + ' · Erholung · drei Züge Ruhe'
    case 'vorsorge': {
      const suffix = event.variant === 'akademie_vorsorge' ? ' (Akademie · 2 Gold)' : ''
      return event.city + ' · Vorsorge ' + bar(event.bar) + ' · ' + event.name + suffix
    }
    case 'nothilfe': {
      if (event.variant === 'nilometer_nothilfe')
        return event.city + ' · Nilometer-Nothilfe (4 Nahrung) · Bau läuft weiter'
      if (event.variant === 'lehrhaus_nothilfe')
        return event.city + ' · Lehrhaus-Nothilfe (1 Gold) · Bau läuft weiter'
      return event.city + ' · Nothilfe · ein Krisenzug entfällt'
    }
    case 'weide':
      return event.city + ' · ' + (event.paused ? 'Weide ruhen lassen' : 'Weide wieder aktiv')
    case 'wache': return event.city + ' · Stadtwache fasst den Spion'
    case 'help': {
      const cost = event.cost ?? 3
      const tag = event.variant === 'satrapenpalast_hilfe' ? 'Satrapenpalast · ' : ''
      return event.city + ' bietet ' + event.target + ' Nachbarschaftshilfe an · ' + tag + cost + ' Gold'
    }
    case 'accept': return event.city + ' nimmt die Nachbarschaftshilfe an · Nothilfe ohne Baupause'
    case 'spy':
      return 'Spion aus ' + realm(event.attacker) + ' in ' + event.city + ' enttarnt · Handelssperre ' +
        event.embargo + ' Runden'
    case 'prevented': return event.city + ' · Vorsorge verhindert den Ausbruch'
    case 'survived': return event.city + ' · eingeschleppte Pest überstanden'
    default: return event.text || ''
  }
}

export const eventLine = (event, profiles) =>
  event ? 'Runde ' + event.round + ' · ' + eventText(event, profiles) : ''

export function chronicle(events, limit = 6, profiles = null) {
  return (Array.isArray(events) ? events : []).slice(-limit)
    .map(event => eventLine(event, profiles)).filter(Boolean)
}
