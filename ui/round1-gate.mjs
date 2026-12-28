/**
 * Runde-1-Pflicht für Meridian · Antike (reiner Client-Zustand).
 *
 * Garantien:
 * 1. Deterministisch je Partie (`game`): Die Flags liegen nur im Client
 *    (localStorage) und verändern weder Engine-Zustand noch `audit.verify()`.
 * 2. Pflicht aktiv nur in Runde 1 eines menschlichen Live-Zugs, wenn eine
 *    eigene Stadt existiert; maßgeblich ist die erste eigene Stadt
 *    (kleinste numerische Stadt-ID).
 * 3. Alte Spielstände ohne Flags fallen sauber auf "nicht geöffnet" zurück;
 *    ab Runde 2, ohne eigene Stadt oder außerhalb des eigenen Zugs bleibt der
 *    Zugabschluss frei.
 * 4. Keine Eingabe wird mutiert; nur echtes Öffnen eines Menüs setzt ein Flag.
 */

export const ROUND1_MENUS = Object.freeze(['city', 'tech'])

export const ROUND1_MENU_LABELS = Object.freeze({
  city: 'Baumenü der ersten Stadt',
  tech: 'Wissenschaftsmenü',
})

export const ROUND1_GATE_MESSAGES = Object.freeze({
  both: 'Runde 1: Baumenü der ersten Stadt und Wissenschaftsmenü öffnen.',
  city: 'Runde 1: Baumenü der ersten Stadt öffnen.',
  tech: 'Runde 1: Wissenschaftsmenü öffnen.',
})

export function compareCityIds(a, b) {
  return String(a).localeCompare(String(b), undefined, {numeric: true})
}

export function firstOwnCityId(cities, player) {
  if (!cities || typeof cities !== 'object' || !player) return null
  const ids = Object.keys(cities).filter(id => cities[id]?.c === player)
  if (!ids.length) return null
  return ids.sort(compareCityIds)[0]
}

export function createRound1Gate() {
  return {cityBuildMenu: false, techMenu: false}
}

export function normalizeRound1Gate(saved, game) {
  if (!saved || typeof saved !== 'object' || !game || saved.game !== game) {
    return createRound1Gate()
  }
  return {
    cityBuildMenu: saved.cityBuildMenu === true,
    techMenu: saved.techMenu === true,
  }
}

export function markRound1MenuOpened(gate, menu) {
  const next = {
    ...(gate && typeof gate === 'object' ? gate : {}),
    cityBuildMenu: gate?.cityBuildMenu === true,
    techMenu: gate?.techMenu === true,
  }
  if (menu === 'city') next.cityBuildMenu = true
  else if (menu === 'tech') next.techMenu = true
  return next
}

export function round1GateMessage(missing = []) {
  const city = missing.includes('city')
  const tech = missing.includes('tech')
  if (city && tech) return ROUND1_GATE_MESSAGES.both
  if (city) return ROUND1_GATE_MESSAGES.city
  if (tech) return ROUND1_GATE_MESSAGES.tech
  return ''
}

export function round1GateStatus({
  gate,
  round,
  mode,
  player,
  active,
  cities,
  atLiveTurn = false,
} = {}) {
  const cityBuildMenu = gate?.cityBuildMenu === true
  const techMenu = gate?.techMenu === true
  const inactive = (cityId = null) => ({
    active: false,
    cityId,
    cityBuildMenu,
    techMenu,
    missing: [],
    complete: true,
    message: '',
    blocked: false,
  })
  if (mode !== 'human' || !atLiveTurn || active !== player) return inactive()
  if (Number(round) !== 1) return inactive()
  const cityId = firstOwnCityId(cities, player)
  if (!cityId) return inactive()
  const missing = ROUND1_MENUS.filter(menu => !(menu === 'city' ? cityBuildMenu : techMenu))
  const complete = missing.length === 0
  return {
    active: true,
    cityId,
    cityBuildMenu,
    techMenu,
    missing,
    complete,
    message: complete ? '' : round1GateMessage(missing),
    blocked: !complete,
  }
}
