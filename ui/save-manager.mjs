export const SAVE_FORMAT = 'meridian-antike-save-v1'
export const AUTOSAVE_STORAGE_KEY = 'antike.autosaves.v1'
export const MANUAL_SAVE_STORAGE_KEY = 'antike.saves.v1'

export function validateSaveBundle(raw) {
  let obj = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw)
    } catch {
      return {ok: false, error: 'Ungültige JSON-Datei.'}
    }
  }
  if (!obj || typeof obj !== 'object') {
    return {ok: false, error: 'Spielstand ist leer oder kein Objekt.'}
  }
  if (obj.format !== SAVE_FORMAT) {
    return {ok: false, error: `Unbekanntes Format (erwartet: ${SAVE_FORMAT}).`}
  }
  const world = obj.world
  if (!world || typeof world !== 'object') {
    return {ok: false, error: 'Weltdaten fehlen im Spielstand.'}
  }
  const required = ['tiles', 'civs', 'cities', 'units', 'round', 'active']
  const missing = required.filter(key => !(key in world))
  if (missing.length) {
    return {ok: false, error: `Fehlende Felder: ${missing.join(', ')}.`}
  }
  if (!Array.isArray(world.tiles) || typeof world.civs !== 'object' || !world.civs) {
    return {ok: false, error: 'Spielstand-Struktur ist beschädigt.'}
  }
  return {ok: true, bundle: obj}
}

export function loadStoredSaves(storage, key) {
  if (!storage || typeof storage.getItem !== 'function') return []
  try {
    const raw = storage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function persistStoredSaves(storage, key, slots) {
  if (!storage || typeof storage.setItem !== 'function') return false
  try {
    storage.setItem(key, JSON.stringify(Array.isArray(slots) ? slots : []))
    return true
  } catch {
    return false
  }
}

export function recordAutosave(slots = [], entry, maxSlots = 5) {
  if (!entry || typeof entry !== 'object') return Array.isArray(slots) ? [...slots] : []
  const gameId = entry.gameId ?? entry.bundle?.game ?? ''
  const round = Number(entry.round ?? entry.bundle?.round ?? 0)
  const filtered = (Array.isArray(slots) ? slots : []).filter(item =>
    !(String(item.gameId ?? item.bundle?.game ?? '') === String(gameId) &&
      Number(item.round ?? item.bundle?.round ?? 0) === round)
  )
  const normalized = {
    id: entry.id || `auto-${gameId || 'game'}-r${round}`,
    label: entry.label || `Auto · Runde ${round}`,
    gameId,
    round,
    savedAt: entry.savedAt || new Date().toISOString(),
    summary: entry.summary || entry.bundle?.summary || {},
    bundle: entry.bundle,
    kind: 'auto',
  }
  return [normalized, ...filtered].slice(0, Math.max(1, maxSlots))
}

export function upsertManualSave(slots = [], entry, maxSlots = 10) {
  if (!entry || typeof entry !== 'object') return Array.isArray(slots) ? [...slots] : []
  const id = entry.id || `slot-${Date.now()}`
  const filtered = (Array.isArray(slots) ? slots : []).filter(item => item.id !== id)
  const normalized = {
    id,
    label: (entry.label || '').trim() || `Speicherstand · Runde ${entry.round ?? entry.bundle?.round ?? 1}`,
    gameId: entry.gameId ?? entry.bundle?.game ?? '',
    round: Number(entry.round ?? entry.bundle?.round ?? 1),
    savedAt: entry.savedAt || new Date().toISOString(),
    summary: entry.summary || entry.bundle?.summary || {},
    bundle: entry.bundle,
    kind: 'manual',
  }
  return [normalized, ...filtered].slice(0, Math.max(1, maxSlots))
}

export function deleteSaveSlot(slots = [], id) {
  return (Array.isArray(slots) ? slots : []).filter(item => item.id !== id)
}
