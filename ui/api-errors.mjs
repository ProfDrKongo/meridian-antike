/**
 * Deterministische Fehlerformatierung für API-, Netzwerk- und Spielstandfehler.
 * Verhindert stille No-Ops und SyntaxError-Abstürze bei Plain-Text-HTTP-Fehlern.
 */

function extractDetail(rawText) {
  const trimmed = String(rawText ?? '').trim()
  if (!trimmed) return ''
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === 'object' && 'detail' in parsed) {
      const detail = parsed.detail
      if (typeof detail === 'string') return detail.trim()
      if (Array.isArray(detail)) {
        return detail
          .map(item => (item && typeof item === 'object' && item.msg ? String(item.msg) : String(item)))
          .join('; ')
          .trim()
      }
      if (detail != null) return JSON.stringify(detail)
    }
    if (typeof parsed === 'string') return parsed.trim()
  } catch {
    // Plain-Text-Antwort (z. B. "Internal Server Error") direkt gekürzt übernehmen.
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 220)
}

export function parseApiErrorResponse(status, rawText = '') {
  const code = Number(status) || 0
  const detail = extractDetail(rawText)
  if (code === 404) {
    return {
      status: code,
      message: detail || 'Spielstand oder Endpunkt nicht gefunden (HTTP 404).',
    }
  }
  if (code === 400 || code === 422) {
    return {
      status: code,
      message: `Anfrage oder Spielstand abgelehnt (HTTP ${code})${detail ? ': ' + detail : '.'}`,
    }
  }
  if (code === 502 || code === 503 || code === 504) {
    return {
      status: code,
      message: `Server ist kurzzeitig nicht erreichbar (HTTP ${code}). Bitte kurz warten und erneut versuchen.`,
    }
  }
  if (code >= 500) {
    return {
      status: code,
      message: `Serverfehler (HTTP ${code})${detail ? ': ' + detail : ' beim Verarbeiten der Anfrage.'}`,
    }
  }
  return {
    status: code,
    message: detail || `Anfrage fehlgeschlagen (HTTP ${code}).`,
  }
}

export function formatNetworkError(error) {
  const name = String(error?.name || '')
  const msg = String(error?.message || '')
  const isNetwork =
    name === 'AbortError' ||
    (error instanceof TypeError && /fetch|network|load failed/i.test(msg)) ||
    /failed to fetch|networkerror|load failed/i.test(msg)
  const out = new Error(
    isNetwork
      ? 'Server momentan nicht erreichbar – bitte lokalen Server oder Verbindung prüfen.'
      : (msg || 'Unbekannter Verbindungsfehler.')
  )
  out.isNetworkError = isNetwork
  return out
}

export function formatSaveLoadError(error) {
  if (error?.isNetworkError) {
    return {
      shouldClearSave: false,
      message: 'Spielstand konnte nicht geladen werden: Server momentan nicht erreichbar. Bitte Verbindung prüfen und neu laden.',
    }
  }
  const detail = String(error?.message || 'unbekannter Fehler').trim()
  return {
    shouldClearSave: true,
    message: `Gespeicherter Spielstand konnte nicht geladen werden (${detail}). Bitte eine neue Partie starten.`,
  }
}

const UNIT_QUEUE_ACTION_TYPES = new Set([
  'MOVE', 'MOVE_STACK', 'ATTACK', 'BUILD', 'FOUND_CITY', 'FORTIFY', 'UNFORTIFY', 'DISBAND',
])

export function isUnitQueueAction(action) {
  return Boolean(action && UNIT_QUEUE_ACTION_TYPES.has(action.type))
}

export function targetsUncommittedCity(actions = [], persistedCityIds = null, plan = []) {
  const list = Array.isArray(actions) ? actions : []
  const cityActions = list.filter(a => a && a.city !== undefined && a.city !== null && String(a.city) !== '')
  if (!cityActions.length) return false
  if (persistedCityIds && persistedCityIds.size > 0) {
    return cityActions.some(a => !persistedCityIds.has(String(a.city)))
  }
  return Array.isArray(plan) && plan.some(a => a && (a.type === 'FOUND_CITY' || a.type === 'ATTACK'))
}

export function reconcileDraftPlan(plan = [], {
  prevTurnKey = null,
  nextTurnKey = null,
  isOwnLiveTurn = true,
  conflictStatus = 0,
} = {}) {
  const list = Array.isArray(plan) ? plan : []
  if (conflictStatus === 409) {
    return {plan: [], dropped: list.length > 0, reason: 'conflict_409'}
  }
  if (!isOwnLiveTurn) {
    return {plan: [], dropped: list.length > 0, reason: 'foreign_turn'}
  }
  if (prevTurnKey && nextTurnKey && prevTurnKey !== nextTurnKey) {
    return {plan: [], dropped: list.length > 0, reason: 'round_cycle'}
  }
  return {plan: list, dropped: false, reason: null}
}
