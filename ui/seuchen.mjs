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
  switch (action.type) {
    case 'MEASURE':
      if (action.measure === 'vorsorge') return 'Vorsorge ' + DISEASE_NAMES[action.bar] + ' · 4 Gold'
      if (action.measure === 'nothilfe') return 'Nothilfe · Krise −1 Zug · Bauzug'
      if (action.measure === 'wache') return 'Stadtwache · Spion fassen · Bauzug'
      if (action.measure === 'weide')
        return city?.disease?.paused ? 'Weide wieder aktivieren' : 'Weide ruhen lassen'
      return MEASURE_NAMES[action.measure] || action.measure
    case 'HELP': return 'Nachbarschaftshilfe anbieten · 3 Gold'
    case 'ACCEPT_HELP': return 'Nachbarschaftshilfe annehmen · 3 Gold'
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

export function measureEffect(action) {
  switch (action.type) {
    case 'MEASURE':
      if (action.measure === 'vorsorge')
        return 'Senkt die Leiste um 35 Punkte und schützt 4 eigene Züge vor einem Anstieg.'
      if (action.measure === 'nothilfe')
        return 'Lässt einen Krisenzug entfallen; der laufende Bauauftrag ruht diese Runde.'
      if (action.measure === 'wache')
        return 'Fasst den enttarnten Spion; der laufende Bauauftrag ruht diese Runde.'
      if (action.measure === 'weide')
        return 'Der Weideauslöser entfällt; jede Weide kostet 1 Nahrung und 1 Arbeit.'
      return ''
    case 'HELP': return 'Angebot an ein Nachbarreich; bei Annahme Nothilfe ohne Baupause für 3 Gold.'
    case 'ACCEPT_HELP': return 'Nimmt Nachbarschaftshilfe an: ein Krisenzug entfällt, kein Bauzug.'
    case 'SPY': return 'Nur im Krieg ab Runde 15, einmal je Reich und Krieg; Handelssperre 5 Runden.'
    default: return ''
  }
}
