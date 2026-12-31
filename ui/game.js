import {endMessage, victoryLines} from './victory.mjs?v=2'
import {createCouncil, SCIENCE} from './advisor-council.mjs?v=council10'
import {
  formatNetworkError,
  formatSaveLoadError,
  isUnitQueueAction,
  parseApiErrorResponse,
  reconcileDraftPlan,
  targetsUncommittedCity,
} from './api-errors.mjs?v=err3'
import {
  activeResearchChain,
  describeTechDetails,
  planResearchPath,
  removeQueuedTechAction,
  requiresFirstResearch,
  researchLayout, techLabel,
  techArtwork,
  techIcon,
  techStatus,
} from './research-tree.mjs?v=science5'
import {routeIndex, routeContactKey, routeBorderOpen, adjacentCells, extendPath, findPath, hexStepByNumpad, numpadCommand, selectPathMove} from './unit-routes.mjs?v=routes4'
import {productionQueue} from './city-menus.mjs?v=citymenu2'
import {
  advanceTurnUnitCycle,
  createUnitCycleState,
  describeUnitVisualState,
  endTurnButtonState,
  isUnitOpenForManualControl,
  nextOpenUnit,
  unitTabDirection,
  openManualUnits,
  primaryTurnButtonState,
  skipSelectedUnit,
} from './unit-cycle.mjs?v=tab3'
import {
  createRound1Gate,
  markRound1MenuOpened,
  normalizeRound1Gate,
  round1GateStatus,
} from './round1-gate.mjs?v=gate1'
import {
  adjacentCityId,
  buildCityViewModel,
  buildingBlockReasons,
  buildProductionProgressGrid,
  canManageOwnCity,
  computeScrollOverflowState,
  describeDeficitStatus,
  explainCityFoodAndGrowth,
  formatCityHeaderData,
  formatSectorTooltip,
  formatYieldSymbols,
  layoutCitySceneOverlays,
  ownCityIds,
  renderCityDioramaSvg,
  requiresFirstCityProduction,
  resolveQuickBuildPlan,
  WATER_UNITS,
} from './city-view.mjs?v=civ9'
import {
  estimateCombatPreview,
  extractMapFeedback,
  summarizeAiTurn,
} from './combat-feedback.mjs?v=combat4'
import {
  MAX_STACK_MOVE,
  buildStackFortifyActions,
  buildStackMoveAction,
  commonMoveTargets,
  pruneStack,
  tileOrders,
  toggleStackUnit,
  navalCargoState,
  navalCommands,
} from './unit-stack.mjs?v=stack4'

import {
  detectNewlyBuiltWonders,
  getWonderShowcase,
  wonderFallbackSvg,
} from './wonder-showcase.mjs?v=wonder1'
import {
  computeEndgameScore,
  renderEndgameGraphSvg,
  renderReplayMiniMap,
} from './endgame-replay.mjs?v=replay2'
import {
  AUTOSAVE_STORAGE_KEY,
  MANUAL_SAVE_STORAGE_KEY,
  deleteSaveSlot,
  loadStoredSaves,
  persistStoredSaves,
  recordAutosave,
  upsertManualSave,
  validateSaveBundle,
} from './save-manager.mjs?v=save1'
import {formatMapBadge} from './map-config.mjs?v=mapcfg3'
import {createMapSelector} from './map-selector.mjs?v=mapsel3'
import {
  buildProjectInfoModel,
  resolveBuildingAsset,
  resolveProjectInfoBuildAction,
} from './project-info.mjs?v=info5'
import {renderBuildRecommendations} from './city-recommendations.mjs?v=3'
import {visibleCityFields} from './city-banner.mjs?v=civ6'
import {createWorld} from './world.js?v=maps14'
import {terrainColors, terrainLabel, terrainLegend, terrainNotes} from './terrain-info.mjs?v=terrain3'
import {showCourt, showHighCity, highOrder, monumentIcon, formatVictoryRules} from './high-cultures.mjs?v=polish6'
import {appendRelations} from './relation-panel.mjs?v=relations1'
import {diseaseState, diseaseSummaryLine, phaseText, riskText, healthAdvice} from './seuchen.mjs?v=seuchen4'
import {workerEffect, resources, resourceName, terms, partnerDeals, tradeLinks} from './resources.mjs?v=marine2'

let world, latestMap
function drawWorld(host, data){
  latestMap=data
  function restore(error){
    console.warn('3D-Karte wechselt auf CPU',error)
    world?.dispose()
    world=createWorld(host,err=>{throw err},true)
    world.draw(latestMap)
  }
  if(!world){
    try {world=createWorld(host,restore)}
    catch(error){restore(error);return}
  }
  world.draw(data)
}

const $ = id => document.getElementById(id)
const write = (id, value) => { $(id).textContent = value }
const colors = {A: '#ffe099', B: '#ff9284', C: '#79e0ff', D: '#a79eff', E: '#86c9bd', X: '#c8a878'}
const leaderPortraits = {
  A: '/assets/images/pharao-memphis.webp',
  B: '/assets/images/schah-susa.webp',
  C: '/assets/images/han-kaiser-chang-an.webp',
  D: '/assets/images/koenig-salomo-jerusalem.webp',
  E: '/assets/images/maya/pakal.webp',
}
const diplomacy = {
  WAR: 'Krieg erklären', TRADE: 'Handel anbieten', PEACE: 'Frieden anbieten', REJECT: 'Angebot ablehnen',
  GREET: 'Begrüßen', GIFT: 'Geschenk überreichen (3 Gold)', OPEN_BORDERS: 'Offene Grenzen',
  TRADE_PACT: 'Handelsabkommen (+3 Gold)', MAKE_PEACE: 'Frieden schließen',
  DECLARE_WAR: 'Krieg erklären', FLATTER: 'Schmeicheln', INSULT: 'Beleidigen',
  DEMAND_TRIBUTE: 'Tribut fordern',
}
const unitMaxHp = kind => (kind === 'Bauarbeiter' || kind === 'Han-Pionier') ? 6 : (kind === 'Makkabäer' || kind === 'Holkan') ? 9 : kind === 'Unsterbliche' ? 10 : 8
const improvements = {
  PASTURE: {name:'Viehweide', bonus:'+1 Nahrung, +1 Arbeit', icon:'🐑'},
  PEARL_DIVER: {name:'Perlenfischerei', bonus:'+2 Gold', icon:'🦪'},
  SALT_WORKS: {name:'Saline', bonus:'+2 Gold', icon:'◈'},
  FISHERY: {name:'Fischerei', bonus:'+2 Nahrung', icon:'🐟'},
  ORCHARD: {name:'Obstgarten', bonus:'+1 Nahrung, +1 Gold', icon:'🌳'},
  WORKS: {name:'Rohstoffbetrieb', bonus:'+1 Arbeit, +1 Gold', icon:'⚒'},
  FARM: {name:'Bauernhof', bonus:'+1 Nahrung, +1 Arbeit', icon:'🌾', key:'H'},
  MINE: {name:'Bergwerk', bonus:'+1 Arbeit, +1 Gold', icon:'⛏', key:'M'},
  ROAD: {name:'Straße', bonus:'+1 Gold (+1 im Netz), 2 Felder Bewegung', icon:'▤', key:'R'},
  IRRIGATION: {name:'Bewässerung', bonus:'+2 Nahrung (an Süßwasser)', icon:'💧', key:'I'},
  QUARRY: {name:'Steinbruch', bonus:'Stein/Marmor +2 Arbeit · Salzpfanne +1 Arbeit, +1 Gold', icon:'🪨', key:'Q'},
  LUMBER_CAMP: {name:'Holzfäller-Lager', bonus:'+2 Arbeit (Forst)', icon:'🪵', key:'L'},
  TRADING_POST: {name:'Handelsposten', bonus:'+2 Gold', icon:'🏪', key:'P'},
  DRAIN_MARSH: {name:'Trockenlegung', bonus:'Wandelt Salzpfanne in Aue um', icon:'🌿', key:'T'},
  CLEAR_FOREST: {name:'Rodung', bonus:'+6 Arbeit an nächste Stadt, wird Aue', icon:'🪓', key:'C'},
  REPAIR: {name:'Reparatur', bonus:'Stellt geplünderte Anlage/Straße wieder her', icon:'🔧', key:'E'},
}
const cityMaxHp = realm => ({A: 14, B: 10, C: 12, D: 13}[realm] || 12)
let planStartUnits = {}
let state, head = 0, plan = [], planTurnKey = null, lastObservedTurnKey = null
let busy = false, manageBusy = false, queuedAdminRequest = null, resyncBusy = false, auto = false, autoBlocked = false, selected = null
let unitRoutes = {}, routeDispatchQueued = false, routeBatchBlocked = false
let cityMenuTrackingGame = null, openProduction = [], cityMenuNotice = ''
let pendingCityMenus = [], cityMenuScheduled = false, cityMenuId = null
let cityMenuWasQueued = false, cityMenuClosingId = null
let diplomacyTrackingGame = null, seenDiplomacyEvents = new Set()
let diplomacyChats = new Map(), diplomacySuggestions = new Map()
let activeDiplomacyCiv = null, activeDiplomacyEvent = null
let closingDiplomacyEventId = null, diplomacyChatBusy = false, diplomacyEventScheduled = false
let wonderTrackingGame = null, seenWondersBuilt = {}, pendingWonderPopups = [], prevOwnBuildByCity = {}
let activeWonderPopup = null, wonderLocateCell = null, wonderPopupScheduled = false
const unitCycle = createUnitCycleState()
let pendingSoftFocus = false
let pendingMapFeedback = [], feedbackSeq = 0, aiTurnDigest = []
let unitStack = []
const ROUTE_STORAGE_KEY = 'antike.unit-routes'
const DIPLOMACY_SEEN_STORAGE_KEY = 'antike.diplomacy-seen'
const ROUND1_GATE_STORAGE_KEY = 'antike.round1-gate'
let round1Gate = {game: null, ...createRound1Gate()}
let loadedFromSave = false

const ADMIN_ACTION_TYPES = new Set(['PRODUCE', 'QUEUE', 'PRIORITY', 'CANCEL', 'RESEARCH', 'RESEARCH_TARGET', 'SPECIALIST'])
const human = () => Boolean(state && state.mode === 'human' && state.active === state.player)
const isForeignTurn = () => Boolean(
  state && state.mode === 'human' && state.active !== state.player && !state.winner && state.n === head
)
const canManageOwnRealm = () => Boolean(
  state && state.mode === 'human' && !state.winner && state.n === head && state.v && (human() || isForeignTurn())
)
const shouldAutoKi = () => Boolean(
  state && !busy && !autoBlocked && state.mode === 'human' && $('autoki')?.checked &&
  state.active !== state.player && !state.winner && state.n === head
)
const viewer = () => state.mode === 'arena' ? state.active : state.player
const economy = () => state.v.economy || state.v.civs?.[viewer()]
const atLiveTurn = () => human() && head === state.n && !state.winner
const options = () => atLiveTurn() ? state.v.options || [] : []
const adminOptions = () => {
  if (!canManageOwnRealm()) return []
  const serverAdmin = Array.isArray(state.v.adminOptions) ? state.v.adminOptions : []
  if (!atLiveTurn()) return serverAdmin
  const base = options()
  if (!serverAdmin.length) return base
  const seen = new Set(base.map(a => JSON.stringify(a)))
  const merged = [...base]
  for (const a of serverAdmin) {
    const key = JSON.stringify(a)
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(a)
    }
  }
  return merged
}
const leaderNamesFallback = {A: 'Echnaton', B: 'Xerxes', C: 'Sunzi', D: 'Salomon', E: 'K’inich Janaab’ Pakal'}
const profileName = realm => realm === 'X' ? 'Barbaren' : state.profiles[realm]?.name || realm
const leaderName = realm => realm === 'X' ? 'Barbaren' : (state?.profiles?.[realm]?.leader || leaderNamesFallback[realm] || profileName(realm))
const rulerLabel = realm => realm === 'X' ? 'Barbaren' : leaderName(realm) + ' · ' + profileName(realm)

function hasOpenModal() {
  return Boolean(
    $('modal')?.open || $('city-menu')?.open || $('diplomacy-modal')?.open ||
    $('finance-menu')?.open || $('science-menu')?.open || $('wonder-modal')?.open ||
    $('project-info-modal')?.open ||
    $('endgame-modal')?.open || $('save-load-modal')?.open || $('hotkeys-modal')?.open ||
    ($('start-screen') && !$('start-screen').hidden)
  )
}

function hasActiveUnitRoute(unitId) {
  const route = unitRoutes[unitId]
  return Boolean(route && !route.paused)
}

function isFreeManualUnit(unitId, unit = state?.v?.units?.[unitId]) {
  if (!state || !atLiveTurn()) return false
  return isUnitOpenForManualControl({
    unitId,
    unit,
    player: state.player,
    options: options(),
    skippedUnits: unitCycle.skippedUnits,
    actedUnits: unitCycle.actedUnits,
    unitRoutes,
    planFull: plan.length >= 8,
  })
}

function freeManualUnits() {
  if (!state || !atLiveTurn()) return []
  return openManualUnits({
    units: state.v.units || {},
    player: state.player,
    options: options(),
    skippedUnits: unitCycle.skippedUnits,
    actedUnits: unitCycle.actedUnits,
    unitRoutes,
    planFull: plan.length >= 8,
  })
}

function selectUnitById(unitId, softFocus = true) {
  const unit = state?.v?.units?.[unitId]
  if (!unit) return false
  selected = unit.p
  unitCycle.selectedUnitId = unitId
  if (softFocus) pendingSoftFocus = true
  return true
}

function focusNextOpenUnit(direction = 1, center = false) {
  if (!state || !atLiveTurn() || busy) return false
  const open = freeManualUnits()
  const picked = nextOpenUnit(open, unitCycle.selectedUnitId, direction)
  if (!picked) return false
  if (center) unitStack = []
  selectUnitById(picked[0], !center)
  render(center)
  if (center) $('map').scrollIntoView({block: 'nearest'})
  return true
}

function handlePrimaryTurnAction() {
  if (!state || busy || auto) return
  const cityReq = firstCityProductionRequired()
  if (cityReq.required) {
    openCityMenu(cityReq.cityId, true)
    write('msg', cityReq.reason)
    window.sfx?.play('deny')
    return
  }
  if (atLiveTurn() && freeManualUnits().length > 0) {
    focusNextOpenUnit()
    return
  }
  step()
}

function handleEndTurnNow() {
  if (!state || busy || auto || !atLiveTurn()) return
  const cityReq = firstCityProductionRequired()
  if (cityReq.required) {
    openCityMenu(cityReq.cityId, true)
    write('msg', cityReq.reason)
    window.sfx?.play('deny')
    return
  }
  const openCount = freeManualUnits().length
  if (openCount > 0) {
    write('msg', openCount + (openCount === 1 ? ' offene Einheit' : ' offene Einheiten') + ' übersprungen – Runde wird beendet …')
  }
  step({manualEndTurn: true})
}

function skipUnit(unitId) {
  if (!unitId || !state?.v?.units?.[unitId]) return
  unitCycle.skippedUnits.add(unitId)
  unitCycle.pendingAutoAdvanceFrom = unitId
  write('msg', unitId + ' für diese Runde übersprungen.')
  render()
}

// Leertaste: gewählte offene Einheit für die Runde überspringen und zur nächsten
// offenen Einheit springen; bleibt keine offen, greift die Logik des primären
// Runden-Buttons (Zug beenden).
function skipSelectedUnitBySpace() {
  if (!state || busy || !atLiveTurn() || selected === null) return false
  const outcome = skipSelectedUnit(unitCycle, {
    units: state.v.units || {},
    player: state.player,
    options: options(),
    unitRoutes,
    selected,
    planFull: plan.length >= 8,
  })
  if (!outcome) return false
  skipUnit(outcome.skipped)
  // Keine offene Einheit mehr: der primäre Runden-Button übernimmt (Zug beenden).
  if (outcome.endTurn) handlePrimaryTurnAction()
  return true
}

// Runde-1-Pflicht: Das Baumenü der ersten eigenen Stadt und das
// Wissenschaftsmenü müssen in Runde 1 geöffnet werden, bevor der Zug endet.
// Die Flags leben nur im Client (localStorage) und je Partie getrennt; die
// Engine und audit.verify() bleiben unberührt.
function ensureRound1Gate() {
  if (!state || round1Gate.game === state.game) return
  let saved = null
  try {
    const raw = localStorage.getItem(ROUND1_GATE_STORAGE_KEY)
    saved = raw ? JSON.parse(raw) : null
  } catch (error) {
    write('msg', 'Runde-1-Pflicht konnte nicht gelesen werden: ' + error.message)
  }
  round1Gate = {game: state.game, ...normalizeRound1Gate(saved, state.game)}
}

function saveRound1Gate() {
  if (!state?.game) return
  try {
    localStorage.setItem(ROUND1_GATE_STORAGE_KEY, JSON.stringify({
      game: state.game,
      ...normalizeRound1Gate(round1Gate, state.game),
    }))
  } catch (error) {
    write('msg', 'Runde-1-Pflicht konnte nicht gespeichert werden: ' + error.message)
  }
}

function firstCityProductionRequired() {
  if (!state) return {required: false, cityId: null, reason: ''}
  return requiresFirstCityProduction({
    round: state.round,
    mode: state.mode,
    player: state.player,
    active: state.active,
    cities: state.v?.cities || {},
    atLiveTurn: atLiveTurn(),
    options: options(),
    winner: state.winner,
    isLoadedSave: loadedFromSave,
  })
}

function round1GateState() {
  if (!state) return round1GateStatus({})
  ensureRound1Gate()
  const cityReq = firstCityProductionRequired()
  return round1GateStatus({
    // Der aktuelle Spielplan hat Vorrang vor gespeicherten Menübesuchen.
    gate: {
      ...round1Gate,
      cityBuildMenu: cityReq.required ? false : (round1Gate.cityBuildMenu || Boolean(state.v?.cities?.[firstOwnCityIdFromState()]?.build)),
      techMenu: !firstResearchRequired(),
    },
    round: state.round,
    mode: state.mode,
    player: state.player,
    active: state.active,
    cities: state.v?.cities || {},
    atLiveTurn: atLiveTurn(),
  })
}

function firstOwnCityIdFromState() {
  return ownCityIds(state?.v?.cities || {}, state?.player)[0] || null
}

function recordRound1MenuOpened(menu) {
  if (!state) return
  const before = round1GateState()
  if (!before.active) return
  const next = markRound1MenuOpened(round1Gate, menu)
  if (next.cityBuildMenu === round1Gate.cityBuildMenu && next.techMenu === round1Gate.techMenu) return
  round1Gate = next
  saveRound1Gate()
  const after = round1GateState()
  if ($('msg').textContent === before.message) write('msg', after.complete ? '' : after.message)
  renderRound1Hint()
  controls()
}

function round1GateBlocksTurnEnd() {
  const status = round1GateState()
  if (!status.active || status.complete) return false
  write('msg', status.message)
  window.sfx?.play('deny')
  renderRound1Hint()
  $('round1-hint')?.querySelector('button')?.focus()
  return true
}

function renderRound1Hint() {
  const hint = $('round1-hint')
  if (!hint) return
  const status = round1GateState()
  hint.replaceChildren()
  hint.hidden = !status.active || status.complete
  if (hint.hidden) return
  add(hint, 'strong', 'Runde 1 · Pflicht vor dem Zugende')
  add(hint, 'p', status.message)
  const row = add(hint, 'div', undefined, 'action-row')
  if (status.missing.includes('city')) {
    const button = add(row, 'button', 'Baumenü der ersten Stadt öffnen')
    button.type = 'button'
    button.onclick = () => openCityMenu(status.cityId, true)
  }
  if (status.missing.includes('tech')) {
    const button = add(row, 'button', 'Forschung unter Berater öffnen (F6)')
    button.type = 'button'
    button.onclick = openScienceMenu
  }
}

function syncAutoUnitSelection() {
  if (!state) return
  const outcome = advanceTurnUnitCycle(unitCycle, {
    game: state.game,
    round: state.round,
    active: state.active,
    player: state.player,
    atLiveTurn: atLiveTurn(),
    busy,
    modalOpen: hasOpenModal(),
    units: state.v.units || {},
    options: options(),
    unitRoutes,
    selected,
    planFull: plan.length >= 8,
  })
  selected = outcome.selected
  if (outcome.focus) pendingSoftFocus = true
}

function flushPendingAutoSelection() {
  if (!state || !atLiveTurn() || busy || hasOpenModal()) return
  if (!unitCycle.pendingAutoSelect && !unitCycle.pendingAutoAdvanceFrom) return
  render()
}

function routeGrid() {
  return state.grid || {width: state.v.width || 9, height: state.v.height || state.v.width || 9, layout: 'square'}
}

function hasEstuary(p) {
  return Number.isInteger(p) && [p, ...adjacentCells(routeGrid(), p)].some(q => state.v.delta?.includes(q))
}

function routeCanEnter(unitId, cell) {
  const unit = state.v.units?.[unitId]
  if (!unit || unit.loaded_in) return false
  if (cell === unit.p) return true
  if (!routeBorderOpen(state.v, unit, cell, WATER_UNITS.has(unit.k))) return false
  const tileKindMap = routeIndex(state.v).terrain
  const terrain = tileKindMap.get(cell)
  if (WATER_UNITS.has(unit.k)) {
    if (terrain === 'Meer' && !unit.ocean_capable && !state.v.coast?.includes(cell)) return false
    const isWater = terrain === 'Meer' || terrain === 'Fluss'
    if (!isWater) {
      const ownCity = Object.values(state.v.cities || {}).find(item => item.p === cell && item.c === unit.c)
      const allied = state.v.visibleEnemies?.some(([id, realm, p]) =>
        p === cell && id.startsWith('cities:') && diplomacyRecord(realm)?.open_borders && !diplomacyRecord(realm)?.war)
      if (!ownCity && !allied) return false
      const adjWater = adjacentCells(routeGrid(), cell).some(q => {
        const qt = tileKindMap.get(q)
        return qt === 'Meer' || qt === 'Fluss'
      })
      if (!adjWater) return false
    }
  } else if (terrain === 'Meer' || terrain === 'Gebirge') {
    return false
  }
  for (const [id, other] of Object.entries(state.v.units || {})) {
    if (id !== unitId && !other.loaded_in && other.p === cell && other.c !== unit.c) return false
  }
  const city = Object.values(state.v.cities || {}).find(item => item.p === cell)
  return !city || city.c === unit.c
}

function saveUnitRoutes() {
  try {
    localStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify({game: state?.game, routes: unitRoutes}))
  } catch (error) {
    write('msg', 'Einheitenrouten konnten nicht gespeichert werden: ' + error.message)
  }
}

function loadUnitRoutes(game, reset = false) {
  unitRoutes = {}
  if (!reset) {
    try {
      const raw = localStorage.getItem(ROUTE_STORAGE_KEY)
      const saved = raw ? JSON.parse(raw) : null
      if (saved?.game === game && saved.routes && typeof saved.routes === 'object') {
        unitRoutes = Object.fromEntries(Object.entries(saved.routes).filter(([, route]) =>
          Array.isArray(route.path) && route.path.every(Number.isInteger) &&
          Number.isInteger(route.target) && route.path.at(-1) === route.target
        ))
      }
    } catch (error) {
      write('msg', 'Gespeicherte Einheitenrouten konnten nicht gelesen werden: ' + error.message)
    }
  }
  saveUnitRoutes()
}

function routePathValid(unitId, path) {
  if (!Array.isArray(path) || path.length < 2) return false
  const grid = routeGrid()
  return path[0] === state.v.units?.[unitId]?.p && path.every((cell, index) =>
    index === 0 || (adjacentCells(grid, path[index - 1]).includes(cell) && routeCanEnter(unitId, cell))
  )
}

function reconcileUnitRoutes() {
  if (!state || !Object.keys(unitRoutes).length) return
  if (plan.length) {
    for (const [unitId, route] of Object.entries(unitRoutes)) {
      const unit = state.v.units?.[unitId]
      if (unit && Number.isInteger(route.lastPosition) && selected === route.lastPosition) {
        selected = unit.p
      }
      if (unit) route.lastPosition = unit.p
    }
    return
  }
  let changed = false
  for (const unitId of Object.keys(unitRoutes).sort()) {
    const route = unitRoutes[unitId]
    const unit = state.v.units?.[unitId]
    if (!unit || unit.loaded_in || unit.c !== state.player) {
      delete unitRoutes[unitId]
      changed = true
      continue
    }
    if (unit.p === route.target) {
      delete unitRoutes[unitId]
      changed = true
      continue
    }
    if (Number.isInteger(route.lastPosition) && selected === route.lastPosition) selected = unit.p
    if (route.lastPosition !== unit.p) changed = true
    route.lastPosition = unit.p
    const contact = routeContact(unitId)
    if (route.paused || (contact && contact !== route.acknowledgedContact)) continue
    const offset = route.path.indexOf(unit.p)
    const remaining = offset >= 0 ? route.path.slice(offset) : null
    if (!routePathValid(unitId, remaining)) {
      const replacement = findPath(routeGrid(), unit.p, route.target, cell => routeCanEnter(unitId, cell))
      if (!replacement) {
        delete unitRoutes[unitId]
        changed = true
        write('msg', 'Route von ' + unitId + ' abgebrochen: Der Weg ist blockiert.')
        continue
      }
      route.path = replacement
      changed = true
    } else if (remaining.length !== route.path.length) {
      route.path = remaining
      changed = true
    }
  }
  if (changed) saveUnitRoutes()
}

function routeOverlays() {
  return Object.entries(unitRoutes).filter(([unitId]) => state.v.units?.[unitId]).map(([unitId, route]) => ({
    unitId,
    cells: route.path.includes(state.v.units?.[unitId]?.p)
      ? route.path.slice(route.path.indexOf(state.v.units[unitId].p))
      : route.path,
    color: colors[state.v.units?.[unitId]?.c || state.player],
    paused: Boolean(route.paused),
  }))
}

function cancelUnitRoute(unitId) {
  if (!unitRoutes[unitId]) return
  delete unitRoutes[unitId]
  saveUnitRoutes()
  write('msg', 'Route für ' + unitId + ' abgebrochen.')
  showMap()
  showOrders()
  controls()
}

function resumeUnitRoute(unitId) {
  const route = unitRoutes[unitId]
  if (!route) return
  route.paused = false
  route.acknowledgedContact = routeContact(unitId)
  delete route.pauseReason
  routeBatchBlocked = false
  saveUnitRoutes()
  write('msg', 'Route für ' + unitId + ' wird fortgesetzt.')
  scheduleUnitRoutes()
  showMap()
  showOrders()
  controls()
}

function setUnitRoute(unitId, path, invalid = false) {
  const unit = state.v.units?.[unitId]
  if (!human() || !atLiveTurn() || !unit || path.length < 2) return false

  const destination = path[path.length - 1]
  const direct = options().find(action =>
    action.unit === unitId && (action.type === 'MOVE' || action.type === 'ATTACK') &&
    resolveTargetCell(action) === destination
  )
  if (direct && (direct.type === 'ATTACK' || path.length === 2)) return false
  if (invalid) {
    write('msg', 'Route abgebrochen: Das gezogene Zielfeld ist nicht erreichbar.')
    return true
  }
  const route = routePathValid(unitId, path)
    ? path
    : findPath(routeGrid(), unit.p, destination, cell => routeCanEnter(unitId, cell))
  if (!route) {
    write('msg', 'Für diese Einheit gibt es keinen freien Weg zum Zielfeld.')
    return true
  }
  unitRoutes[unitId] = {path: route, target: destination, lastPosition: unit.p, paused: false}
  routeBatchBlocked = false
  unitCycle.pendingAutoAdvanceFrom = unitId
  selected = unit.p
  saveUnitRoutes()
  write('msg', 'Route nach Feld ' + destination + ' geplant.')
  render()
  scheduleUnitRoutes()
  return true
}

function extendUnitRoute(unitId, path, destination) {
  return extendPath(routeGrid(), path, destination, cell => routeCanEnter(unitId, cell))
}

function routeContact(unitId) {
  const unit = state.v.units?.[unitId]
  return unit && routeContactKey(state.v, routeGrid(), unit, currentTurnKey())
}

const currentTurnKey = (s = state) => s ? [s.game, s.round, s.active].join(':') : null

function syncDraftPlanWithState(conflictStatus = 0) {
  const nextKey = currentTurnKey()
  const res = reconcileDraftPlan(plan, {
    prevTurnKey: planTurnKey,
    nextTurnKey: nextKey,
    isOwnLiveTurn: atLiveTurn(),
    conflictStatus,
  })
  if (res.dropped) {
    plan = []
    planTurnKey = null
    planStartUnits = {}
  }
  if (nextKey !== lastObservedTurnKey) {
    lastObservedTurnKey = nextKey
    routeBatchBlocked = false
  }
  return res
}

let persistedCityIds = new Set()

function syncPersistedCityIds(frame) {
  const owner = frame?.player ?? frame?.active
  const entries = Object.entries(frame?.v?.cities || {})
  persistedCityIds = new Set(
    entries
      .filter(([, city]) => !owner || !city || city.c === owner)
      .map(([id]) => String(id))
  )
}

async function resyncLatestFrame(notice = '') {
  if (!state?.game || resyncBusy) return
  resyncBusy = true
  try {
    const fresh = await api('frame?game=' + state.game)
    state = fresh
    syncPersistedCityIds(fresh)
    head = fresh.n
    plan = []
    planTurnKey = null
    planStartUnits = {}
    routeBatchBlocked = true
    if (notice) {
      $('msg')?.classList.remove('is-error')
      write('msg', notice)
    }
    render()
  } catch {
    // Keep existing UI state if resync itself cannot reach the server.
  } finally {
    resyncBusy = false
  }
}

function scheduleUnitRoutes() {
  if (routeDispatchQueued || routeBatchBlocked || busy || hasOpenModal() || !human() || !atLiveTurn() || plan.length >= 8) return
  routeDispatchQueued = true
  queueMicrotask(() => {
    routeDispatchQueued = false
    dispatchUnitRoutes()
  })
}

function dispatchUnitRoutes() {
  if (firstResearchRequired() || hasOpenModal()) return
  if (routeBatchBlocked || busy || !human() || !atLiveTurn() || plan.length >= 8) return
  const actions = []
  const reservedTargets = new Set(plan.filter(action => action.type === 'MOVE').map(action => action.to))
  let changed = false
  for (const unitId of Object.keys(unitRoutes).sort()) {
    if (plan.length + actions.length >= 8) break
    const route = unitRoutes[unitId]
    const unit = state.v.units?.[unitId]
    if (!unit || route.paused) continue
    const contact = routeContact(unitId)
    if (contact && contact !== route.acknowledgedContact) {
      route.paused = true
      route.pauseReason = 'contact'
      route.lastPosition = unit.p
      selected = unit.p
      write('msg', 'Route pausiert: Feindkontakt bei ' + unitId + '. Einheit manuell steuern oder Route fortsetzen.')
      changed = true
      continue
    }
    if (unit.used) continue
    const legalMoves = options().filter(action => action.type === 'MOVE' && action.unit === unitId)
    if (!legalMoves.length) {
      delete unitRoutes[unitId]
      write('msg', 'Route für ' + unitId + ' abgebrochen: Kein legaler nächster Zug.')
      changed = true
      continue
    }
    const selectedMove = selectPathMove(
      unitId,
      route.path,
      legalMoves,
      start => findPath(routeGrid(), start, route.target, cell => routeCanEnter(unitId, cell))
    )
    if (!selectedMove) {
      delete unitRoutes[unitId]
      write('msg', 'Route für ' + unitId + ' abgebrochen: Der Weg ist blockiert.')
      changed = true
      continue
    }
    if (reservedTargets.has(selectedMove.action.to)) continue
    delete route.acknowledgedContact
    route.path = selectedMove.path
    route.lastPosition = unit.p
    reservedTargets.add(selectedMove.action.to)
    actions.push(selectedMove.action)
    changed = true
  }
  if (changed) saveUnitRoutes()
  if (actions.length) preview([...plan, ...actions], true)
  else if (changed) render()
}
const cost = ([work]) => work + ' Arbeit'
const yields = values => values.map((value, i) => value + ' ' + ['Nahrung', 'Arbeit', 'Gold', 'Wissen'][i]).join(' · ')
const prereq = names => names.length ? ' · Voraussetzung ' + names.join(', ') : ''
const musicTracks = {
  echoes: 'Ancient Echoes.mp3',
  peace: 'Peaceful Horizons.mp3',
  diplomacy: 'Ancient Diplomacy.mp3',
  war: 'Archaic War.mp3',
  spiritual: 'spiritual-cinematic-297896.mp3',
  china: 'Chinese I need background music for antiquity for my civ lik.wav',
  fantasy: 'fantasy-medieval-ambient-237371.mp3',
  medieval: 'medieval-background-196571.mp3',
  tavern: 'medieval-citytavern-ambient-235876.mp3',
  sword: 'honor-and-sword-main-11222.mp3'
}

function add(parent, tag, content, className) {
  const element = document.createElement(tag)
  if (content !== undefined) element.textContent = content
  if (className) element.className = className
  parent.append(element)
  return element
}

function addBar(parent, value, max, kind = '') {
  const bar = add(parent, 'div', undefined, ('progress-bar ' + kind).trim())
  const fill = add(bar, 'span')
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0
  fill.style.width = pct + '%'
  return bar
}

let musicEnabled = localStorage.getItem('antike.music.enabled') !== '0'
let musicPendingGesture = false
let musicProgrammatic = false

function syncMusicControls() {
  const box = $('music-enabled')
  if (box) box.checked = musicEnabled
  const toggle = $('music-toggle')
  if (toggle) {
    toggle.setAttribute('aria-pressed', musicEnabled ? 'true' : 'false')
    toggle.textContent = musicEnabled ? 'Musik: An' : 'Musik: Aus'
    toggle.classList.toggle('is-muted', !musicEnabled)
  }
}

function attemptMusicPlay(player) {
  if (!player || !musicEnabled) return
  let playPromise
  try {
    playPromise = player.play()
  } catch {
    playPromise = null
  }
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise.then(() => {
      musicPendingGesture = false
      write('music-status', 'Musik läuft.')
    }).catch(() => {
      if (!musicEnabled) return
      musicPendingGesture = true
      write('music-status', 'Musik startet automatisch beim ersten Klick (abschaltbar).')
    })
  }
}

function setMusicEnabled(enabled) {
  const player = $('music')
  musicEnabled = Boolean(enabled)
  localStorage.setItem('antike.music.enabled', musicEnabled ? '1' : '0')
  window.sfx?.setMasterMuted?.(!musicEnabled)
  syncMusicControls()
  if (!player) return
  if (musicEnabled) {
    if (!player.src) {
      chooseMusic($('music-track')?.value || 'echoes', true)
    } else {
      attemptMusicPlay(player)
    }
  } else {
    musicPendingGesture = false
    musicProgrammatic = true
    player.pause()
    queueMicrotask(() => { musicProgrammatic = false })
    write('music-status', 'Musik ausgeschaltet.')
  }
}

function chooseMusic(trackId, resume = false) {
  const filename = musicTracks[trackId]
  if (!filename) return
  const player = $('music')
  musicProgrammatic = true
  player.src = '/music/' + encodeURIComponent(filename)
  player.load()
  queueMicrotask(() => { musicProgrammatic = false })
  $('music-track').value = trackId
  localStorage.setItem('antike.music.track', trackId)
  if (resume && musicEnabled) {
    attemptMusicPlay(player)
  } else if (!musicEnabled) {
    write('music-status', 'Musik ausgeschaltet.')
  } else {
    write('music-status', 'Ausgewählt.')
  }
}

function syncMoodMusic() {
  const player = $('music')
  if (!player || !musicEnabled || (player.paused && !musicPendingGesture) || !$('music-auto')?.checked || !state) return
  const me = viewer()
  const atWar = (state.v.wars || []).some(pair => pair.includes(me))
  const hasOffer = (state.v.offers || []).some(([from, to]) => from === me || to === me)
  const desired = atWar ? 'war' : hasOffer ? 'diplomacy' : (me === 'C' ? 'china' : 'peace')
  if ($('music-track').value !== desired) chooseMusic(desired, !player.paused)
}

function setupMusic() {
  const player = $('music')
  const selector = $('music-track')
  const savedTrack = localStorage.getItem('antike.music.track')
  const trackId = Object.prototype.hasOwnProperty.call(musicTracks, savedTrack) ? savedTrack : 'echoes'
  const savedVolume = localStorage.getItem('antike.music.volume')
  if (savedVolume !== null) {
    const volume = Number(savedVolume)
    if (Number.isFinite(volume) && volume >= 0 && volume <= 1) player.volume = volume
  }
  syncMusicControls()
  window.sfx?.setMasterMuted?.(!musicEnabled)
  if ($('music-enabled')) {
    $('music-enabled').addEventListener('change', () => {
      setMusicEnabled($('music-enabled').checked)
    })
  }
  if ($('music-toggle')) {
    $('music-toggle').addEventListener('click', () => {
      setMusicEnabled(!musicEnabled)
    })
  }
  selector.addEventListener('change', () => {
    if ($('music-auto')) {
      $('music-auto').checked = false
      localStorage.setItem('antike.music.auto', '0')
    }
    chooseMusic(selector.value, musicEnabled && (!player.paused || musicPendingGesture))
  })
  if ($('music-auto')) {
    const savedAuto = localStorage.getItem('antike.music.auto')
    if (savedAuto !== null) $('music-auto').checked = savedAuto === '1'
    $('music-auto').addEventListener('change', () => {
      localStorage.setItem('antike.music.auto', $('music-auto').checked ? '1' : '0')
      syncMoodMusic()
    })
  }
  player.addEventListener('volumechange', () => {
    localStorage.setItem('antike.music.volume', String(player.volume))
  })
  player.addEventListener('play', () => {
    if (!musicEnabled) {
      musicEnabled = true
      localStorage.setItem('antike.music.enabled', '1')
      syncMusicControls()
    }
    window.sfx?.setMasterMuted?.(false)
    musicPendingGesture = false
    write('music-status', 'Musik läuft.')
  })
  player.addEventListener('pause', () => {
    if (!musicProgrammatic && !player.ended && player.readyState >= 2) {
      musicEnabled = false
      musicPendingGesture = false
      localStorage.setItem('antike.music.enabled', '0')
      window.sfx?.setMasterMuted?.(true)
      syncMusicControls()
      write('music-status', 'Musik pausiert.')
    }
  })
  player.addEventListener('error', () => write('music-status', 'Die ausgewählte Audiodatei konnte nicht geladen werden.'))
  const resumeOnGesture = event => {
    if (!musicEnabled || !musicPendingGesture || !player.paused) return
    if (event.target?.closest?.('#music-toggle, #music-enabled, .music-enabled-toggle')) return
    attemptMusicPlay(player)
  }
  document.addEventListener('pointerdown', resumeOnGesture, {capture: true})
  document.addEventListener('keydown', resumeOnGesture, {capture: true})
  document.addEventListener('click', resumeOnGesture, {capture: true})
  chooseMusic(trackId, musicEnabled)
}

async function api(url, body, signal) {
  let response
  try {
    response = await fetch('/' + url, body === undefined ? {signal} : {
      signal,
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-Meridian': '1'},
      body: JSON.stringify(body)
    })
  } catch (err) {
    throw formatNetworkError(err)
  }
  const raw = await response.text()
  if (!response.ok) {
    const info = parseApiErrorResponse(response.status, raw)
    const error = Error(info.message)
    error.status = info.status
    throw error
  }
  try {
    return raw ? JSON.parse(raw) : {}
  } catch {
    throw Error('Ungültige Serverantwort erhalten (kein gültiges JSON).')
  }
}

async function run(fn, routeBatch = false) {
  if (busy) return
  busy = true
  window.MeridianScreens.setBusy(true)
  controls()
  $('msg')?.classList.remove('is-error')
  const pendingText = $('start-screen').hidden ? 'Zug wird verarbeitet …' : 'Partie wird geladen …'
  write('msg', pendingText)
  if (!$('start-screen').hidden) window.MeridianScreens.setMessage('Partie wird geladen …', false)
  try {
    await fn()
    $('msg')?.classList.remove('is-error')
    if ($('msg').textContent === pendingText) write('msg', '')
  } catch (error) {
    auto = false
    autoBlocked = true
    unitCycle.pendingAutoAdvanceFrom = null
    if (routeBatch) routeBatchBlocked = true
    if (error?.status === 409) {
      syncDraftPlanWithState(409)
      routeBatchBlocked = true
      queueMicrotask(() => resyncLatestFrame('Zugstand war veraltet (HTTP 409) und wurde automatisch synchronisiert.'))
    }
    window.sfx?.play('deny')
    $('msg')?.classList.add('is-error')
    write('msg', error.message)
    if (!$('start-screen').hidden) window.MeridianScreens.setMessage(error.message, true)
  } finally {
    busy = false
    window.MeridianScreens.setBusy(false)
    if (state) render()
    else controls()
  }
  if (auto && state && !state.winner) setTimeout(() => { if (auto && !busy) step() }, 500)
  else if (shouldAutoKi()) setTimeout(() => { if (shouldAutoKi()) step() }, 0)
}

function controls() {
  const allowManage = canManageOwnRealm()
  for (const id of ['arena', 'human', 'back', 'next', 'slider', 'live', 'go', 'undo', 'debug', 'auto', 'realm', 'difficulty', 'menu', 'council-button']) {
    if ($(id)) $(id).disabled = busy || auto || !state
  }
  if ($('council-button')) $('council-button').disabled = !state || (auto && !allowManage) || (!allowManage && busy)
  $('human').disabled = $('arena').disabled = $('realm').disabled = busy || auto
  $('treasury-button').disabled = !state || (!allowManage && busy)
  if ($('difficulty')) $('difficulty').disabled = busy || auto
  for (const button of document.querySelectorAll('button[data-action]')) {
    const isAdminBtn = button.dataset.admin === '1'
    if (isAdminBtn && allowManage) {
      button.disabled = manageBusy || button.dataset.conflict === 'true'
    } else {
      button.disabled = busy || plan.length >= 8 || button.dataset.conflict === 'true'
    }
  }
  if (!state) return
  $('auto').disabled = state.mode !== 'arena' || state.n !== head || !!state.winner
  $('back').disabled ||= state.n === 0
  $('next').disabled ||= state.n === head
  $('live').disabled ||= state.n === head
  $('go').disabled ||= state.n !== head || !!state.winner || (human() && manageBusy)
  $('undo').disabled ||= !plan.length
  $('undo').hidden = !human()
  $('auto').hidden = state.mode !== 'arena'
  if ($('autoki-wrap')) $('autoki-wrap').hidden = state.mode !== 'human'
  const openCount = freeManualUnits().length
  const goState = primaryTurnButtonState({
    human: human(),
    atLiveTurn: atLiveTurn(),
    busy,
    auto,
    openCount,
  })
  $('go').classList.toggle('is-turn-ready', goState.isTurnReady)
  $('go').classList.toggle('is-units-pending', goState.isUnitsPending)
  write('auto', auto ? 'Pause' : 'Automatik')
  write('go', goState.label)
  $('council-button').hidden = state.mode !== 'human'
  const gate = round1GateState()
  $('go').title = gate.blocked
    ? gate.message
    : isForeignTurn()
      ? 'Fremder Zug läuft – Reichsverwaltung (Städte, Forschung, Berater) bleibt bedienbar.'
      : goState.isUnitsPending
        ? 'Springt zur nächsten offenen Einheit (' + openCount + ' offen · Enter)'
        : goState.isTurnReady
          ? 'Alle Einheiten abgehandelt – Zug beenden (Enter)'
          : ''
  if ($('end-turn')) {
    const endBtn = endTurnButtonState({
      mode: state.mode,
      atLiveTurn: atLiveTurn(),
      busy,
      auto,
      winner: state.winner,
      openCount,
    })
    $('end-turn').hidden = endBtn.hidden
    $('end-turn').disabled = endBtn.disabled || (human() && manageBusy)
    $('end-turn').textContent = endBtn.label
    $('end-turn').title = endBtn.title
    $('end-turn').classList.toggle('is-turn-ready', !endBtn.disabled && openCount === 0)
  }
}

async function newGame(mode, mapSize = state?.map_size || 'medium', mapConfigOverride = null) {
  autoBlocked = false
  loadedFromSave = false
  const prev = state
  const difficulty = $('difficulty')?.value || 'serf'
  const chosenCfg = mapConfigOverride ?? (mapSelector?.isCustomized?.() ? mapSelector.getConfig() : null)
  mapSize = chosenCfg?.size || mapSize
  const effectiveSeed = chosenCfg?.seed ?? $('seed').value
  state = await api(
    'new?mode=' + mode + '&player=' + $('realm').value +
    '&seed=' + encodeURIComponent(effectiveSeed) +
    '&map_size=' + encodeURIComponent(mapSize) +
    (mapSelector.includeMaya($('realm').value, mapSize) ? '&include_maya=true' : '') +
    '&difficulty=' + encodeURIComponent(difficulty) + '&signal_victory=' + $('signal-victory').checked + '&culture_victory=' + $('culture-victory').checked +
    '&disease=' + Boolean($('disease-mode')?.checked),
    chosenCfg ? {map_config: chosenCfg} : {}
  )
  localStorage.antike = state.game
  syncPersistedCityIds(state)
  resetWonderTracking(state)
  if ($('difficulty') && state.difficulty) $('difficulty').value = state.difficulty
  if (state.mapConfig) mapSelector?.syncFromGame?.(state.mapConfig)
  loadUnitRoutes(state.game, true)
  head = 0
  plan = []
  planTurnKey = null
  cityMenuNotice = ''
  selected = null
  window.sfx?.notifyTransition(prev, state, cell => world?.combatDistance?.(cell))
}

function start(mode, mapSize) {
  autoBlocked = false
  run(async () => {
    await newGame(mode, mapSize)
    window.MeridianScreens.showGame()
  })
}

function resetWonderTracking(frame) {
  wonderTrackingGame = frame?.game || null
  seenWondersBuilt = {...(frame?.v?.wondersBuilt || frame?.wondersBuilt || {})}
  pendingWonderPopups = []
  activeWonderPopup = null
  prevOwnBuildByCity = {}
  const owner = frame?.player ?? frame?.active
  for (const [cid, city] of Object.entries(frame?.v?.cities || {})) {
    if (city && city.c === owner && city.build) prevOwnBuildByCity[cid] = {name: city.name, build: city.build}
  }
}

function observeWonderCompletions() {
  if (!state || !state.v) return
  if (wonderTrackingGame !== state.game) {
    resetWonderTracking(state)
    return
  }
  if (state.n !== head) return
  const currentBuilt = state.v.wondersBuilt || state.wondersBuilt || {}
  const newlyBuilt = detectNewlyBuiltWonders(seenWondersBuilt, currentBuilt)
  if (newlyBuilt.length) {
    for (const {name, info} of newlyBuilt) {
      let canceledCityName = ''
      if (info?.civ !== viewer()) {
        const canceledEntry = Object.entries(prevOwnBuildByCity).find(([cid, prev]) => {
          const liveCity = state.v.cities?.[cid]
          return prev.build === name && liveCity && liveCity.build !== name
        })
        if (canceledEntry) canceledCityName = canceledEntry[1].name || ''
      }
      pendingWonderPopups.push({name, info, canceledCityName})
    }
    seenWondersBuilt = {...seenWondersBuilt, ...currentBuilt}
  }
  prevOwnBuildByCity = {}
  for (const [cid, city] of Object.entries(state.v.cities || {})) {
    if (city && city.c === viewer() && city.build) prevOwnBuildByCity[cid] = {name: city.name, build: city.build}
  }
}

function showWonderPopup(entry) {
  const modal = $('wonder-modal')
  if (!modal || !entry) return false
  const {name, info = {}, canceledCityName = ''} = entry
  const isOwn = info.civ === viewer()
  const cityId = info.city != null ? String(info.city) : ''
  const liveCity = cityId ? state?.v?.cities?.[cityId] : null
  const cityNameText = info.cityName || liveCity?.name || ''
  const civLabel = info.civ ? rulerLabel(info.civ) : ''
  const showcase = getWonderShowcase(name, {
    wonderEffects: state?.wonderEffects || {},
    wonders: state?.wonders || {},
    info,
    civLabel,
    cityName: cityNameText,
    isOwn,
    canceledCityName,
  })
  activeWonderPopup = entry
  wonderLocateCell = liveCity?.p ?? null
  modal.classList.toggle('is-foreign', !showcase.isOwn)
  write('wonder-modal-headline', showcase.headline)
  write('wonder-modal-icon', showcase.icon)
  write('wonder-modal-subtitle', showcase.subtitle)
  write('wonder-modal-title', showcase.name)
  write('wonder-modal-location', showcase.locationText || 'Weltwunder der Antike')
  const img = $('wonder-modal-image')
  if (img) {
    img.src = showcase.image
    img.alt = showcase.name
    img.onerror = () => {
      if (img.src !== showcase.fallback) img.src = showcase.fallback
      else img.onerror = null
    }
  }
  const portrait = $('wonder-modal-portrait')
  const pSrc = info.civ ? leaderPortraits[info.civ] : null
  if (portrait) {
    if (pSrc) {
      portrait.src = pSrc
      portrait.alt = civLabel
      portrait.hidden = false
    } else {
      portrait.hidden = true
    }
  }
  write('wonder-modal-effect', showcase.effect)
  write('wonder-modal-lore', showcase.lore)
  const statsEl = $('wonder-modal-stats')
  if (statsEl) {
    statsEl.replaceChildren()
    for (const s of showcase.stats) add(statsEl, 'span', s, 'wonder-stat-chip')
  }
  const detailsEl = $('wonder-modal-details')
  if (detailsEl) {
    detailsEl.replaceChildren()
    for (const d of showcase.details) add(detailsEl, 'li', d)
  }
  const canceledEl = $('wonder-modal-canceled')
  if (canceledEl) {
    if (showcase.canceledCityName) {
      canceledEl.hidden = false
      canceledEl.textContent = 'Dein laufender Bau in ' + showcase.canceledCityName + ' wurde abgebrochen (Arbeit geht verloren, kein Gold-Verlust).'
    } else {
      canceledEl.hidden = true
      canceledEl.textContent = ''
    }
  }
  const locateBtn = $('wonder-modal-locate')
  if (locateBtn) locateBtn.hidden = wonderLocateCell === null
  modal.showModal()
  window.sfx?.play?.('wonder', 200)
  $('wonder-modal-ok')?.focus()
  return true
}

function scheduleNextWonderPopup() {
  if (wonderPopupScheduled || !pendingWonderPopups.length || !state || !$('start-screen')?.hidden) return
  wonderPopupScheduled = true
  queueMicrotask(() => {
    wonderPopupScheduled = false
    if (!pendingWonderPopups.length || !state || !$('start-screen')?.hidden) return
    if ($('wonder-modal')?.open || $('city-menu')?.open || $('diplomacy-modal')?.open ||
        $('finance-menu')?.open || $('science-menu')?.open || $('modal')?.open) return
    const next = pendingWonderPopups.shift()
    showWonderPopup(next)
  })
}

function seek(n) {
  const target = Math.min(head, Math.max(0, n))
  if (target < head) autoBlocked = true
  run(async () => {
    state = await api('frame?game=' + state.game + '&n=' + target)
    syncPersistedCityIds(state)
    plan = []
    planTurnKey = null
    cityMenuNotice = ''
    selected = null
  })
}

function step({manualEndTurn = false} = {}) {
  if (human() && manageBusy) return
  // Runde 1 erfordert die erste Forschung und einen Besuch im Baumenü.
  if (round1GateBlocksTurnEnd()) return
  if (!manualEndTurn && atLiveTurn() && openProduction.length) {
    if (plan.length < 8) {
      openCityMenu(openProduction[0], true)
      return
    }
    if (!window.confirm('Produktion offen. Alle 8 Befehle sind belegt. Trotzdem den Zug beenden?')) return
  }
  autoBlocked = false
  const wasHuman = human()
  const prev = state
  const committedPlan = [...plan]
  if (wasHuman) aiTurnDigest = []
  run(async () => {
    if (wasHuman) window.sfx?.play('endTurn')
    const next = await api('step?game=' + state.game + '&n=' + head, plan)
    if (next.n < head) return
    state = next
    syncPersistedCityIds(next)
    head = state.n
    plan = []
    planTurnKey = null
    cityMenuNotice = ''
    selected = null
    if (state.winner) auto = false
    const feedback = extractMapFeedback(prev, state, committedPlan)
    if (feedback.length) {
      feedbackSeq += 1
      pendingMapFeedback = feedback
    }
    if (state.mode === 'human' && prev && prev.active !== state.player) {
      for (const item of summarizeAiTurn(prev, state, state.player, leaderName)) {
        if (!aiTurnDigest.includes(item)) aiTurnDigest.push(item)
      }
      if (state.active === state.player && aiTurnDigest.length) {
        write('msg', 'KI-Runde: ' + aiTurnDigest.join(' · '))
      }
    }
    window.sfx?.notifyTransition(prev, state, cell => world?.combatDistance?.(cell))
  })
}

function preview(actions, routeBatch = false) {
  if (!routeBatch) routeBatchBlocked = false
  const added = actions.length > plan.length ? actions[actions.length - 1] : null
  const prev = state
  const preView = state?.v
  if (actions.length > 0) aiTurnDigest = []
  run(async () => {
    state = await api('step?game=' + state.game + '&n=' + head + '&preview=true', actions)
    if (!plan.length) planStartUnits = preView.units
    plan = actions
    planTurnKey = actions.length ? currentTurnKey() : null
    if (added) {
      const feedback = extractMapFeedback(prev, state, [added])
      if (feedback.length) {
        feedbackSeq += 1
        pendingMapFeedback = feedback
      }
      window.sfx?.playForAction(added, preView, state.v, cell => world?.combatDistance?.(cell))
    }
  }, routeBatch)
}

async function dispatchAdminActions(actions, {fromCityMenu = false} = {}) {
  if (!state || !actions?.length || !canManageOwnRealm()) return
  if (manageBusy) {
    // Queue rapid clicks (latest wins) so city build changes are never dropped.
    queuedAdminRequest = {actions, fromCityMenu}
    return
  }
  manageBusy = true
  if (fromCityMenu) cityMenuNotice = ''
  controls()
  if (!fromCityMenu) $('msg')?.classList.remove('is-error')
  const hadDraft = [...plan]
  const msgHadError = Boolean($('msg')?.classList.contains('is-error'))
  // When decoupling during own live turn with an uncommitted PRODUCE in draft plan,
  // convert [QUEUE, PRIORITY] into direct PRODUCE so /api/manage never sees a stale QUEUE.
  const payloadActions = (
    actions.length === 2 &&
    actions[0]?.type === 'QUEUE' &&
    actions[1]?.type === 'PRIORITY' &&
    actions[0].city === actions[1].city &&
    hadDraft.some(a => a.type === 'PRODUCE' && a.city === actions[0].city)
  ) ? [{type: 'PRODUCE', city: actions[0].city, item: actions[0].item}] : actions
  const managedCities = new Set(
    payloadActions
      .filter(a => a.city && ['PRODUCE', 'QUEUE', 'PRIORITY', 'CANCEL'].includes(a.type))
      .map(a => a.city)
  )
  const managedResearch = payloadActions.some(a => a.type === 'RESEARCH' || a.type === 'RESEARCH_TARGET')
  const remainingDraft = hadDraft.filter(a => {
    if (a.city && managedCities.has(a.city) && ['PRODUCE', 'QUEUE', 'PRIORITY', 'CANCEL'].includes(a.type)) return false
    if (managedResearch && (a.type === 'RESEARCH' || a.type === 'RESEARCH_TARGET')) return false
    return true
  })
  try {
    const next = await api('api/manage', {game: state.game, actions: payloadActions})
    if (next.n >= head) {
      state = next
      syncPersistedCityIds(next)
      head = state.n
    }
    if (hadDraft.length) {
      plan = []
      planTurnKey = null
      planStartUnits = {}
    }
    if (fromCityMenu) {
      cityMenuNotice = ''
    } else {
      $('msg')?.classList.remove('is-error')
      write('msg', '')
    }
    if (remainingDraft.length && atLiveTurn() && !msgHadError && !busy) {
      queueMicrotask(() => {
        if (atLiveTurn() && !busy && !plan.length) preview(remainingDraft)
      })
    }
  } catch (error) {
    window.sfx?.play('deny')
    if (fromCityMenu) {
      cityMenuNotice = error.message
    } else {
      $('msg')?.classList.add('is-error')
      write('msg', error.message)
    }
  } finally {
    manageBusy = false
    const pendingAdmin = queuedAdminRequest
    queuedAdminRequest = null
    if (state) render()
    else controls()
    if (pendingAdmin && state && canManageOwnRealm()) {
      queueMicrotask(() => dispatchAdminActions(pendingAdmin.actions, {fromCityMenu: pendingAdmin.fromCityMenu}))
    }
  }
}

function executeCivicActions(actions, {fromCityMenu = false} = {}) {
  if (!actions?.length) return
  const draftCityTarget = targetsUncommittedCity(actions, persistedCityIds, plan)
  if (isForeignTurn()) {
    dispatchAdminActions(actions, {fromCityMenu})
    return
  }
  if (busy) {
    if (draftCityTarget) return
    dispatchAdminActions(actions, {fromCityMenu})
    return
  }
  if (atLiveTurn()) {
    if (draftCityTarget) {
      if (plan.length + actions.length > 8) {
        cityMenuNotice = 'Die neu gegründete Stadt ist noch im vollen Zugplan (8/8). Bitte zuerst „Zug beenden“ klicken und danach den Bauauftrag wählen.'
        if (fromCityMenu && cityMenuId) renderCityMenu(cityMenuId)
        else write('msg', cityMenuNotice)
        return
      }
      if (fromCityMenu) cityMenuNotice = ''
      preview([...plan, ...actions])
      return
    }
    const isQueuePromotePair = (
      actions.length === 2 &&
      actions[0]?.type === 'QUEUE' &&
      actions[1]?.type === 'PRIORITY' &&
      actions[0].city === actions[1].city
    )
    const liveKeys = new Set(options().map(a => JSON.stringify(a)))
    const missingFromTurnOptions = isQueuePromotePair
      ? !liveKeys.has(JSON.stringify(actions[0]))
      : actions.some(a => !liveKeys.has(JSON.stringify(a)))
    const decouple = fromCityMenu && (
      missingFromTurnOptions ||
      plan.some(isUnitQueueAction) ||
      plan.length + actions.length > 8 ||
      Boolean($('msg')?.classList.contains('is-error'))
    )
    if (decouple) {
      window.sfx?.play?.('click')
      dispatchAdminActions(actions, {fromCityMenu: true})
      return
    }
    if (fromCityMenu) {
      cityMenuNotice = ''
      window.sfx?.play?.('click')
    }
    preview([...plan, ...actions])
  }
}

function actionButton(parent, action, label) {
  const button = add(parent, 'button', label)
  button.dataset.action = ''
  const isAdmin = ADMIN_ACTION_TYPES.has(action?.type)
  if (isAdmin) button.dataset.admin = '1'
  button.dataset.conflict = String(!!action.other && plan.some(item => item.other === action.other))
  button.onclick = () => {
    if (isAdmin && (isForeignTurn() || busy)) {
      executeCivicActions([action], {fromCityMenu: Boolean($('city-menu')?.open)})
      return
    }
    if (action.unit) unitCycle.pendingAutoAdvanceFrom = action.unit
    preview([...plan, action])
  }
  return button
}

function undoLastAction() {
  const action = plan[plan.length - 1]
  if (action?.unit) {
    unitCycle.actedUnits.delete(action.unit)
    unitCycle.skippedUnits.delete(action.unit)
  }
  if (action?.type === 'MOVE' && unitRoutes[action.unit]) {
    unitRoutes[action.unit].paused = true
    unitRoutes[action.unit].pauseReason = 'undo'
    saveUnitRoutes()
    write('msg', 'Route für ' + action.unit + ' nach dem Zurücknehmen pausiert.')
  }
  preview(plan.slice(0, -1))
}

function combatPreviewForAction(action, v = state?.v) {
  if (!action || action.type !== 'ATTACK' || !v) return null
  const attacker = v.units?.[action.unit]
  if (!attacker || !action.target) return null
  const [targetKind, targetId] = action.target.split(':')
  let target = v[targetKind]?.[targetId]
  if (!target) {
    const enemy = v.visibleEnemies?.find(entry => entry[0] === action.target)
    if (enemy) {
      target = {c: enemy[1], p: enemy[2], k: enemy[3], name: enemy[3], hp: enemy[4]}
    }
  }
  if (!target) return null
  let baseDamage =
    state.units?.[attacker.k]?.[2] ??
    state.catalogs?.[attacker.c]?.units?.[attacker.k]?.[2] ??
    0
  if (WATER_UNITS.has(attacker.k)) {
    const bonus = v.navalBonuses?.[attacker.c]
    if (targetKind === 'units' && WATER_UNITS.has(target.k)) {
      if (v.shipSpecs?.[target.k]?.light) baseDamage += v.shipSpecs?.[attacker.k]?.ram_bonus || 0
      baseDamage += bonus?.naval_ram_bonus || 0
    } else {
      baseDamage = (attacker.coastal_bombard || baseDamage) + (bonus?.coastal_assault_bonus || 0)
    }
  }
  if (targetKind === 'units' && WATER_UNITS.has(target.k) && v.marineResources?.[target.p] === 'Korallenriffe') {
    baseDamage = Math.max(1, baseDamage - 1)
  }
  const tileLookup = new Map((v.tiles || []).map(entry => [entry[0], entry]))
  const attackerTileEntry = tileLookup.get(attacker.p)
  const targetTileEntry = tileLookup.get(target.p)
  const attackerInOwnBorder = attackerTileEntry?.[2] === attacker.c
  const allUnits = Object.values(v.units || {})
  const allCities = Object.values(v.cities || {})
  const defenderFortified = targetKind === 'units'
    ? (target.fortified
      ? (allCities.some(city => city.p === target.p && city.c === target.c) ? 'city' : 'field')
      : false)
    : allUnits.some(unit => unit.fortified && unit.p === target.p && unit.c === target.c)
  const wondersBuilt = v.wondersBuilt || {}
  const wondersFor = civ => Object.entries(wondersBuilt)
    .filter(([, info]) => info?.civ === civ)
    .map(([name]) => name)
  return estimateCombatPreview({
    attacker,
    targetKind,
    target,
    baseDamage,
    resolvedDamage: v.attackDamage?.[action.unit]?.[action.target],
    attackerRange: state.catalogs?.[attacker.c]?.units?.[attacker.k]?.[3] ?? state.units?.[attacker.k]?.[3],
    attackerTile: attackerTileEntry?.[1] || '',
    targetTile: targetTileEntry?.[1] || '',
    attackerInOwnBorder,
    defenderFortified,
    attackerWonders: wondersFor(attacker.c),
    defenderWonders: wondersFor(target.c),
    isHex: Boolean(state.grid),
  })
}

function resolveTargetCell(action, v = state.v) {
  if (action.type === 'MOVE') return action.to
  if (action.type === 'FOUND_CITY') return v.units?.[action.unit]?.p
  if (action.type === 'ATTACK') {
    const [kind, id] = action.target.split(':')
    return v[kind]?.[id]?.p ?? v.visibleEnemies?.find(enemy => enemy[0] === action.target)?.[2]
  }
  return undefined
}

function describeAction(action) {
  const high = highOrder(action, state.v.cities?.[action.city])
  if (high) return high
  const unit = state.v.units?.[action.unit]
  const actor = unit ? unit.k + ' ' + action.unit : action.unit
  switch (action.type) {
    case 'CANCEL_DEAL': return 'Vertrag kündigen · ' + profileName(action.other)
    case 'WITHDRAW_DEAL': return 'Angebot zurückziehen · ' + profileName(action.other)
    case 'REJECT_DEAL': return 'Angebot ablehnen · ' + profileName(action.other)
    case 'DEAL': return 'Rohstoffvertrag · ' + profileName(action.other) + ' · ' +
      terms(action, partnerDeals(state.v.contracts,viewer(),action.other).some(d=>d.buyer===viewer()))
    case 'EMBARK': return actor + ' steigt auf Schiff ' + action.ship + ' ein'
    case 'DISEMBARK': return actor + ' landet auf Feld ' + action.to
    case 'DISEMBARK_ALL': return 'Alle von Schiff ' + action.ship + ' anlanden · Feld ' + action.to
    case 'BUILD': return actor + ' errichtet ' + improvements[action.improvement].name
    case 'MOVE': return actor + ' → Feld ' + action.to
    case 'ATTACK': {
      const [kind, id] = action.target.split(':')
      const enemy = state.v.visibleEnemies?.find(entry => entry[0] === action.target)
      const cityObj = kind === 'cities' ? state.v.cities?.[id] : null
      const label = kind === 'cities'
        ? 'Stadt ' + (cityObj?.name || enemy?.[3] || id)
        : (state.v.units?.[id]?.k || enemy?.[3] || 'Einheit') + ' ' + id
      return (unit?.coastal_bombard ? '⚓ Bombardement · ' : '⚔ ') + actor + ' greift ' + (enemy?.[1] === 'X' ? 'Barbaren · ' : '') + label + ' an'
    }
    case 'FOUND_CITY': return '✦ ' + actor + ' gründet eine Stadt'
    case 'MOVE_STACK': return 'Stapel (' + action.units.length + ' Einheiten: ' + action.units.join(', ') + ') → Feld ' + action.to
    case 'DISBAND': return '✖ ' + actor + ' auflösen'
    case 'FORTIFY': return actor + ' befestigt sich (−1 Feld / −2 Stadt)'
    case 'UNFORTIFY': return actor + ' hebt die Verschanzung auf'
    case 'RESEARCH': return techLabel(action.tech) + ' erforschen'
    case 'RESEARCH_TARGET': return action.tech ? 'Forschungsziel: ' + techLabel(action.tech) : 'Forschungs-Warteschlange leeren'
    case 'PRODUCE': {
      const town = state.v.cities?.[action.city]
      return action.item + ' in ' + (town?.name ? town.name + ' (#' + action.city + ')' : 'Stadt ' + action.city) + ' beginnen'
    }
    case 'ECONOMY_POLICY':
      return 'Wirtschaftspolitik: ' + (economyPolicyDetails[action.policy]?.[0] || action.policy)
    case 'RUSH_BUY': {
      const town = state.v.cities?.[action.city]
      return 'Bauauftrag in ' + (town?.name || 'Stadt ' + action.city) + ' beschleunigen'
    }
    case 'DIPLOMACY': return diplomacy[action.mode] + ' · ' + rulerLabel(action.other)
    case 'END_TURN': return 'Zug beenden'
    default: return Object.values(action).join(' · ')
  }
}

function cityName(city) {
  const title = city.name ? city.name + ' (Feld ' + city.p + ')' : 'Stadt ' + city.p
  return profileName(city.c) + ' · ' + title
}

function productionRequirement(city) {
  if (!city.build) return 0
  if (city.buildCost) return city.buildCost
  const requirement = state.wonders?.[city.build] ||
    state.buildings?.[city.build] ||
    state.catalogs?.[city.c]?.units[city.build] ||
    (city.c === viewer() ? state.units?.[city.build] : undefined)
  return requirement ? requirement[0] : 0
}

function cityWorkPerTurn(city) {
  return Math.max(0, city.income?.[1] || 0)
}

function productionRounds(work, workPerTurn) {
  if (!work) return 0
  return workPerTurn > 0 ? Math.ceil(work / workPerTurn) : null
}

function roundsText(rounds) {
  if (rounds === null) return 'keine Produktion pro Runde'
  return rounds + (rounds === 1 ? ' Runde' : ' Runden')
}

const workFactorParts = [
  ['population', 'Bevölkerung'],
  ['terrain', 'Geländeerträge'],
  ['improvements', 'Modernisierungen'],
  ['buildings', 'Gebäude'],
  ['wonders', 'Weltwunder'],
  ['supply', 'Rohstoffbonus'],
  ['civic', 'Stadtentwicklung'],
]

function workFactors(cityId) {
  const row = state.v.economyAdvisor?.cities?.find(item => item.id === cityId)
  return row?.work_factors || null
}

function workBreakdownText(factors) {
  if (!factors) return ''
  const parts = workFactorParts
    .filter(([key]) => factors[key])
    .map(([key, label]) => label + ' ' + factors[key])
  if (factors.policy) parts.push('Kriegswirtschaft ' + factors.policy)
  return parts.join(' · ')
}

function workBreakdownTitle(factors) {
  if (!factors) return ''
  const lines = [workFactorParts
    .map(([key, label]) => label + ' ' + (factors[key] || 0))
    .join(' · ')]
  if (factors.happiness_mult !== 1) {
    lines.push('Glück ×' + factors.happiness_mult + ': ' + factors.subtotal + ' → ' + factors.scaled)
  }
  if (factors.policy) lines.push('Kriegswirtschaft: +' + factors.policy)
  lines.push('Arbeit pro Runde: +' + factors.total + ' – Bauaufträge kosten nur Arbeit, kein Gold')
  return lines.join('\n')
}

function productionText(city) {
  if (!city.build) return 'Produktion offen'
  const target = productionRequirement(city)
  return city.build + ' · ' + city.work + (target ? ' / ' + target : '') + ' Arbeit'
}

const productionNotice = document.createElement('button')
productionNotice.id = 'production-notice'
productionNotice.type = 'button'
productionNotice.hidden = true
productionNotice.onclick = () => {
  if (!canManageOwnRealm() || !openProduction.length) return
  if ($('city-menu').open) selectCityInMenu(openProduction[0])
  else openCityMenu(openProduction[0], true)
}
$('go').before(productionNotice)

function observeCityProduction() {
  productionNotice.hidden = true
  if (!canManageOwnRealm()) return
  const sameGame = cityMenuTrackingGame === state.game
  const queue = productionQueue(state.v.cities || {}, state.player,
    sameGame ? openProduction : [], sameGame ? pendingCityMenus : [])
  cityMenuTrackingGame = state.game
  openProduction = queue.open
  pendingCityMenus = queue.waiting
  productionNotice.hidden = !openProduction.length
  productionNotice.textContent = 'Produktion offen (' + openProduction.length + ')'
  productionNotice.disabled = busy && human()
  if (cityMenuId && $('city-menu').open) {
    if (!state.v.cities?.[cityMenuId] || state.v.cities[cityMenuId].c !== state.player) {
      dismissCityMenu()
    } else if (openProduction.includes(cityMenuId)) {
      if (!cityMenuWasQueued) selectCityInMenu(cityMenuId)
      cityMenuWasQueued = true
    } else if (cityMenuWasQueued && pendingCityMenus.length) {
      selectCityInMenu(pendingCityMenus[0])
    } else {
      cityMenuWasQueued = false
    }
  }
}

function selectCityInMenu(id) {
  pendingCityMenus = pendingCityMenus.filter(other => other !== cityMenuId)
  cityMenuId = id
  cityMenuWasQueued = openProduction.includes(id)
  $('city-menu').dataset.page = 'Übersicht'
  $('city-menu').dataset.group = 'Verfügbar'
  renderCityMenu(id)
  if (cityMenuWasQueued) focusBuildPicker()
}

function updateBuildOptionsScrollCues() {
  const viewport = $('city-options-viewport')
  const list = $('city-menu-options')
  const upBtn = $('city-options-scroll-up')
  const downBtn = $('city-options-scroll-down')
  if (!viewport || !list || !upBtn || !downBtn) return
  let hiddenBelowCount = 0
  let hiddenAboveCount = 0
  if (list.clientHeight > 0) {
    const listRect = list.getBoundingClientRect()
    for (const chip of list.querySelectorAll('.city-quick-chip')) {
      if (chip.hidden) continue
      const r = chip.getBoundingClientRect()
      if (r.height === 0 && r.width === 0) continue
      if (r.bottom > listRect.bottom + 2) hiddenBelowCount += 1
      else if (r.top < listRect.top - 2) hiddenAboveCount += 1
    }
  }
  const ov = computeScrollOverflowState({
    scrollTop: list.scrollTop,
    clientHeight: list.clientHeight,
    scrollHeight: list.scrollHeight,
    hiddenBelowCount,
    hiddenAboveCount,
  })
  upBtn.hidden = !ov.canScrollUp
  upBtn.textContent = ov.upLabel
  downBtn.hidden = !ov.canScrollDown
  downBtn.textContent = ov.downLabel
  viewport.classList.toggle('has-overflow-top', ov.canScrollUp)
  viewport.classList.toggle('has-overflow-bottom', ov.canScrollDown)
}

function scrollBuildOptionsBy(direction) {
  const list = $('city-menu-options')
  if (!list) return
  const stepPx = Math.max(96, Math.round(list.clientHeight * 0.72)) * (direction < 0 ? -1 : 1)
  const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  if (typeof list.scrollBy === 'function') {
    list.scrollBy({top: stepPx, behavior: reduced ? 'auto' : 'smooth'})
  } else {
    list.scrollTop += stepPx
  }
  updateBuildOptionsScrollCues()
  setTimeout(updateBuildOptionsScrollCues, reduced ? 20 : 220)
}

if ($('city-menu-options')) {
  $('city-menu-options').addEventListener('scroll', updateBuildOptionsScrollCues, {passive: true})
  $('city-menu-options').addEventListener('scrollend', updateBuildOptionsScrollCues, {passive: true})
}
if ($('city-options-scroll-up')) {
  $('city-options-scroll-up').addEventListener('click', () => scrollBuildOptionsBy(-1))
}
if ($('city-options-scroll-down')) {
  $('city-options-scroll-down').addEventListener('click', () => scrollBuildOptionsBy(1))
}
window.addEventListener('resize', () => {
  if ($('city-menu')?.open) updateBuildOptionsScrollCues()
}, {passive: true})

function focusBuildPicker() {
  $('city-menu-options').querySelector('button.city-chip-btn:not(:disabled)')?.focus()
}

function anotherDialogIsOpen() {
  return [...document.querySelectorAll('dialog[open]')].some(dialog => dialog.id !== 'city-menu')
}

function renderCityProductionOptions(cityId, city) {
  const list = $('city-menu-options')
  list.replaceChildren()
  const isCultureMode = Boolean(state.v.culture)
  const faction = state.v.civs?.[city.c] ||
    (city.c === state.player ? state.v.economy : undefined)
  const techs = faction?.tech || []
  const workPerTurn = cityWorkPerTurn(city)
  const factors = workFactors(cityId)
  const breakdown = workBreakdownText(factors)
  const wondersBuilt = state.v.wondersBuilt || state.wondersBuilt || {}
  const unitCatalog = state.catalogs?.[city.c]?.units || {}
  const specialBuildings = realmBuildings(state.special?.[city.c])
  const specialUnits = new Set(state.special?.[city.c]?.units || [state.special?.[city.c]?.unit].filter(Boolean))
  const unitEntries = Object.entries(unitCatalog).map(([item, definition]) => ({
    item,
    definition,
    requiredTech: definition[4],
    kind: specialUnits.has(item) ? 'Sondereinheit' : 'Einheit',
    icon: window.MeridianScreens?.unitIcon(item) || '⚔',
    effect: state.unitEffects?.[item] || (definition[2] + ' Schaden · Reichweite ' + definition[3]),
  }))
  const basicBuildings = Object.entries(state.basicBuildings || {})
  const buildingEntries = [
    ...basicBuildings.map(([item, definition]) => ({
      item, definition, requiredTech: definition[2], kind: 'Gebäude',
      icon: monumentIcon(item) || window.MeridianScreens?.buildingIcon(item) || '🏛',
      effect: state.buildingEffects?.[item] || '',
    })),
    ...specialBuildings.filter(item => state.buildings?.[item] && !state.basicBuildings?.[item]).map(item => ({
      item, definition: state.buildings[item],
      requiredTech: state.buildings[item][2], kind: 'Sondergebäude',
      icon: window.MeridianScreens?.buildingIcon(item) || '🏛',
      effect: state.buildingEffects?.[item] || state.special?.[city.c]?.effect || '',
    })),
  ]
  const wonderEntries = Object.entries(state.wonders || {}).map(([item, definition]) => ({
    item, definition, requiredTech: definition[2], kind: 'Weltwunder',
    icon: monumentIcon(item) || window.MeridianScreens?.wonderIcon(item) || '✦',
    effect: state.wonderEffects?.[item] || '',
  }))

  const groups = [
    ['Einheiten', unitEntries],
    ['Gebäude', buildingEntries],
    ['Weltwunder', wonderEntries],
  ]

  const allOpts = adminOptions()
  const hasServerAdminOpts = Array.isArray(state.v.adminOptions)
  const isDiseaseMode = Boolean(city.disease || state.v.disease?.enabled)
  const town = state.v.culture?.towns?.[cityId] || null
  const cityTileMap = new Map([
    ...(state.v.exploredTiles || []).map(([index, kind]) => [index, kind]),
    ...(state.v.tiles || []).map(([index, kind]) => [index, kind]),
  ])
  const cityTerrain = Number.isInteger(city.p) ? (cityTileMap.get(city.p) || null) : null
  const neighborTerrains = state.grid && Number.isInteger(city.p)
    ? adjacentCells(state.grid, city.p).map(q => cityTileMap.get(q)).filter(Boolean)
    : []
  const manageGate = canManageOwnCity({
    mode: state.mode,
    winner: state.winner,
    n: state.n,
    head,
    player: state.player,
    city,
  })
  const allowManage = manageGate.allowed
  const foreignTurn = isForeignTurn()
  const effectivePlanLen = foreignTurn ? 0 : plan.length
  for (const [groupTitle, entries] of groups) {
    if (!entries.length) continue
    const groupHeading = add(list, 'h4', groupTitle, 'city-menu-group-title')
    groupHeading.dataset.group = groupTitle
    let groupHasAvailable = false
    for (const entry of entries) {
      const workCost = entry.definition[0]
      const rounds = productionRounds(workCost, workPerTurn)
      const roundsShort = rounds === null ? '∞' : (rounds === 0 ? '1R' : rounds + 'R')
      const costText = workCost + ' Arbeit · ' + roundsText(rounds) +
        ' (+' + workPerTurn + ' Arbeit/Runde)'
      const forecast = state.v.projectForecast?.[cityId]?.[entry.item]
      const forecastText = forecast?.some(Boolean)
        ? ' · ' + forecast.map((value, i) => value ? (value > 0 ? '+' : '') + value + ['N', 'A', 'G', 'W'][i] : '').filter(Boolean).join(' ')
        : ''
      const reasons = []
      if ((entry.kind === 'Gebäude' || entry.kind === 'Sondergebäude') && city.buildings?.includes(entry.item)) {
        reasons.push('Bereits errichtet')
      }
      if (entry.kind === 'Weltwunder' && wondersBuilt[entry.item]) {
        reasons.push('Errichtet von ' + profileName(wondersBuilt[entry.item].civ))
      }
      if (entry.requiredTech && !techs.includes(entry.requiredTech)) {
        reasons.push('Benötigt ' + entry.requiredTech)
      }
      if (
        entry.kind === 'Einheit' || entry.kind === 'Sondereinheit' ||
        entry.kind === 'Gebäude' || entry.kind === 'Sondergebäude' || entry.kind === 'Weltwunder'
      ) {
        for (const r of buildingBlockReasons({
          item: entry.item,
          kind: entry.kind,
          city,
          town,
          allCities: state.v.cities || {},
          cityTerrain,
          neighborTerrains,
          hasEstuary: hasEstuary(city.p),
          isCultureMode,
          isDiseaseMode,
        })) {
          if (!reasons.includes(r)) reasons.push(r)
        }
      }
      if (!allowManage && manageGate.reason) {
        reasons.push(manageGate.reason)
      }

      let resolved = resolveQuickBuildPlan({
        cityId, city, item: entry.item, options: allOpts,
        planLength: effectivePlanLen, isCultureMode,
      })
      // Fallback only if snapshot literally omitted adminOptions (legacy/mock frame).
      if (allowManage && !hasServerAdminOpts && resolved.kind === 'blocked' && !reasons.length) {
        resolved = {
          kind: city.build ? 'switch' : 'produce',
          actions: [{type: 'PRODUCE', city: cityId, item: entry.item}],
          queueOnlyAction: null,
        }
      }
      if (resolved.kind === 'active') reasons.push('Aktiv')
      else if (allowManage && resolved.kind === 'blocked' && !reasons.length) {
        reasons.push('Voraussetzung nicht erfüllt')
      }

      const isAvailable = resolved.actions.length > 0 || resolved.kind === 'active'
      if (isAvailable) groupHasAvailable = true
      const isClickable = resolved.actions.length > 0
      const specialBadge = (entry.kind === 'Sondereinheit' || entry.kind === 'Sondergebäude') ? ' ★' : ''

      const tile = add(list, 'div', undefined, 'city-build-tile')
      tile.dataset.group = groupTitle
      tile.dataset.available = isAvailable ? '1' : '0'

      const card = add(tile, 'button', undefined,
        'city-menu-build city-quick-chip city-chip-btn' +
          (resolved.kind === 'active' ? ' is-active' : '') +
          (!isAvailable ? ' is-locked' : '')
      )
      card.type = 'button'
      card.title = [
        entry.item + ' (' + entry.kind + ') · ' + costText + ' · kein Gold beim Bau',
        entry.effect,
        forecastText ? 'Ertrag: ' + forecastText.slice(3) : '',
        reasons.length ? 'Status: ' + reasons.join(' · ') : '',
        workBreakdownTitle(factors),
      ].filter(Boolean).join('\n')

      const isUnitGroup = groupTitle === 'Einheiten'
      const unitAsset = isUnitGroup ? window.MeridianScreens?.resolveUnitAsset?.(entry.item, city.c) : null
      const buildingAsset = !isUnitGroup ? resolveBuildingAsset(entry.item) : null
      const thumbSrc = isUnitGroup
        ? (unitAsset?.sprite || window.MeridianScreens?.unitSprite(entry.item, city.c))
        : (buildingAsset?.path ? (buildingAsset.path.startsWith('data:') ? buildingAsset.path : buildingAsset.path + '?v=art2') : null)
      if (thumbSrc) {
        const thumb = add(card, 'img', undefined,
          'city-build-thumb' +
          (isUnitGroup ? '' : (buildingAsset?.isWonder ? ' is-wonder' : ' is-building'))
        )
        thumb.src = thumbSrc
        thumb.alt = ''
        thumb.width = 34
        thumb.height = 34
        thumb.loading = 'lazy'
        thumb.decoding = 'async'
        const fallback = isUnitGroup ? unitAsset?.fallback : buildingAsset?.fallback
        if (fallback) {
          thumb.onerror = () => {
            if (thumb.src !== fallback) thumb.src = fallback
            else thumb.onerror = null
          }
        }
      } else {
        const emblem = add(card, 'span', entry.icon, 'city-build-emblem')
        emblem.setAttribute('aria-hidden', 'true')
      }

      const executeChoice = (mode = 'primary') => {
        if (manageBusy || !allowManage) {
          cityMenuNotice = manageGate.reason || 'Bauauftrag ist momentan nicht verfügbar.'
          renderCityMenu(cityId)
          return
        }
        const foreignNow = isForeignTurn()
        let liveResolved = resolveQuickBuildPlan({
          cityId, city, item: entry.item, options: adminOptions(),
          planLength: foreignNow ? 0 : plan.length, isCultureMode,
        })
        if (!hasServerAdminOpts && liveResolved.kind === 'blocked' && !reasons.length) {
          liveResolved = {
            kind: city.build ? 'switch' : 'produce',
            actions: [{type: 'PRODUCE', city: cityId, item: entry.item}],
            queueOnlyAction: null,
          }
        }
        const nextActions = mode === 'queue' && liveResolved.queueOnlyAction
          ? [liveResolved.queueOnlyAction]
          : liveResolved.actions
        if (!nextActions.length) {
          cityMenuNotice = reasons[0] || 'Der Bauauftrag ist nicht mehr verfügbar.'
          renderCityMenu(cityId)
          return
        }
        executeCivicActions(nextActions, {fromCityMenu: true})
      }

      const body = add(card, 'span', undefined, 'city-chip-body')
      const top = add(body, 'span', entry.item + specialBadge, 'city-chip-name')
      top.dataset.kind = entry.kind
      if (isClickable) {
        card.dataset.action = ''
        card.dataset.admin = '1'
        card.setAttribute('aria-label',
          (resolved.kind === 'switch' ? 'Sofort wechseln zu ' : resolved.kind === 'promote' ? 'Vorziehen: ' : 'Bauen: ') +
          entry.item + ' (' + roundsShort + ', ' + workCost + ' Arbeit)')
        add(body, 'span', roundsShort + ' · ' + workCost + ' Arbeit' + forecastText, 'city-chip-meta')
        const badge = add(card, 'span', resolved.kind === 'switch' ? '↻' : '+', 'city-chip-action-badge')
        badge.setAttribute('aria-hidden', 'true')
        card.onclick = () => executeChoice('primary')
      } else {
        card.disabled = true
        card.setAttribute('aria-disabled', 'true')
        add(body, 'span', roundsShort + ' · ' + workCost + ' Arbeit', 'city-chip-meta')
        const reasonText = resolved.kind === 'active'
          ? '✓ Aktiv'
          : (reasons[0] ? (reasons[0].startsWith('Bereits') || reasons[0].startsWith('Errichtet') ? '✓ ' : '🔒 ') + reasons[0] : 'Gesperrt')
        add(body, 'span', reasonText, 'city-chip-reason' + (resolved.kind === 'active' ? ' is-active' : ''))
      }
      const infoBtn = add(tile, 'button', 'i', 'city-info-btn')
      infoBtn.type = 'button'
      infoBtn.setAttribute('aria-label', 'Details zu ' + entry.item)
      infoBtn.title = 'Details & Effekte: ' + entry.item
      infoBtn.onclick = event => {
        event.stopPropagation()
        openProjectInfoModal(entry.item, {cityId, city})
      }
    }
    groupHeading.dataset.available = groupHasAvailable ? '1' : '0'
  }
  requestAnimationFrame(updateBuildOptionsScrollCues)
}

let cityDioramaCompact = localStorage.getItem('antike.city-diorama-size') === 'compact'

function openProjectInfoModal(name, {cityId = null, city = null} = {}) {
  const modal = $('project-info-modal')
  if (!modal || !name) return
  const liveCity = city || (cityId ? state?.v?.cities?.[cityId] : null)
  const realm = liveCity?.c || viewer()
  const unitAsset = (state?.units?.[name] || state?.catalogs?.[realm]?.units?.[name])
    ? window.MeridianScreens?.resolveUnitAsset?.(name, realm)
    : null
  const model = buildProjectInfoModel(name, {
    state,
    city: liveCity,
    realm,
    unitAsset,
  })
  modal.classList.toggle('is-wonder', model.isWonder)
  write('project-info-category', model.category)
  write('project-info-era', model.era)
  write('project-info-title', model.name)
  write('project-info-desc', model.description)
  const img = $('project-info-image')
  if (img) {
    img.src = model.image && !model.image.startsWith('data:') ? model.image + '?v=art2' : model.image
    img.alt = model.name
    img.onerror = () => {
      if (img.src !== model.fallback) img.src = model.fallback
      else img.onerror = null
    }
  }
  const quick = $('project-info-quick')
  if (quick) {
    quick.replaceChildren()
    if (model.workCost != null) add(quick, 'span', model.workCost + ' Arbeit', 'project-info-pill')
    add(quick, 'span', model.requiredTech ? 'Tech: ' + model.requiredTech : 'Ohne Forschung', 'project-info-pill')
  }
  const tbody = $('project-info-effects')?.querySelector('tbody')
  if (tbody) {
    tbody.replaceChildren()
    for (const row of model.effects) {
      const tr = add(tbody, 'tr')
      add(tr, 'td', row.label)
      add(tr, 'td', row.value)
    }
  }
  const condList = $('project-info-conditions')
  if (condList) {
    condList.replaceChildren()
    for (const cond of model.conditions) add(condList, 'li', cond)
  }

  const buildBtn = $('project-info-build')
  const queueBtn = $('project-info-queue')
  const hintEl = $('project-info-action-hint')
  const setModalHint = (text, isError = false) => {
    if (!hintEl) return
    hintEl.textContent = text || ''
    hintEl.hidden = !text
    hintEl.classList.toggle('is-error', Boolean(isError))
  }

  const evaluateBuildState = () => {
    const currentCity = cityId ? state?.v?.cities?.[cityId] : liveCity
    if (!cityId || !currentCity || currentCity.c !== viewer()) {
      return {
        ui: resolveProjectInfoBuildAction({name}),
        manageGate: {allowed: false, reason: ''},
        isCultureMode: Boolean(state?.v?.culture),
        hasServerAdminOpts: Array.isArray(state?.v?.adminOptions),
        reasons: [],
      }
    }
    const isCultureMode = Boolean(state?.v?.culture)
    const isDiseaseMode = Boolean(currentCity.disease || state?.v?.disease?.enabled)
    const town = state?.v?.culture?.towns?.[cityId] || null
    const faction = state?.v?.civs?.[currentCity.c] || (currentCity.c === state?.player ? state?.v?.economy : undefined)
    const techs = faction?.tech || []
    const wondersBuilt = state?.v?.wondersBuilt || state?.wondersBuilt || {}
    const cityTileMap = new Map([
      ...(state?.v?.exploredTiles || []).map(([index, kind]) => [index, kind]),
      ...(state?.v?.tiles || []).map(([index, kind]) => [index, kind]),
    ])
    const cityTerrain = Number.isInteger(currentCity.p) ? (cityTileMap.get(currentCity.p) || null) : null
    const neighborTerrains = state?.grid && Number.isInteger(currentCity.p)
      ? adjacentCells(state.grid, currentCity.p).map(q => cityTileMap.get(q)).filter(Boolean)
      : []

    const reasons = []
    if (model.requiredTech && !techs.includes(model.requiredTech)) {
      reasons.push('Benötigt ' + model.requiredTech)
    }
    for (const r of buildingBlockReasons({
      item: name,
      kind: model.category,
      city: currentCity,
      town,
      allCities: state?.v?.cities || {},
      cityTerrain,
      neighborTerrains,
      hasEstuary: hasEstuary(currentCity.p),
      isCultureMode,
      isDiseaseMode,
    })) {
      if (!reasons.includes(r)) reasons.push(r)
    }

    const manageGate = canManageOwnCity({
      mode: state.mode,
      winner: state.winner,
      n: state.n,
      head,
      player: state.player,
      city: currentCity,
    })
    const hasServerAdminOpts = Array.isArray(state?.v?.adminOptions)
    const foreignNow = isForeignTurn()
    let resolved = resolveQuickBuildPlan({
      cityId,
      city: currentCity,
      item: name,
      options: adminOptions(),
      planLength: foreignNow ? 0 : plan.length,
      isCultureMode,
    })
    if (manageGate.allowed && !hasServerAdminOpts && resolved.kind === 'blocked' && !reasons.length) {
      resolved = {
        kind: currentCity.build ? 'switch' : 'produce',
        actions: [{type: 'PRODUCE', city: cityId, item: name}],
        queueOnlyAction: null,
      }
    }
    const workPerTurn = cityWorkPerTurn(currentCity)
    const rounds = model.workCost != null ? productionRounds(model.workCost, workPerTurn) : null
    const roundsShort = rounds === null ? '' : (rounds === 0 ? '1R' : rounds + 'R')

    const ui = resolveProjectInfoBuildAction({
      name,
      isWonder: model.isWonder,
      isUnit: model.isUnit,
      cityId,
      city: currentCity,
      resolved,
      roundsShort,
      manageGate,
      blockReasons: reasons,
      wondersBuilt,
      profileName,
    })
    return {ui, manageGate, isCultureMode, hasServerAdminOpts, reasons}
  }

  const dispatchModalOrder = mode => {
    const live = evaluateBuildState()
    if (manageBusy || !live.manageGate.allowed) {
      setModalHint(live.manageGate.reason || 'Bauauftrag wird gerade aktualisiert – bitte kurz warten.', true)
      return
    }
    const nextActions = mode === 'queue' && live.ui.queueAction
      ? [live.ui.queueAction]
      : live.ui.actions
    if (!nextActions.length) {
      setModalHint(live.ui.hint || 'Der Bauauftrag ist nicht mehr verfügbar (Zug/Status geändert).', true)
      return
    }
    modal.close()
    executeCivicActions(nextActions, {fromCityMenu: true})
  }

  const initial = evaluateBuildState()
  if (buildBtn) {
    buildBtn.hidden = !initial.ui.visible
    buildBtn.disabled = initial.ui.disabled
    buildBtn.textContent = initial.ui.label || 'Bauauftrag setzen'
    buildBtn.title = initial.ui.title || ''
    buildBtn.onclick = () => dispatchModalOrder('primary')
  }
  if (queueBtn) {
    queueBtn.hidden = !initial.ui.queueAction
    queueBtn.disabled = !initial.ui.queueAction
    queueBtn.onclick = () => dispatchModalOrder('queue')
  }
  setModalHint(initial.ui.hint, false)

  window.sfx?.play?.('click')
  if (!modal.open) modal.showModal()
  if (buildBtn && !buildBtn.hidden && !buildBtn.disabled) buildBtn.focus()
  else $('project-info-ok')?.focus()
}

if ($('project-info-modal')) {
  const closeInfo = () => $('project-info-modal').close()
  $('project-info-close')?.addEventListener('click', closeInfo)
  $('project-info-ok')?.addEventListener('click', closeInfo)
  $('project-info-modal').addEventListener('click', event => {
    if (event.target === $('project-info-modal')) closeInfo()
  })
}

function renderCityDiorama(cityId, city, town) {
  const host = $('city-diorama')
  if (!host) return
  host.replaceChildren()
  const dialog = $('city-menu')
  if (dialog) dialog.dataset.dioramaSize = cityDioramaCompact ? 'compact' : 'large'
  const model = buildCityViewModel({
    cityId,
    city,
    town,
    round: state.round,
    grid: state.grid || {width: state.v.width || 9, height: state.v.width || 9, layout: 'square'},
    tiles: state.v.tiles || [],
    exploredTiles: state.v.exploredTiles || [],
    tileYields: state.v.tileYields || {},
    defaultYields: state.yields || {},
    improvements: state.v.improvements || {},
    roads: state.v.roads || {},
    resources: state.v.resources || {},
    plan,
    planStartUnits,
    units: state.v.units || {},
    wonders: state.wonders || {},
  })
  if (!model) return
  const visual = add(host, 'div', undefined, 'city-diorama-visual')

  // Priority A: Dedicated 3D offscreen oblique city snapshot from world.js
  const sceneCanvas = document.createElement('canvas')
  sceneCanvas.className = 'city-scene-canvas'
  sceneCanvas.setAttribute('role', 'img')
  sceneCanvas.setAttribute('aria-label', '3D-Stadtansicht und Umland von ' + model.name)
  const buildingAnchors = [
    {id: 'core:Stadtkern', name: 'Stadtkern', icon: '🏛', dx: 0, dz: -0.05, lift: 0.56, isCore: true},
    ...model.buildingLayers,
  ]
  const dialogW = $('city-menu')?.clientWidth || Math.min(1260, window.innerWidth - 24)
  const snapW = Math.max(640, Math.min(1240, Math.round(dialogW - 24)))
  const snapH = cityDioramaCompact
    ? Math.max(128, Math.min(166, Math.round(window.innerHeight * 0.16)))
    : Math.max(196, Math.min(286, Math.round(window.innerHeight * 0.27)))
  const snap = world?.snapshotCity?.(city.p, sceneCanvas, {
    width: snapW,
    height: snapH,
    ringCells: model.ringTiles.slice(1).map(t => t.cell),
    buildingAnchors,
  })

  if (snap?.ok) {
    visual.dataset.renderMode = snap.mode
    const stage = add(visual, 'div', undefined, 'city-scene-stage')
    stage.append(sceneCanvas)
    const overlay = add(stage, 'div', undefined, 'city-scene-overlay')
    const workProgress = city.build
      ? (city.work || 0) + ' / ' + productionRequirement(city) + ' Arbeit'
      : ''
    const placed = layoutCitySceneOverlays({
      buildingProjections: snap.buildingProjections || [],
      ringProjections: snap.ringProjections || [],
      ringTiles: model.ringTiles,
      cityName: model.name,
      pop: model.pop,
      buildingEffects: state.buildingEffects || {},
      wonderEffects: state.wonderEffects || {},
      workProgress,
      width: snapW,
      height: snapH,
    })

    for (const item of placed) {
      if (item.kind === 'building') {
        const pin = add(overlay, 'span', item.text,
          'city-scene-pin' +
            (item.compact ? ' is-compact' : '') +
            (item.underConstruction ? ' is-construction' : '') +
            (item.isWonder ? ' is-wonder' : '') +
            (item.isCore ? ' is-core' : '')
        )
        pin.style.left = item.leftPct + '%'
        pin.style.top = item.topPct + '%'
        pin.title = item.tooltip
        pin.setAttribute('aria-label', item.tooltip)
        pin.tabIndex = 0
        if (item.compact) pin.dataset.label = item.name
      } else {
        const pill = add(overlay, 'div', undefined,
          'city-scene-sector' + (item.underConstruction ? ' is-construction' : ''))
        pill.style.left = item.leftPct + '%'
        pill.style.top = item.topPct + '%'
        pill.title = item.tooltip
        pill.setAttribute('aria-label', item.tooltip)
        pill.tabIndex = 0
        if (item.tfIcons) add(pill, 'span', item.tfIcons, 'city-sector-tf')
        for (const g of item.yieldGroups) add(pill, 'span', g.pips, 'city-sector-yield')
      }
    }
  } else {
    // Fallback B: Full-width perspective 2.5D landscape & city panorama (zero hexagons)
    visual.dataset.renderMode = '2d-diorama'
    visual.innerHTML = renderCityDioramaSvg(model)
  }

  const citizensBar = add(host, 'div', undefined, 'city-citizens-strip')
  citizensBar.setAttribute('aria-label', 'Bürger und Spezialisten')
  add(citizensBar, 'span', 'Bürger (' + model.pop + '):', 'muted')
  const specActions = canManageOwnRealm() ? adminOptions().filter(a => a.type === 'SPECIALIST' && a.city === cityId) : []
  const addSpecAction = specActions.find(a => a.delta === 1) || null
  for (const citizen of model.citizens) {
    const face = citizen.isSpecialist ? '🎓' : citizen.mood === 'happy' ? '🙂' : citizen.mood === 'unhappy' ? '😠' : '🧑'
    const labelText = face + (citizen.isSpecialist ? ' ' + citizen.role : '')
    const removeAction = citizen.isSpecialist
      ? specActions.find(a => a.delta === -1 && a.role === citizen.role)
      : null
    const clickAction = citizen.isSpecialist ? removeAction : addSpecAction
    if (clickAction) {
      const btn = add(citizensBar, 'button', labelText, 'city-citizen-badge is-clickable is-' + citizen.mood)
      btn.type = 'button'
      btn.dataset.admin = '1'
      btn.title = citizen.isSpecialist
        ? citizen.role + ' · Klick: wieder auf Felder einteilen'
        : citizen.role + ' · ' + ({happy: 'zufrieden', unhappy: 'unruhig', content: 'ausgeglichen'}[citizen.mood]) +
          ' · Klick: als ' + clickAction.role + ' einsetzen'
      btn.onclick = () => {
        const foreign = isForeignTurn()
        if ((foreign ? manageBusy : busy) || !canManageOwnRealm() || (!foreign && plan.length >= 8)) return
        executeCivicActions([clickAction], {fromCityMenu: true})
      }
    } else {
      const badge = add(citizensBar, 'span', labelText, 'city-citizen-badge is-' + citizen.mood)
      badge.title = citizen.role + ' · ' + ({happy: 'zufrieden', unhappy: 'unruhig', content: 'ausgeglichen'}[citizen.mood])
    }
  }
  if (town?.slots) {
    add(citizensBar, 'small', 'Spez. ' + (city.specialists?.length || 0) + '/' + town.slots, 'city-spec-count')
  }
  const sizeToggle = add(citizensBar, 'button',
    cityDioramaCompact ? 'Ansicht: Kompakt' : 'Ansicht: Groß',
    'city-diorama-toggle'
  )
  sizeToggle.id = 'city-diorama-toggle'
  sizeToggle.type = 'button'
  sizeToggle.title = 'Obere Stadtansicht zwischen groß und kompakt umschalten'
  sizeToggle.onclick = () => {
    cityDioramaCompact = !cityDioramaCompact
    localStorage.setItem('antike.city-diorama-size', cityDioramaCompact ? 'compact' : 'large')
    renderCityDiorama(cityId, city, town)
    requestAnimationFrame(updateBuildOptionsScrollCues)
  }
}

function renderCityMenu(cityId) {
  const city = state.v.cities?.[cityId]
  if (!city || city.c !== viewer()) return false
  const maxHp = city.maxHp || cityMaxHp(city.c)
  const income = city.income || [0, 0, 0, 0]
  const town = state.v.culture?.towns?.[cityId]
  const foodTarget = town?.threshold ?? city.pop * 12
  const growth = town?.growth ?? income[0]
  const growthTurns = growth > 0
    ? Math.ceil(Math.max(0, foodTarget - city.food) / growth)
    : null
  const productionCostValue = productionRequirement(city)
  const workPerTurn = cityWorkPerTurn(city)
  const remainingWork = Math.max(0, productionCostValue - (city.work || 0))
  const productionTurns = productionRounds(remainingWork, workPerTurn)

  const cityReq = firstCityProductionRequired()
  const lockedByRound1 = Boolean(cityReq.required && cityReq.cityId === cityId)
  const myCities = ownCityIds(state.v.cities || {}, viewer())
  const prevBtn = $('city-prev')
  const nextBtn = $('city-next')
  if (prevBtn && nextBtn) {
    prevBtn.disabled = lockedByRound1 || myCities.length <= 1
    nextBtn.disabled = lockedByRound1 || myCities.length <= 1
  }
  const closeBtn = $('city-menu-close')
  if (closeBtn) {
    closeBtn.disabled = lockedByRound1
    closeBtn.title = lockedByRound1 ? cityReq.reason : 'Stadtmenü schließen (Escape)'
  }
  const banner = $('city-round1-banner')
  if (banner) {
    const needsBuild = canManageOwnRealm() && openProduction.includes(cityId)
    banner.hidden = !lockedByRound1 && !needsBuild
    banner.textContent = lockedByRound1
      ? cityReq.reason + ' Wähle unten ein Bauprojekt, um den Stadtbildschirm zu verlassen.'
      : needsBuild ? 'Produktion offen · Bauauftrag wählen' : ''
  }

  $('city-menu-title').textContent = town && city.name ? profileName(city.c) + ' · ' + city.name : cityName(city)
  const econ = economy()
  $('city-menu-meta').textContent =
    'Antike · R' + state.round + ' · Pop ' + city.pop + ' · ' + city.hp + '/' + maxHp + ' LP' +
    (econ ? ' · ' + econ.gold + ' Gold' : '')

  const supply = state.v.citySupply?.[cityId]
  const headerData = formatCityHeaderData({
    city, town, citySupply: supply, empireSupply: state.v.supply || {},
  })
  const headerRes = $('city-header-resources')
  if (headerRes) {
    headerRes.replaceChildren()
    const shown = headerData.resources.slice(0, 6)
    if (!shown.length) {
      add(headerRes, 'span', 'Keine Ressourcen', 'city-res-empty')
    } else {
      for (const r of shown) {
        const pill = add(headerRes, 'span', resourceName(r.name) + ' ×' + r.count,
          'city-res-pill' + (r.local ? ' is-local' : ''))
        pill.title = r.name + (r.local ? ' (lokal in dieser Stadt)' : ' (im Reich)')
      }
    }
  }
  const headerCul = $('city-header-culture')
  if (headerCul) {
    headerCul.replaceChildren()
    if (headerData.hasCulture) {
      add(headerCul, 'strong', '♜ ' + headerData.culture + ' (+' + headerData.rate + '/R)')
      add(headerCul, 'small', headerData.borderTurns != null
        ? 'Grenze in ' + headerData.borderTurns + 'R'
        : headerData.nextBorder != null ? 'Ziel: ' + headerData.nextBorder : '–')
    } else {
      add(headerCul, 'small', 'Feld ' + (city.p ?? '–'))
    }
  }
  renderCityDiorama(cityId, city, town)

  const cityViewModel = buildCityViewModel({
    cityId,
    city,
    town,
    round: state.round,
    grid: state.grid || {width: state.v.width || 9, height: state.v.width || 9, layout: 'square'},
    tiles: state.v.tiles || [],
    exploredTiles: state.v.exploredTiles || [],
    tileYields: state.v.tileYields || {},
    defaultYields: state.yields || {},
    improvements: state.v.improvements || {},
    roads: state.v.roads || {},
    resources: state.v.resources || {},
    plan,
    planStartUnits,
    units: state.v.units || {},
    wonders: state.wonders || {},
  })
  const foodReport = explainCityFoodAndGrowth({
    city,
    town,
    economyPolicy: econ?.economy_policy || 'BALANCED',
    ringTiles: cityViewModel?.ringTiles || [],
    wondersBuilt: state.v.wondersBuilt || {},
  })
  const deficitInfo = describeDeficitStatus(state.v.economySummary)

  // Compact middle 2x2 KPI cockpit (growth/tile, culture/border, mood/defense, yields/balance)
  const cockpitEl = $('city-cockpit')
  if (cockpitEl && !town) cockpitEl.hidden = false
  const kpiHost = $('city-cockpit-kpis')
  const foodToneClass = foodReport?.tone === 'negative' ? ' is-negative' : foodReport?.tone === 'stalled' ? ' is-stalled' : ''
  if (kpiHost) {
    kpiHost.replaceChildren()
    const addKpi = (label, value, sub, extraClass = '', tooltip = '') => {
      const tile = add(kpiHost, 'div', undefined, ('city-cockpit-kpi ' + extraClass).trim())
      add(tile, 'span', label, 'city-cockpit-kpi-label')
      add(tile, 'strong', value, 'city-cockpit-kpi-value')
      add(tile, 'small', sub, 'city-cockpit-kpi-sub')
      if (tooltip) tile.title = tooltip
      return tile
    }
    addKpi(
      'Wachstum & Feld',
      city.food + ' / ' + foodTarget + ' (' + (growth >= 0 ? '+' : '') + growth + '/R)',
      growthTurns != null ? 'Wachstum in ' + growthTurns + 'R' : (foodReport?.headline || 'Stagniert'),
      foodToneClass,
      foodReport?.tooltip || ''
    )
    addKpi(
      headerData.hasCulture ? 'Kultur & Grenze' : 'Lage & Größe',
      headerData.hasCulture
        ? '♜ ' + headerData.culture + ' (+' + headerData.rate + '/R)'
        : 'Feld ' + (city.p ?? '–'),
      headerData.hasCulture
        ? (headerData.borderTurns != null
            ? 'Grenze in ' + headerData.borderTurns + 'R'
            : headerData.nextBorder != null ? 'Ziel ' + headerData.nextBorder : '–')
        : 'Pop ' + city.pop
    )
    addKpi(
      town ? 'Stimmung & Schutz' : 'Schutz & Bevölkerung',
      town
        ? 'Zufrieden ' + (town.happiness > 0 ? '+' : '') + town.happiness + ' · Stab ' + (town.stability > 0 ? '+' : '') + town.stability
        : 'Stadt-LP ' + city.hp + '/' + maxHp,
      town
        ? 'Kapazität ' + city.pop + '/' + town.capacity + ' · LP ' + city.hp + '/' + maxHp
        : 'Bevölkerung ' + city.pop
    )
    addKpi(
      'Erträge & Bilanz',
      '⚒ +' + (income[1] || 0) + ' · 🪙 +' + (income[2] || 0) + ' · 📜 +' + (income[3] || 0),
      town
        ? 'Unterhalt −' + town.upkeep + ' G/R'
        : (supply?.bonus?.some(Boolean) ? 'Bonus ' + yields(supply.bonus) : '–')
    )
  }

  const cityStats = $('city-menu-yields')
  cityStats.replaceChildren()
  const foodStat = add(cityStats, 'div', undefined, 'city-menu-stat' + foodToneClass)
  if (foodReport?.tooltip) foodStat.title = foodReport.tooltip
  add(foodStat, 'span', 'Nahrungs-Vorrat', 'city-menu-stat-label')
  add(foodStat, 'strong', city.food + ' / ' + foodTarget + ' Nahrung')
  addBar(foodStat, city.food, foodTarget, 'progress-food')
  if (foodReport?.summaryLine && (foodReport.deductions?.length || foodToneClass)) {
    add(foodStat, 'small', foodReport.summaryLine, 'city-food-factors' + foodToneClass)
  }

  const factors = workFactors(cityId)
  const breakdown = workBreakdownText(factors)
  const workStat = add(cityStats, 'div', undefined, 'city-menu-stat')
  add(workStat, 'span', 'Produktion / Arbeit', 'city-menu-stat-label')
  add(workStat, 'strong', '+' + (income[1] || 0) + ' Arbeit/R')
  if (breakdown) {
    const hint = add(workStat, 'small', breakdown, 'city-work-factors')
    hint.title = workBreakdownTitle(factors)
  }

  const tradeStat = add(cityStats, 'div', undefined, 'city-menu-stat')
  add(tradeStat, 'span', 'Handel & Haushalt', 'city-menu-stat-label')
  add(tradeStat, 'strong', '🪙 +' + (income[2] || 0) + ' · 📜 +' + (income[3] || 0))
  const tradeNotes = []
  if (town) tradeNotes.push('Netto ' + signedGold((income[2] || 0) - town.upkeep) + ' G/R')
  if (supply?.bonus?.some(Boolean)) tradeNotes.push('Bonus ' + yields(supply.bonus))
  if (tradeNotes.length) add(tradeStat, 'small', tradeNotes.join(' · '))

  const active = $('city-menu-active')
  active.replaceChildren()
  if (city.build) {
    const activeIcon = state.units?.[city.build]
      ? (window.MeridianScreens?.unitIcon(city.build) || '⚔')
      : (monumentIcon(city.build) || window.MeridianScreens?.buildingIcon(city.build) || '🏛')
    const headRow = add(active, 'div', undefined, 'city-active-head')
    add(headRow, 'strong', activeIcon + ' ' + city.build)
    add(headRow, 'span',
      productionTurns === null ? '∞' : productionTurns === 0 ? 'fertig' : productionTurns + 'R',
      'city-active-turns')
    const gridData = buildProductionProgressGrid(city.work || 0, productionCostValue, 16)
    const shieldGrid = add(active, 'div', undefined, 'city-shield-grid')
    shieldGrid.setAttribute('role', 'progressbar')
    shieldGrid.setAttribute('aria-valuemin', '0')
    shieldGrid.setAttribute('aria-valuemax', String(productionCostValue))
    shieldGrid.setAttribute('aria-valuenow', String(city.work || 0))
    shieldGrid.title = (city.work || 0) + ' / ' + productionCostValue + ' Arbeit (' + gridData.pct + '%)'
    for (let sIdx = 0; sIdx < gridData.total; sIdx += 1) {
      add(shieldGrid, 'span', '', 'city-shield-cell' + (sIdx < gridData.filled ? ' is-filled' : ''))
    }
    const metaRow = add(active, 'div', undefined, 'city-active-meta')
    add(metaRow, 'span', (city.work || 0) + ' / ' + productionCostValue + ' Arbeit (+' + workPerTurn + '/R)')
    const rushAction = options().find(item => item.type === 'RUSH_BUY' && item.city === cityId)
    if (rushAction) {
      const advisorRow = state.v.economyAdvisor?.cities?.find(row => row.id === cityId)
      const rushCost = advisorRow?.rush_cost ?? Math.ceil(remainingWork / 2)
      const rush = add(metaRow, 'button', '⚡ ' + rushCost + 'G')
      rush.type = 'button'
      rush.title = 'Beschleunigen · Restliche ' + (advisorRow?.work_remaining ?? remainingWork) +
        ' Arbeit sofort für ' + rushCost + ' Gold abschließen'
      rush.onclick = () => {
        const current = options().find(item => item.type === 'RUSH_BUY' && item.city === cityId)
        if (!current || busy || !atLiveTurn()) {
          write('msg', 'Beschleunigen ist nicht mehr verfügbar.')
          renderCityMenu(cityId)
          return
        }
        preview([...plan, current])
        dismissCityMenu()
      }
    } else if (state.wonders?.[city.build] && remainingWork > 0) {
      add(metaRow, 'small', 'Weltwunder: kein Gold-Kauf', 'muted')
    } else if (deficitInfo.goldLocked && remainingWork > 0) {
      add(metaRow, 'small', '🔒 Gold gesperrt', 'high-alert')
    }
  } else {
    add(active, 'strong', 'Produktion offen')
    add(active, 'span', cityMenuWasQueued && cityMenuId === cityId
      ? 'Letzter Auftrag abgeschlossen – unten direkt wählen.'
      : 'Wähle unten per Klick einen Bauauftrag.', 'city-menu-production-turns')
  }
  renderBuildRecommendations($('city-recommendations'), {
    cityId, city, recommendations: state.v.buildRecommendations?.[cityId],
    options: adminOptions(), add,
    resolveUnit: window.MeridianScreens?.resolveUnitAsset,
    start(action) {
      if (cityMenuId !== cityId || manageBusy || !canManageOwnRealm() ||
          state.v.cities?.[cityId]?.build || !openProduction.includes(cityId)) return
      if (targetsUncommittedCity([action], persistedCityIds, plan)) {
        executeCivicActions([action], {fromCityMenu: true})
      } else {
        dispatchAdminActions([action], {fromCityMenu: true})
      }
    },
  })
  renderCityProductionOptions(cityId, city)

  const buildings = $('city-menu-buildings')
  buildings.replaceChildren()
  const appendBuildingTile = (name, isWonder) => {
    const asset = resolveBuildingAsset(name)
    const li = add(buildings, 'li', undefined, 'city-bldg-row' + (isWonder ? ' is-wonder' : ''))
    const thumb = add(li, 'img', undefined, 'city-bldg-thumb')
    thumb.src = asset.path && !asset.path.startsWith('data:') ? asset.path + '?v=art2' : asset.path
    thumb.alt = ''
    thumb.width = 36
    thumb.height = 36
    thumb.loading = 'lazy'
    thumb.decoding = 'async'
    thumb.onerror = () => {
      if (thumb.src !== asset.fallback) thumb.src = asset.fallback
      else thumb.onerror = null
    }
    const body = add(li, 'div', undefined, 'city-bldg-body')
    add(body, 'span', name, 'city-bldg-name')
    const eff = isWonder ? state.wonderEffects?.[name] : state.buildingEffects?.[name]
    if (eff) add(body, 'small', eff, 'city-bldg-eff')
    const infoBtn = add(li, 'button', 'i', 'city-info-btn')
    infoBtn.type = 'button'
    infoBtn.setAttribute('aria-label', 'Details zu ' + name)
    infoBtn.title = 'Details & Effekte: ' + name
    infoBtn.onclick = event => {
      event.stopPropagation()
      openProjectInfoModal(name, {cityId, city})
    }
  }
  if (city.buildings?.length) {
    for (const building of city.buildings) appendBuildingTile(building, false)
  } else if (!city.wonders?.length) {
    add(buildings, 'li', 'Keine Gebäude', 'muted')
  }
  if (city.wonders?.length) {
    for (const wonder of city.wonders) appendBuildingTile(wonder, true)
  }

  const luxuryBox = $('city-menu-luxury')
  if (luxuryBox) {
    luxuryBox.replaceChildren()
    const luxList = headerData.resources.filter(r => r.category === 'luxury')
    const luxCount = luxList.length
    if (luxCount) {
      const chips = add(luxuryBox, 'div', undefined, 'city-lux-chips')
      for (const r of luxList) {
        add(chips, 'span', resourceName(r.name), 'city-lux-pill')
      }
      add(luxuryBox, 'small', 'Luxus-Zufriedenheit: +' + Math.min(3, luxCount), 'muted')
    } else {
      add(luxuryBox, 'small', 'Keine Luxusgüter erschlossen', 'muted')
    }
    const activeDeals = (state.v.contracts || []).filter(d => d.active)
    if (activeDeals.length) {
      add(luxuryBox, 'small', activeDeals.length + (activeDeals.length === 1 ? ' aktiver Handelsvertrag' : ' aktive Handelsverträge'), 'high-effect')
    }
  }

  const garrison = $('city-menu-garrison')
  garrison.replaceChildren()
  const units = Object.entries(state.v.units || {}).filter(([, unit]) =>
    unit.p === city.p && unit.c === city.c
  )
  if (!units.length) {
    add(garrison, 'p', 'Keine Garnison.', 'muted')
  } else {
    for (const [unitId, unit] of units) {
      const icon = window.MeridianScreens?.unitIcon(unit.k) || '⚔'
      add(garrison, 'p', icon + ' ' + unit.k + ' (' + unitId + ') · ' + unit.hp + '/' +
        (unit.maxHp ?? (unitMaxHp(unit.k) + (unit.bonus_hp || 0))) + ' LP' + (unit.fortified ? ' · 🛡' : ''), 'city-garrison-row')
    }
  }
  const healthSection = $('city-menu-health-summary')
  const healthBody = $('city-menu-health-body')
  if (healthSection && healthBody) {
    healthBody.replaceChildren()
    const dState = diseaseState(city)
    if (dState || town) {
      healthSection.hidden = false
      if (town) add(healthBody, 'small', 'Gesundheit ' + town.health + ' · Stabilität ' + (town.stability > 0 ? '+' : '') + town.stability)
      const advice = healthAdvice(city)
      if (advice) add(healthBody, 'div', advice, 'health-advice')
      if (dState) add(healthBody, 'small', ' · Seuche: ' + phaseText(dState), dState.phase === 'crisis' ? 'high-alert' : 'muted')
    } else {
      healthSection.hidden = true
    }
  }
  showHighCity({state, cityId, city, town, options: adminOptions(), add, addBar, actionButton,
    planLength: isForeignTurn() ? 0 : plan.length, isForeignTurn: isForeignTurn(),
    cityNotice: cityMenuNotice, onTabChange: () => { cityMenuNotice = ''; updateBuildOptionsScrollCues() },
    resourceName, yields, productionText, maxHp, income, growthTurns,
    foodReport, portrait:leaderPortraits[city.c], color:colors[city.c], undo:undoLastAction})
  return true
}

function openCityMenu(cityId, fromQueue = false) {
  const city = state?.v.cities?.[cityId]
  const dialog = $('city-menu')
  if (!city || city.c !== viewer() || anotherDialogIsOpen()) return false
  if (dialog.open) return cityMenuId === cityId
  const wasPending = pendingCityMenus.includes(cityId)
  if (!fromQueue && wasPending) {
    pendingCityMenus = pendingCityMenus.filter(id => id !== cityId)
  }
  cityMenuId = cityId
  cityMenuNotice = ''
  dialog.dataset.page = 'Übersicht'
  dialog.dataset.group = 'Verfügbar'
  dialog.querySelector('.city-menu-shell').scrollTop = 0
  cityMenuWasQueued = fromQueue || wasPending || (canManageOwnRealm() && openProduction.includes(cityId))
  selected = city.p
  showMap(true)
  showOrders()
  controls()
  if (!renderCityMenu(cityId)) return false
  dialog.showModal()
  updateBuildOptionsScrollCues()
  $('city-menu-close').focus()
  if (cityMenuWasQueued) focusBuildPicker()
  const gateStatus = round1GateState()
  if (gateStatus.active && gateStatus.cityId === cityId) recordRound1MenuOpened('city')
  return true
}

function dismissCityMenu() {
  if (!cityMenuId) return
  const cityReq = firstCityProductionRequired()
  if (cityReq.required && cityReq.cityId === cityMenuId) {
    write('msg', cityReq.reason)
    window.sfx?.play('deny')
    renderCityMenu(cityMenuId)
    return
  }
  const closingId = cityMenuId
  if (cityMenuWasQueued) {
    pendingCityMenus = pendingCityMenus.filter(id => id !== closingId)
  }
  cityMenuClosingId = closingId
  cityMenuId = null
  cityMenuWasQueued = false
  if ($('city-menu').open) $('city-menu').close()
  else scheduleNextCityMenu()
}

function openNextCityMenu() {
  if (!pendingCityMenus.length || manageBusy || !canManageOwnRealm() || $('start-screen').hidden === false ||
      $('city-menu').open || anotherDialogIsOpen()) return
  openCityMenu(pendingCityMenus[0], true)
}

// Also resume after dialogs that have no dedicated city-menu close handler.
document.addEventListener('close', scheduleNextCityMenu, true)

function scheduleNextCityMenu() {
  if (cityMenuScheduled) return
  cityMenuScheduled = true
  queueMicrotask(() => {
    cityMenuScheduled = false
    openNextCityMenu()
  })
}

function showMap(focus = false) {
  const {v} = state
  const grid = state.grid || {width: v.width || 9, height: v.width || 9, layout: 'square'}
  const tiles = v.tiles || []
  const exploredTiles = v.exploredTiles || []
  const canCommand = atLiveTurn() && plan.length < 8
  const validOpts = canCommand
    ? options().filter(a => a.type !== 'END_TURN' && !(a.other && plan.some(item => item.other === a.other)))
    : []
  const readyCells = []
  const skippedCells = []
  const focusCells = []
  const draggableCells = new Set()
  const draggableUnits = new Map()
  for (const [uid, unit] of Object.entries(v.units || {})) {
    if (unit.c === state.player && unitCycle.skippedUnits.has(uid) && !unit.used) {
      skippedCells.push(unit.p)
    }
  }
  for (const action of validOpts) {
    const unit = action.unit && v.units?.[action.unit]
    if (unit) {
      if (isFreeManualUnit(action.unit, unit)) {
        readyCells.push(unit.p)
        focusCells.push(unit.p)
      }
    }
    if (action.unit && ['MOVE', 'ATTACK', 'FOUND_CITY'].includes(action.type) && v.units?.[action.unit]) {
      if (unit.p === selected && unitCycle.selectedUnitId && action.unit !== unitCycle.selectedUnitId) continue
      draggableCells.add(unit.p)
      draggableUnits.set(v.units[action.unit].p, {
        cell: v.units[action.unit].p,
        id: action.unit,
        c: v.units[action.unit].c,
      })
    } else if (action.type === 'PRODUCE') {
      readyCells.push(Number(action.city))
      focusCells.push(Number(action.city))
    }
  }
  const directTargets = new Map()
  const atlasTargets = []
  unitStack = pruneStack(unitStack, v.units || {}, selected, state.player)
  const siteOrders = tileOrders(validOpts, v.units || {}, selected, unitCycle.selectedUnitId)
  const founding = siteOrders.find(a => a.type === 'FOUND_CITY')
  if (canCommand && selected !== null) {
    if (founding) atlasTargets.push({cell: selected, kind: 'found', action: founding, label: describeAction(founding)})
    if (unitStack.length >= 2) {
      for (const dest of commonMoveTargets(unitStack, validOpts)) {
        const stackAction = buildStackMoveAction(unitStack, dest)
        if (!stackAction) continue
        const entry = {
          cell: dest,
          kind: 'move',
          action: stackAction,
          label: describeAction(stackAction),
        }
        directTargets.set(dest, entry)
        atlasTargets.push(entry)
      }
    } else {
      const preferredId = unitStack[0] || unitCycle.selectedUnitId
      const unitsOnTile = Object.entries(v.units || {}).filter(([, u]) => u.p === selected && u.c === state.player)
      const activeId = (preferredId && unitsOnTile.some(([id]) => id === preferredId))
        ? preferredId
        : (unitsOnTile.find(([id]) => isFreeManualUnit(id))?.[0] || unitsOnTile[0]?.[0] || null)
      const cargo = navalCargoState(activeId, v.units, validOpts)
      for (const action of validOpts) {
        if (!action.unit || v.units?.[action.unit]?.p !== selected) continue
        if (activeId && action.unit !== activeId && unitsOnTile.length > 1) continue
        const targetCell = resolveTargetCell(action, v)
        if (targetCell === undefined) continue
        if (action.type === 'MOVE' || action.type === 'ATTACK') {
          const preview = action.type === 'ATTACK' ? combatPreviewForAction(action, v) : null
          const entry = {
            cell: targetCell,
            kind: action.type === 'MOVE' ? 'move' : 'attack',
            action,
            preview,
            label: preview ? describeAction(action) + ' · ' + preview.summary : describeAction(action),
          }
          directTargets.set(targetCell, entry)
          atlasTargets.push(entry)
        }
      }
      for (const entry of navalCommands(cargo, v.units)) {
        // Preserve attacks and ordinary moves into friendly ports.
        if (!entry.key || directTargets.has(entry.cell) || entry.cell === selected) continue
        directTargets.set(entry.cell, entry)
        atlasTargets.push(entry)
      }
    }
  }
  const ownCities = Object.entries(v.cities || {})
  const palaceCityId = ownCities.find(([, c]) => c.buildings?.includes('Palast'))?.[0] ?? ownCities[0]?.[0]
  const capitalNames = new Set(['Memphis', 'Susa', 'Chang’an', 'Jerusalem', 'Palenque'])
  const pieces = [
    ...Object.entries(v.units || {}).filter(([, u]) => !u.loaded_in).map(([id, unit]) => ({...unit, id: 'units:' + id, maxHp: unit.maxHp ?? (unitMaxHp(unit.k) + (unit.bonus_hp || 0))})),
    ...ownCities.map(([id, city]) => {
      const town = v.culture?.towns?.[id]
      const foodTarget = town?.threshold ?? (city.pop || 1) * 12
      const growth = town?.growth ?? (city.income?.[0] ?? 0)
      const growthTurns = growth > 0
        ? Math.max(1, Math.ceil(Math.max(0, foodTarget - (city.food || 0)) / growth))
        : null
      const bCost = productionRequirement(city)
      const remaining = city.build ? Math.max(0, bCost - (city.work || 0)) : 0
      const workRate = city.income?.[1] ?? 0
      const buildTurns = city.build
        ? (remaining <= 0 ? 1 : (workRate > 0 ? Math.ceil(remaining / workRate) : null))
        : null
      return {
        ...city,
        isOwn: true,
        capital: id === palaceCityId || capitalNames.has(city.name),
        stage: town?.stage ?? city.stage,
        golden: city.golden ?? (city.c === viewer() && v.culture?.golden > 0),
        festival: city.festival ?? city.festival_until > state.round,
        buildCost: bCost,
        growthTurns,
        buildTurns,
        id: 'cities:' + id,
        k: 'Stadt',
        maxHp: city.maxHp || cityMaxHp(city.c),
      }
    }),
    ...(v.visibleEnemies || []).map(([id, c, p, k, hp]) => {
      const isCity = id.startsWith('cities:')
      return {
        id, c, p,
        isOwn: false,
        ...(isCity ? visibleCityFields(v, id) : {}),
        capital: isCity && capitalNames.has(k),
        k: isCity ? 'Stadt' : (k || 'Einheit'),
        name: isCity ? k : undefined,
        hp,
        maxHp: v.visibleMaxHp?.[id] ?? Math.max(hp, isCity ? cityMaxHp(c) : unitMaxHp(k))
      }
    })
  ]
  const freeHere = selected !== null && atLiveTurn()
    ? Object.entries(v.units || {}).filter(([uid, u]) => u.p === selected && isFreeManualUnit(uid, u))
    : []
  const activePulseUnit = freeHere.find(([uid]) => uid === String(unitCycle.selectedUnitId)) ?? freeHere[0]
  const activePulseCell = activePulseUnit ? activePulseUnit[1].p : null
  const knownTerrain = new Map([...exploredTiles, ...tiles])
  function terrainDetails(p) {
    const kind = knownTerrain.get(p)
    const label = terrainLabel(v, p, kind)
    // Remembered variants must not display the unmodified base yield.
    const values = v.tileYields?.[p] ?? (kind === label ? state.yields[kind] : null)
    return {label, values}
  }
  drawWorld($('map'), {
    delta: v.delta || [], coast: v.coast, ruins: v.ruins || [],
    terrainTitle(p) {
      const {label, values} = terrainDetails(p)
      return values?.some(Boolean) ? label + ' · ' + yields(values) : label
    },
    activeUnitId: activePulseUnit ? `units:${activePulseUnit[0]}` : null,
    grid, tiles, exploredTiles, pieces, selected, activePulseCell, colors, game: state.game, focus,
    turn: state.n, round: state.round, plan: [...plan], actions: v.animationActions || state.event?.actions || [],
    feedback: {seq: feedbackSeq, items: pendingMapFeedback},
    culture: v.culture, resources: v.resources, roads: v.roads, tradeLinks: tradeLinks(v.contracts),
    improvements: v.improvements || {}, improvementTypes: improvements,
    wars: v.wars || [], tradeCooldowns: v.tradeCooldowns || {},
    targets: atlasTargets, readyCells, skippedCells, focusCells, draggableCells: [...draggableCells],
    stackBadge: (selected !== null && unitStack.length >= 2)
      ? {cell: selected, count: unitStack.length, max: MAX_STACK_MOVE}
      : null,
    draggableUnits: [...draggableUnits.values()],
    routes: routeOverlays(),
    previewPath: cell => {
      if (!activePulseUnit || !atLiveTurn() || busy) return null
      const [uid, u] = activePulseUnit
      if (cell == null || cell < 0 || cell === u.p) return null
      if (previewPathCache.key !== `${state.game}:${state.n}:${plan.length}:${uid}:${cell}`) {
        const direct = directTargets.get(cell)
        if (direct && direct.action?.unit === uid) {
          previewPathCache.key = `${state.game}:${state.n}:${plan.length}:${uid}:${cell}`
          previewPathCache.value = {cells: [u.p, cell], turns: 1, invalid: false}
        } else {
          const found = findPath(routeGrid(), u.p, cell, idx => routeCanEnter(uid, idx))
          previewPathCache.key = `${state.game}:${state.n}:${plan.length}:${uid}:${cell}`
          previewPathCache.value = found && found.length > 1
            ? {cells: found, turns: Math.max(1, found.length - 1), invalid: false}
            : null
        }
      }
      return previewPathCache.value
    },
    extendRoute: (unitId, path, destination) => extendUnitRoute(unitId, path, destination),
    onRouteComplete: setUnitRoute,
    onSelect(index, activate = false, forceSelect = false) {
      const direct = directTargets.get(index)
      if (activate && direct && !busy && plan.length < 8) {
        if (direct.action.type === 'MOVE_STACK') {
          unitCycle.pendingAutoAdvanceFrom = direct.action.units[direct.action.units.length - 1]
          unitStack = []
          selected = index
          preview([...plan, direct.action])
          return
        }
        unitCycle.pendingAutoAdvanceFrom = direct.action.unit || direct.action.ship
        selected = direct.action.type === 'MOVE' && (v.units[direct.action.unit].k === 'Bauarbeiter' || v.units[direct.action.unit].k === 'Han-Pionier') ? index : null
        preview([...plan, direct.action])
        return
      }
      const ownCity = Object.entries(v.cities || {}).find(([, city]) =>
        city.p === index && city.c === viewer()
      )
      if (activate && ownCity) {
        selected = index
        openCityMenu(ownCity[0])
        return
      }
      selected = forceSelect ? index : (selected === index ? null : index)
      const chosen = selected !== null
        ? Object.entries(v.units || {}).find(([, u]) => u.p === selected && !u.loaded_in && u.c === state.player)
        : null
      unitCycle.selectedUnitId = chosen ? chosen[0] : null
      showMap()
      showOrders()
      controls()
    }
  })
  const info = $('info')
  info.replaceChildren()
  if (selected === null) {
    add(info, 'p', canCommand
      ? 'Einheit anklicken/ziehen (Stapel bis 5 Einheiten). Tastatur: Tab nächste freie Einheit, Shift+Tab vorherige (jeweils zentrieren), Pfeile/WASD Kamera, Numpad 7/9/4/6/1/3 zieht (5 wartet), F Befestigen (−1 Feld / −2 Stadt), Leertaste (Space) überspringt die Einheit, X Auflösen, B Stadt, R Straße, H Hof, M Mine, I Bewässerung, Q Steinbruch, C Roden, P Posten, E Einsteigen / Reparatur, L Anlanden / Holzfäller-Lager, G Wirtschaftsberater, Enter Zug/Nächste Einheit.'
      : 'Wähle ein Feld für Erträge und Besatzung. Abgedunkelte Felder zeigen bereits erkundetes Gelände.')
    return
  }
  const tile = tiles.find(entry => entry[0] === selected)
  const remembered = !tile ? exploredTiles.find(entry => entry[0] === selected) : null
  const {label, values: tileYields} = terrainDetails(selected)
  add(info, 'strong', 'Feld ' + selected + ' · ' + label + (remembered ? ' (erkundet, außer Sicht)' : ''))
  const resource = tile && v.resources?.[selected]
  const ownCityOnSelected = Boolean(tile && (v.cities?.[selected] || v.cities?.[String(selected)]))
  const cityOnSelected = ownCityOnSelected || Boolean(tile && (v.visibleEnemies || []).some(e => e[0]?.startsWith('cities:') && e[2] === selected))
  if (resource) {
    const works = (v.resourceWorks?.[resource] || []).map(k=>improvements[k]?.name || k)
    add(info,'strong',resourceName(resource) + (
      cityOnSelected
        ? ' · Auf dem Stadtfeld automatisch erschlossen'
        : (works.length ? ' · Erschließen mit ' + works.join(' oder ') : '')
    ),'stock-note')
  }
  const current = tile && v.improvements?.[selected]
  const road = tile && v.roads?.[selected]
  if (road && current?.kind !== 'ROAD') add(info,'strong',road.pillaged ? 'Straße geplündert' : 'Straße vorhanden')
  if (current) add(info, 'strong', improvements[current.kind].name + ' · Runde ' + current.built_round)
  if (tileYields) add(info, 'p', yields(tileYields))
  if (terrainNotes[label]) add(info, 'p', terrainNotes[label])
  if (tile && v.visibleEnemies?.some(([ref, , p]) =>
      p === selected && v.alliedCargoWarnings?.includes(ref))) {
    add(info, 'strong', '⚠ Verbündetes Schiff · Bei Versenkung geht die Fracht verloren.', 'naval-warning')
  }
  const ownUnitsOnSelected = selected !== null
    ? Object.entries(v.units || {}).filter(([, u]) => u.p === selected && u.c === viewer())
    : []
  const focusedUnitIdOnTile = (unitCycle.selectedUnitId && ownUnitsOnSelected.some(([id]) => id === unitCycle.selectedUnitId))
    ? unitCycle.selectedUnitId
    : (ownUnitsOnSelected.find(([id, u]) => isFreeManualUnit(id, u))?.[0] || ownUnitsOnSelected[0]?.[0] || null)

  const cargo = navalCargoState(focusedUnitIdOnTile, v.units, validOpts)
  if (cargo && unitStack.length < 2) {
    const dock = add(info, 'div', undefined, 'naval-dock')
    if (cargo.ship) {
      const meter = add(dock, 'strong', 'Fracht ' + cargo.cargoUsed + '/' + cargo.cargoCapacity)
      const slots = add(meter, 'span', undefined, 'naval-slots')
      for (let i = 0; i < cargo.cargoCapacity; i++) add(slots, 'i', '', i < cargo.cargoUsed ? 'filled' : '')
      const doctrine = v.navalBonuses?.[cargo.ship.c]
      const sea = add(dock, 'small', cargo.oceanCapable ? 'Hochsee' : 'Küste · Fluss')
      sea.title = [doctrine?.summary, cargo.oceanCapable && 'Sturmschutz durch Optik + Gilde oder Signal.'].filter(Boolean).join(' ')
      for (const target of cargo.focusTargets) {
        const button = add(dock, 'button', target.label)
        button.type = 'button'
        button.setAttribute('aria-pressed', String(target.active))
        button.onclick = () => {
          unitCycle.selectedUnitId = target.id
          unitStack = []
          showMap()
          showOrders()
          controls()
        }
      }
      if (cargo.sinkWarning) add(dock, 'small', cargo.sinkWarning, 'naval-warning')
      if (cargo.mode === 'passenger') {
        const passenger = v.units[cargo.selectedId]
        add(dock, 'small', passenger.slot_cost + (passenger.slot_cost === 1 ? ' Platz · ' : ' Plätze · ') + (passenger.used ? 'Zug beendet' : 'Bereit'))
      }
    }
    if (!atLiveTurn()) add(dock, 'small', 'Flottenbefehle sind im eigenen Zug verfügbar.')
    for (const entry of navalCommands(cargo, v.units)) {
      const button = actionButton(dock, entry.action, entry.label)
      button.type = 'button'
      button.dataset.navalKey = entry.key
      button.dataset.navalKind = entry.kind
    }
    info.prepend(dock)
  }

  if (canCommand && unitStack.length >= 2) {
    const stackBar = add(info, 'div', undefined, 'stack-banner')
    add(stackBar, 'span', `⊞ Bewegungsstapel aktiv: ${unitStack.length} / ${MAX_STACK_MOVE} Einheiten ziehen gemeinsam`)
    const clearStack = add(stackBar, 'button', 'Stapel lösen')
    clearStack.type = 'button'
    clearStack.onclick = () => {
      unitStack = []
      showMap()
      showOrders()
      controls()
    }
  }

  for (const piece of pieces.filter(item => item.p === selected)) {
    const pieceUnitId = piece.id?.startsWith('units:') ? piece.id.slice('units:'.length) : null
    const visualState = pieceUnitId ? describeUnitVisualState({
      unitId: pieceUnitId,
      piece,
      viewer: viewer(),
      activeUnitId: focusedUnitIdOnTile,
      isOpenManual: Boolean(pieceUnitId && isFreeManualUnit(pieceUnitId)),
      skippedUnits: unitCycle.skippedUnits,
      stackIds: unitStack,
      maxStack: MAX_STACK_MOVE,
      options: validOpts,
      planFull: plan.length >= 8,
    }) : null
    const description = piece.k === 'Stadt' ? cityName(piece) : piece.k + ' · ' + profileName(piece.c)
    const unitDescription = description + ' · ' + piece.hp + '/' + (piece.maxHp || 8) + ' LP'
    const ariaStatus = visualState?.badges.map(b => b.text).join(', ')
    const fullAriaLabel = ariaStatus ? unitDescription + ' · ' + ariaStatus : unitDescription
    const asset = window.MeridianScreens?.resolveUnitAsset?.(piece.k, piece.c)
    const sprite = asset?.sprite ?? window.MeridianScreens?.unitSprite(piece.k, piece.c)
    if (sprite) {
      const token = add(info, 'div', undefined, 'unit-token')
      token.classList.toggle('is-selected', Boolean(visualState ? visualState.isFocused : piece.c === viewer()))
      token.classList.toggle('is-active-pulse', Boolean(visualState?.isActivePulse))
      token.classList.toggle('is-in-stack', Boolean(visualState?.inStack))
      token.classList.toggle('is-skipped', Boolean(visualState?.isSkipped))
      token.classList.toggle('is-used', Boolean(visualState?.isExhausted))
      token.classList.toggle('is-fortified', Boolean(visualState?.isFortified))
      token.setAttribute('aria-label', fullAriaLabel)
      if (pieceUnitId && piece.c === viewer() && ownUnitsOnSelected.length > 1) {
        token.style.cursor = 'pointer'
        token.title = 'Klicken, um diese Einheit auf dem Feld zu fokussieren'
        token.onclick = () => {
          unitCycle.selectedUnitId = pieceUnitId
          showMap()
          showOrders()
          controls()
        }
      }
      const image = add(token, 'img', undefined, 'unit-sprite')
      image.src = sprite
      image.alt = piece.k
      if (asset?.fallback) {
        image.onerror = () => {
          if (image.src !== asset.fallback) image.src = asset.fallback
          else image.onerror = null
        }
      }
      const badge = add(token, 'span', piece.c, 'civ-badge')
      badge.setAttribute('aria-label', profileName(piece.c))
      badge.style.setProperty('--civ-color', colors[piece.c] || '#aaa')
      const labelWrap = add(token, 'span', undefined, 'unit-label')
      add(labelWrap, 'span', unitDescription)
      const maxHp = Math.max(1, Number(piece.maxHp) || 8)
      const hpRatio = Math.max(0, Math.min(1, (Number(piece.hp) || 0) / maxHp))
      const hpTrack = add(labelWrap, 'span', undefined, 'unit-hp-track')
      const hpFill = add(hpTrack, 'span', undefined, 'unit-hp-fill' + (hpRatio <= 0.4 ? ' is-low' : ''))
      hpFill.style.width = Math.round(hpRatio * 100) + '%'
      if (visualState?.badges.length) {
        const pills = add(labelWrap, 'span', undefined, 'unit-status-pills')
        for (const b of visualState.badges) {
          const pill = add(pills, 'span', b.text, 'unit-status-pill is-' + b.kind)
          pill.title = b.title
        }
      }
      if (piece.fortified) {
        const marker = add(token, 'span', '🛡', 'fortified-mark')
        marker.title = 'Befestigte Stellung (−2 Stadt / −1 Feld)'
        marker.setAttribute('aria-hidden', 'true')
      }
    } else {
      add(info, 'p', fullAriaLabel)
    }
    if (piece.id?.startsWith('units:')) {
      const unitId = piece.id.slice('units:'.length)
      const isOwnMovable = canCommand && piece.c === state.player && !piece.used
      const isSkippedThisTurn = unitCycle.skippedUnits.has(unitId) && !piece.used
      const fortification = validOpts.find(action =>
        action.unit === unitId && ['FORTIFY', 'UNFORTIFY'].includes(action.type)
      )
      const disbandAction = validOpts.find(action =>
        action.unit === unitId && action.type === 'DISBAND'
      )
      const canSkip = isFreeManualUnit(unitId)
      if (isOwnMovable || fortification || canSkip || isSkippedThisTurn || disbandAction) {
        const row = add(info, 'div', undefined, 'action-row unit-stack-row')
        if (isOwnMovable) {
          const inCurrentStack = unitStack.includes(unitId)
          const checkWrap = add(row, 'label', undefined, 'stack-checkbox' + (inCurrentStack ? ' is-checked' : ''))
          const cb = document.createElement('input')
          cb.type = 'checkbox'
          cb.checked = inCurrentStack
          cb.disabled = !cb.checked && unitStack.length >= MAX_STACK_MOVE
          cb.setAttribute('aria-label', `${piece.k} ${unitId} in Bewegungsstapel aufnehmen (${unitStack.length}/${MAX_STACK_MOVE})`)
          cb.onchange = () => {
            const res = toggleStackUnit(unitStack, unitId, MAX_STACK_MOVE)
            unitStack = res.stack
            if (unitStack.length === 1) unitCycle.selectedUnitId = unitStack[0]
            showMap()
            showOrders()
            controls()
          }
          checkWrap.append(cb, ' Stapel (' + unitStack.length + '/' + MAX_STACK_MOVE + ')')
        }
        if (fortification) {
          const fBtn = actionButton(row, fortification,
            fortification.type === 'FORTIFY' ? 'Befestigen [F]' : 'Befestigung aufheben [F]')
          fBtn.title = 'Befestigte Einheiten erhalten −2 Schaden in eigener Stadt und −1 Schaden im Feld.'
        }
        if (canSkip) {
          const skipBtn = add(row, 'button', 'Überspringen [Space]')
          skipBtn.type = 'button'
          skipBtn.title = 'Leertaste markiert die Einheit für diese Runde als erledigt'
          skipBtn.onclick = () => skipUnit(unitId)
        } else if (isSkippedThisTurn && canCommand) {
          const wakeBtn = add(row, 'button', 'Wieder aktivieren')
          wakeBtn.type = 'button'
          wakeBtn.title = 'Überspringen aufheben und Einheit wieder in den Rundenzyklus aufnehmen'
          wakeBtn.onclick = () => {
            unitCycle.skippedUnits.delete(unitId)
            unitCycle.actedUnits.delete(unitId)
            unitCycle.selectedUnitId = unitId
            render()
          }
        }
        if (disbandAction) {
          const disbandBtn = add(row, 'button', 'Auflösen [X]', 'disband-btn')
          disbandBtn.type = 'button'
          disbandBtn.title = 'Einheit auflösen (vor Zugende über „Befehl zurücknehmen“ rückgängig machbar)'
          disbandBtn.onclick = () => confirmAndDisbandUnit(unitId)
        }
      }
    }
    if (piece.k === 'Stadt' && 'build' in piece) {
      add(info, 'p', productionText(piece))
      add(info, 'p', 'Gebäude · ' + (piece.buildings?.join(', ') || 'Keine'))
      const disease = diseaseState(piece)
      if (disease) add(info, 'p', diseaseSummaryLine(disease), 'disease-note')
    }
    if (piece.id?.startsWith('units:')) {
      const unitId = piece.id.slice('units:'.length)
      const route = unitRoutes[unitId]
      if (route) {
        const pathOffset = route.path.indexOf(piece.p)
        const remaining = Math.max(0, route.path.length - Math.max(0, pathOffset) - 1)
        const destinationPending = piece.p === route.target && plan.length > 0
        const pauseLabel = route.pauseReason === 'contact' ? 'pausiert bei Feindkontakt' :
          route.paused ? 'pausiert' : ''
        const status = add(info, 'div', undefined, 'unit-route')
        add(status, 'span', 'Route nach Feld ' + route.target + ' · ' + remaining + ' Felder verbleibend' +
          (destinationPending ? ' · Ziel im Zugentwurf' : route.paused ? '' : ' · nächster Schritt wird automatisch vorgemerkt') +
          (pauseLabel ? ' · ' + pauseLabel : ''))
        const controlsRow = add(status, 'div', undefined, 'action-row')
        if (route.paused) {
          const resume = add(controlsRow, 'button', 'Route fortsetzen')
          resume.onclick = () => resumeUnitRoute(unitId)
        }
        const cancel = add(controlsRow, 'button', 'Route abbrechen')
        cancel.onclick = () => cancelUnitRoute(unitId)
      }
    }
  }
  if (founding) actionButton(info, founding, '✦ Stadt gründen [B] · ' + founding.unit)
  const builds = ownCityOnSelected ? [] : siteOrders.filter(a => a.type === 'BUILD')
  const workerOnOwnCity = ownCityOnSelected && ownUnitsOnSelected.some(([, u]) => u.k === 'Bauarbeiter' || u.k === 'Han-Pionier')
  if (workerOnOwnCity) {
    add(info, 'p', 'Auf dem Stadtfeld automatisch erschlossen – Bautrupp-Modernisierungen sind auf Stadtfeldern nicht möglich.', 'stock-note')
  }
  if (builds.length) {
    const row = add(info, 'div', undefined, 'action-row')
    add(row, 'strong', 'Gelände ausbauen')
    if (tile && tile[2] !== viewer()) {
      add(row, 'small', 'Außerhalb eigener Grenzen: Straßen sind sofort im Netz nutzbar, Erträge/Rohstoffe zählen ab Eingemeindung.', 'stock-note')
    }
    for (const action of builds) {
      const imp = improvements[action.improvement]
      const keyBadge = imp.key ? ' [' + imp.key + ']' : ''
      const result = v.buildPreview?.[action.unit]?.[action.improvement]
      const replaces = current && current.kind !== 'ROAD' && !['ROAD','REPAIR'].includes(action.improvement)
      const btn = actionButton(row, action, imp.icon + ' ' + imp.name + keyBadge +
        (replaces ? ' · ersetzt ' + improvements[current.kind].name : ''))
      const effect = workerEffect(action.improvement, resource)
      btn.title = effect || imp.bonus
      if (effect) add(btn, 'small', effect, 'stock-note')
      add(btn,'small',result ? 'Danach · ' + yields(result) : imp.bonus, 'build-yield')
      if (resource && v.resourceWorks?.[resource]?.includes(action.improvement))
        add(btn,'small','Erschließt ' + resourceName(resource),'stock-note')
      if (action.improvement === 'ROAD' && v.resources && current) btn.title += ' · Vorhandener Betrieb bleibt erhalten.'
    }
  }
  if (directTargets.size) {
    add(info, 'p', 'Grün = Bewegen, Rot = Angriff. Ziel anklicken oder über Felder ziehen, um eine Route zu planen; Escape bricht ab.')
  }
}

function showTerrainLegend() {
  const legend = $('legend')
  legend.replaceChildren()
  for (const terrain of terrainLegend(state.yields)) {
    const item = add(legend, 'span', undefined, 'terrain-key')
    const dot = add(item, 'span', '', 'terrain-swatch')
    if (terrain === 'Flussdelta') dot.classList.add('delta-swatch')
    dot.style.backgroundColor = terrainColors[terrain] || '#9e927a'
    dot.setAttribute('aria-hidden', 'true')
    item.append(terrain)
    if (terrainNotes[terrain]) item.title = terrainNotes[terrain]
  }
  for (const name of ['Fischschwarm','Perlenbänke','Korallenriffe','Thunfisch','Meersalz']) {
    const item = add(legend, 'span', resourceName(name), 'terrain-key')
    item.title = (state.v.resourceWorks?.[name] || []).map(k => improvements[k]?.name || k).join(' · ')
  }
  if (atLiveTurn()) add(legend, 'span', 'Tab / Shift+Tab · Freie Einheit vor / zurück', 'terrain-key')
}

function realmBuildings(special) {
  return special?.buildings ?? (special?.building ? [special.building] : [])
}

function showSpecial() {
  const section = $('special')
  section.replaceChildren()
  const special = state.special?.[viewer()]
  if (!special) return
  const {tech, unit, effect} = special
  const [knowledge, dependencies] = state.tech[tech]
  const [, , damage, range, needed] = state.units[unit]
  const buildings = realmBuildings(special).filter(name => state.buildings?.[name])
  const researched = economy()?.tech.includes(tech)
  const researching = economy()?.goal === tech

  const cards = add(section, 'div', undefined, 'cards')
  const researchCard = add(cards, 'div', undefined, 'card')
  add(researchCard, 'div', 'Forschung', 'label')
  add(researchCard, 'strong', tech)
  add(researchCard, 'p', knowledge + ' Wissen' + prereq(dependencies))
  const unlocks = [unit, ...buildings.filter(name => state.buildings[name][2] === tech)]
  add(researchCard, 'p', 'Schaltet ' + new Intl.ListFormat('de').format(unlocks) + ' frei.', 'muted')
  if (researched || researching) {
    add(researchCard, 'p', researched ? 'Erforscht' : 'In Forschung · ' + economy().science + ' / ' + knowledge + ' Wissen')
    if (researching) addBar(researchCard, economy().science, knowledge, 'progress-sci')
  }
  const action = options().find(item => item.type === 'RESEARCH' && item.tech === tech)
  if (action) actionButton(add(researchCard, 'div', undefined, 'action-row'), action, tech + ' erforschen')
  else if (!researched && !researching && economy()?.goal) add(researchCard, 'p', 'Laufende Forschung: ' + techLabel(economy().goal))

  const unitCard = add(cards, 'div', undefined, 'card')
  add(unitCard, 'div', 'Spezialeinheit', 'label')
  add(unitCard, 'strong', unit)
  add(unitCard, 'p', cost(state.units[unit]) + ' · ' + damage + ' Schaden · Reichweite ' + range)
  add(unitCard, 'p', researched ? 'Freigeschaltet' : 'Benötigt ' + needed, 'muted')

  if (state.unitEffects?.[unit]) add(unitCard, 'p', state.unitEffects[unit])
  for (const building of buildings) {
    const buildingTech = state.buildings[building][2]
    const buildingCard = add(cards, 'div', undefined, 'card')
    add(buildingCard, 'div', 'Reichsgebäude · einmal je Stadt', 'label')
    add(buildingCard, 'strong', building)
    add(buildingCard, 'p', cost(state.buildings[building]))
    add(buildingCard, 'p', state.buildingEffects?.[building] || effect)
    const unlocked = !buildingTech || economy()?.tech.includes(buildingTech)
    add(buildingCard, 'p', unlocked ? 'Freigeschaltet' : 'Benötigt ' + buildingTech, 'muted')
  }
}

function showCities() {
  const section = $('cities')
  section.replaceChildren()
  const cities = Object.entries(state.v.cities || {})
  if (!cities.length) return
  const production = adminOptions().filter(action => action.type === 'PRODUCE')
  const buildings = realmBuildings(state.special?.[viewer()])
  add(section, 'h3', 'Städte')
  for (const [id, city] of cities) {
    const card = add(section, 'article', undefined, 'city')
    const heading = add(card, 'div', undefined, 'row')
    const cityButton = add(heading, 'button', cityName(city), 'city-menu-trigger')
    cityButton.onclick = () => openCityMenu(id)
    const location = add(heading, 'button', 'Auf Karte', 'location')
    location.setAttribute('aria-label', cityName(city) + ' auf Karte')
    location.onclick = () => {
      selected = city.p
      showMap(true)
      $('map').scrollIntoView({block: 'nearest'})
      showOrders()
      controls()
    }
    const maxHp = city.maxHp || cityMaxHp(city.c)
    add(card, 'p', city.pop + ' Bevölkerung · ' + city.hp + '/' + maxHp + ' LP' + (city.income ? ' · ' + yields(city.income) : ''), 'muted')
    if (city.hp < maxHp) addBar(card, city.hp, maxHp, 'progress-hp')
    const town=state.v.culture?.towns?.[id]
    if(town) add(card,'p',town.stage+' · Kultur '+town.culture+' · Zufriedenheit '+town.happiness)
    const cityDisease=diseaseState(city)
    if(cityDisease){
      const note=add(card,'p',diseaseSummaryLine(cityDisease),'disease-note')
      note.classList.toggle('high-alert',['warning','crisis'].includes(cityDisease.phase))
    }
    const foodTarget = town?.threshold ?? 12 * city.pop
    const growthVal = town?.growth ?? (city.income?.[0] ?? 0)
    const cardFoodReport = explainCityFoodAndGrowth({
      city,
      town,
      economyPolicy: economy()?.economy_policy || 'BALANCED',
      wondersBuilt: state.v.wondersBuilt || {},
    })
    const foodLine = add(card, 'p', 'Wachstum · ' + city.food + ' / ' + foodTarget + ' Nahrung' +
      (city.income ? ' (' + (growthVal >= 0 ? '+' : '') + growthVal + '/R)' : ''),
      growthVal <= 0 ? 'high-alert' : 'muted')
    if (cardFoodReport?.tooltip) foodLine.title = cardFoodReport.tooltip
    if (growthVal <= 0 && cardFoodReport?.summaryLine) {
      add(card, 'small', cardFoodReport.summaryLine, 'city-food-factors is-stalled')
    }
    addBar(card, city.food, foodTarget, 'progress-food')
    add(card, 'p', productionText(city) + (city.income ? ' (+' + city.income[1] + '/R)' : ''))
    if (city.build) addBar(card, city.work, productionRequirement(city), 'progress-work')
    const cardFactors = workFactors(id)
    const cardBreakdown = workBreakdownText(cardFactors)
    if (cardBreakdown) {
      const hint = add(card, 'small', 'Arbeit/Runde: ' + cardBreakdown, 'city-work-factors')
      hint.title = workBreakdownTitle(cardFactors)
    }
    add(card, 'p', 'Gebäude: ' + (city.buildings?.join(', ') || 'Keine'))
    if (city.wonders?.length) {
      add(card, 'p', 'Weltwunder: ' + city.wonders.join(', '), 'muted')
    }
    if (!canManageOwnRealm() || city.c !== state.player || city.build) continue
    const actions = production.filter(action => action.city === id)
    if (actions.length) {
      const row = add(card, 'div', undefined, 'action-row')
      const workPerTurn = cityWorkPerTurn(city)
      for (const action of actions) {
        const name = action.item
        const catalog = state.units[name] || state.buildings?.[name] || state.wonders?.[name]
        const workCost = catalog?.[0] || 0
        const rounds = productionRounds(workCost, workPerTurn)
        const button = actionButton(row, action, (buildings.includes(name) ? 'Bauen: ' : '') + name + ' · ' +
          workCost + ' Arbeit · ' + roundsText(rounds))
        button.title = 'Kostet ' + workCost + ' Arbeit · ' + roundsText(rounds) +
          ' bei +' + workPerTurn + ' Arbeit/Runde, kein Gold beim Start' +
          (cardBreakdown ? ' (' + cardBreakdown + ')' : '')
      }
    }
  }
}

function showOrders() {
  const section = $('choices')
  section.replaceChildren()
  const special = state.special?.[viewer()]
  const research = options().filter(action => action.type === 'RESEARCH' && action.tech !== special?.tech)
  const allOrders = options().filter(action => ['MOVE', 'ATTACK', 'FOUND_CITY', 'BUILD'].includes(action.type))
  const siteOrders = new Set(tileOrders(allOrders, state.v.units || {}, selected, unitCycle.selectedUnitId))
  const orders = selected === null ? allOrders : allOrders.filter(action => {
    if (action.type === 'BUILD' || action.type === 'FOUND_CITY') return siteOrders.has(action)
    const unit = state.v.units?.[action.unit]
    const defender = action.target ? resolveTargetCell(action) : undefined
    return unit?.p === selected || action.to === selected || defender === selected
  })
  if (research.length) {
    add(section, 'h3', 'Forschung')
    const row = add(section, 'div', undefined, 'action-row')
    for (const action of research) actionButton(row, action, techLabel(action.tech) + ' · ' + state.tech[action.tech][0] + ' Wissen')
  }
  if (allOrders.length) {
    const group = add(section, 'div', undefined, research.length ? 'catalog-group' : undefined)
    const heading = add(group, 'div', undefined, 'row section-heading')
    add(heading, 'h3', selected === null ? 'Einheiten' : 'Befehle für Feld ' + selected)
    if (selected !== null) add(heading, 'button', 'Alle Befehle', 'location').onclick = () => {
      selected = null
      showMap()
      showOrders()
      controls()
    }
    const row = add(group, 'div', undefined, 'action-row')
    for (const action of orders) {
      const preview = action.type === 'ATTACK' ? combatPreviewForAction(action) : null
      const btn = actionButton(row, action, preview ? describeAction(action) + ' · ' + preview.headline : describeAction(action))
      if (preview) btn.title = preview.summary
    }
    if (!orders.length) add(row, 'p', 'Für dieses Feld sind keine Einheitenbefehle verfügbar.', 'muted')
  }
}

function diplomacyKey(left, right) {
  return [left, right].sort().join('|')
}

function diplomacyRecord(other) {
  return state.v.diplomacy?.[diplomacyKey(viewer(), other)]
}

function diplomacyStatus(other) {
  if (state.v.wars?.some(pair => pair.includes(viewer()) && pair.includes(other))) return 'WAR'
  if (!diplomacyRecord(other)?.met && !state.v.neighbors?.includes(other)) return 'UNKNOWN'
  return diplomacyRecord(other)?.status || (state.v.neighbors?.includes(other) ? 'PEACE' : 'UNKNOWN')
}

function diplomacyStatusLabel(status) {
  return ({PEACE: 'Frieden', WAR: 'Krieg', TRUCE: 'Waffenstillstand', UNKNOWN: 'Kein Kontakt'})[status] || status
}

function loadDiplomacySession(game) {
  if (diplomacyTrackingGame === game) return
  diplomacyTrackingGame = game
  diplomacyChats = new Map()
  diplomacySuggestions = new Map()
  seenDiplomacyEvents = new Set()
  try {
    const saved = JSON.parse(localStorage.getItem(DIPLOMACY_SEEN_STORAGE_KEY) || 'null')
    if (saved?.game === game && Array.isArray(saved.seen)) {
      seenDiplomacyEvents = new Set(saved.seen.map(String))
    }
  } catch (error) {
    write('msg', 'Gelesene Diplomatieereignisse konnten nicht geladen werden: ' + error.message)
  }
}

function saveSeenDiplomacyEvents() {
  try {
    localStorage.setItem(DIPLOMACY_SEEN_STORAGE_KEY, JSON.stringify({
      game: diplomacyTrackingGame,
      seen: [...seenDiplomacyEvents],
    }))
  } catch (error) {
    write('msg', 'Diplomatieereignisse konnten nicht gespeichert werden: ' + error.message)
  }
}

function diplomacyGreeting(other) {
  if (!diplomacyRecord(other)?.met && !state.v.neighbors?.includes(other)) {
    return 'Sendet ' + leaderName(other) + ' einen Gruß oder eine Nachricht, um Kontakt aufzunehmen.'
  }
  const status = diplomacyStatusLabel(diplomacyStatus(other))
  return leaderName(viewer()) + ', Eure Gesandten aus ' + profileName(viewer()) + ' sind bei ' + leaderName(other) + ' (' + profileName(other) + ') empfangen. Unser Verhältnis: ' + status + '.'
}

function diplomacyMessages(other) {
  if (!diplomacyChats.has(other)) diplomacyChats.set(other, [
    {role: 'assistant', content: diplomacyGreeting(other)},
  ])
  return diplomacyChats.get(other)
}

function diplomacyEventLabel(event) {
  if (event.type === 'FIRST_CONTACT') return 'Erstkontakt mit ' + rulerLabel(event.other_civ) + '.'
  const request = event.request
  const label = request === 'PEACE' ? 'Friedensangebot' :
    request === 'TRADE' ? 'Handelsangebot' :
      request === 'DECLARE_WAR' ? 'Kriegserklärung' : 'Diplomatieanfrage'
  return rulerLabel(event.other_civ) + ': ' + label + '.'
}

function renderDiplomacyChat(other) {
  const log = $('diplomacy-chat-log')
  log.replaceChildren()
  const chat = diplomacyMessages(other)
  const due = diplomacyRecord(other)?.tribute_due
  const tribute = chat.findLast(m => m.proposal?.action === 'DEMAND_TRIBUTE' && m.proposal.status === 'pending')
  if (due && !tribute) {
    chat.push({role:'assistant', content:'Offene Tributforderung', proposal:{
      action:'DEMAND_TRIBUTE', text:due + ' Gold', status:'pending',
    }})
  }
  for (const message of chat) {
    const bubble = add(log, 'div', undefined, 'diplomacy-message ' + message.role)
    add(bubble, 'p', message.content)
    if (message.proposal) {
      const box = add(bubble, 'div', undefined, 'diplomacy-proposal')
      if (message.proposal.text) add(box, 'span', message.proposal.text, 'diplomacy-proposal-text')
      const kind = message.proposal.action
      const pending = kind === 'DEMAND_TRIBUTE' ? due && message === (tribute || chat.at(-1)) :
        state.v.offers?.some(([from,to,mode]) => from === other && to === viewer() &&
          mode === (kind === 'MAKE_PEACE' ? 'PEACE' : 'TRADE'))
      if (message.proposal.status === 'pending' && !pending) {
        add(box, 'span', 'Nicht mehr offen', 'muted')
      } else if (message.proposal.status === 'pending') {
        const actions = add(box, 'div', undefined, 'diplomacy-proposal-actions')
        const acceptBtn = add(actions, 'button', 'Annehmen', 'diplomacy-accept')
        acceptBtn.type = 'button'
        acceptBtn.disabled = diplomacyChatBusy || busy || state.mode !== 'human' ||
          (kind === 'DEMAND_TRIBUTE' && (economy()?.gold ?? 0) < due)
        acceptBtn.onclick = () => respondToDiplomacyProposal(other, message, true)
        const declineBtn = add(actions, 'button', 'Ablehnen', 'diplomacy-decline')
        declineBtn.type = 'button'
        declineBtn.disabled = diplomacyChatBusy || busy || state.mode !== 'human'
        declineBtn.onclick = () => respondToDiplomacyProposal(other, message, false)
      } else {
        add(box, 'span', message.proposal.status === 'accepted' ? 'Angenommen' : 'Abgelehnt', 'muted')
      }
    }
  }
  log.scrollTop = log.scrollHeight
}

const DIPLOMACY_SPEECH_LINES = {
  FLATTER: other => 'Ruhm und Ehre für Euch, ' + leaderName(other) + '! Euer Glanz und Eure Weisheit überstrahlen die Antike.',
  INSULT: other => 'Euer Hof ist schwach und lächerlich, ' + leaderName(other) + '! Eure Truppen sind bloße Feiglinge.',
  GREET: other => leaderName(viewer()) + ' entbietet Euch feierliche Grüße, ' + leaderName(other) + '.',
  GIFT: other => leaderName(other) + ', wir überreichen Euch ein Staatsgeschenk von 3 Gold als Zeichen unserer Wertschätzung.',
  OPEN_BORDERS: other => leaderName(other) + ', lasst uns offene Grenzen zum Wohle beider Reiche vereinbaren.',
  NON_AGGRESSION: () => 'Wir schlagen einen Nichtangriffspakt für fünf Runden vor.',
  TRADE_PACT: other => leaderName(other) + ', schließen wir ein Handelsabkommen — Karawanen und +3 Gold für beide Seiten!',
  DEMAND_TRIBUTE: other => 'Beugt Euch unserer Stärke, ' + leaderName(other) + ', und zahlt sofort 3 Gold Tribut!',
  MAKE_PEACE: other => 'Genug Blut ist geflossen, ' + leaderName(other) + ' — schließen wir sofort Frieden und Waffenstillstand.',
  DECLARE_WAR: other => 'Die Zeit der Worte ist vorbei, ' + leaderName(other) + ': Es herrscht Krieg zwischen unseren Reichen!',
  REJECT: other => leaderName(other) + ', wir lehnen Euer Angebot ab.',
}

function applyDiplomacyStateUpdate(nextState) {
  if (!nextState) return
  const draft = [...plan]
  state = nextState
  head = state.n
  plan = []
  render()
  if (draft.length && atLiveTurn()) {
    preview(draft)
  }
}

async function executeDiplomacyAction(other, actionType) {
  if (!other || !actionType || diplomacyChatBusy || busy || state.mode !== 'human') return
  diplomacyChatBusy = true
  $('diplomacy-chat-error').textContent = ''
  $('diplomacy-chat-error').classList.remove('is-fallback')
  const chat = diplomacyMessages(other)
  const line = DIPLOMACY_SPEECH_LINES[actionType]?.(other) || (diplomacy[actionType] || actionType)
  chat.push({role: 'user', content: line})
  renderDiplomacyModal(other)
  try {
    const response = await api('api/diplomacy/action', {
      game: state.game,
      other_civ: other,
      action: actionType,
    })
    const proposalActions = ['DEMAND_TRIBUTE', 'OFFER_TRADE', 'MAKE_PEACE']
    const proposal = proposalActions.includes(response.triggered_action)
      ? {action: response.triggered_action, text: response.demand_text || '', status: 'pending'}
      : null
    chat.push({role: 'assistant', content: response.reply, proposal})
    if (response.state) {
      applyDiplomacyStateUpdate(response.state)
    }
    if (response.outcome === 'DECLARE_WAR' || response.triggered_action === 'DECLARE_WAR') {
      window.sfx?.play('war')
      $('diplomacy-chat-error').textContent = 'Krieg! Das Gespräch ist militärisch eskaliert.'
    } else if (response.outcome === 'REFUSED' || response.outcome === 'REBUFFED' || (response.relation_delta || 0) < 0) {
      window.sfx?.play('deny')
      if (response.relation_delta) {
        $('diplomacy-chat-error').textContent = 'Beziehung ' + response.relation_delta + '.'
      }
    } else {
      window.sfx?.play('confirm')
      if (response.relation_delta) {
        $('diplomacy-chat-error').textContent = 'Beziehung +' + response.relation_delta + '.'
      }
    }
  } catch (error) {
    $('diplomacy-chat-error').textContent = 'Aktion nicht möglich: ' + error.message
  } finally {
    diplomacyChatBusy = false
    if ($('diplomacy-modal').open && activeDiplomacyCiv === other) {
      renderDiplomacyModal(other)
    }
  }
}

function dealSummary(d) {
  const receive = d.buyer === viewer()
  const status = d.active ? 'Laufend' : receive ? 'Angebot erhalten' : 'Angebot gesendet'
  return status + ' · ' + terms(d,receive) + ' · noch ' + (d.until - state.round) + ' R.'
}

function renderDeals(section,other) {
  const deals = partnerDeals(state.v.contracts,viewer(),other)
  const actions = options().filter(a => a.other === other)
  const trades = actions.filter(a => a.type === 'DEAL')
  const labels = {CANCEL_DEAL:'Vertrag kündigen', WITHDRAW_DEAL:'Angebot zurückziehen', REJECT_DEAL:'Angebot ablehnen'}
  if (!deals.length && !trades.length) return
  const panel = add(section,'div',undefined,'resource-trade')
  add(panel,'strong','Rohstoffhandel · 5 Runden')
  for (const deal of deals) add(panel,'p',dealSummary(deal))
  const incoming = deals.some(d => !d.active && d.buyer === viewer())
  function order(label, choose) {
    const btn = add(panel,'button',label)
    btn.type = 'button'
    btn.disabled = busy || diplomacyChatBusy || plan.length >= 8 || plan.some(a => a.other === other)
    btn.onclick = () => {
      const action = choose()
      dismissDiplomacyModal()
      preview([...plan, action])
    }
  }
  if (trades.length) {
    const select = add(panel,'select')
    select.setAttribute('aria-label','Abgabe → Gegenleistung')
    for (const action of trades) select.add(new Option(terms(action,incoming)))
    order(incoming ? 'Annehmen' : 'Anbieten', () => trades[select.selectedIndex])
  } else if (incoming && atLiveTurn()) {
    add(panel,'small','Annahme derzeit nicht möglich. Prüfe Gold, freie Eigenproduktion und Handelssperren.')
  }
  for (const action of actions) {
    if (labels[action.type]) order(labels[action.type], () => action)
  }
  add(panel,'small','Abgabe → Gegenleistung. Bestätigung am Zugende. Angebot 2 Runden gültig. Krieg beendet Lieferungen. Bei Einmalzahlung kann nur der Käufer kündigen, ohne Erstattung.')
}

function renderDiplomacyActions(other) {
  const section = $('diplomacy-actions')
  section.replaceChildren()
  if (state.mode !== 'human' || state.winner || head !== state.n) {
    add(section, 'p', 'Aktionen sind nur am aktuellen Spielstand im Spielermodus verfügbar.', 'muted')
    return
  }
  const record = diplomacyRecord(other) || {}
  const status = diplomacyStatus(other)
  const atWar = status === 'WAR'
  const gold = economy()?.gold ?? 0
  const link = [viewer(), other].sort().join('')
  const tradeCooldown = state.v.tradeCooldowns?.[link] ||
    Math.max(0, (record.trade_until || 0) - (state.round || 1))
  const incomingTrade = (state.v.offers || []).some(([from, to, mode]) =>
    from === other && to === viewer() && mode === 'TRADE'
  )
  const incomingPeace = (state.v.offers || []).some(([from, to, mode]) =>
    from === other && to === viewer() && mode === 'PEACE'
  )

  const items = [
    {
      type: 'FLATTER',
      label: '✨ Schmeicheln',
      hint: 'Erhöht Beziehung (+6..+8, 1×/Runde wirksam)',
      disabled: false,
      className: 'diplo-btn-positive',
    },
    {
      type: 'INSULT',
      label: '😠 Beleidigen',
      hint: 'Senkt Beziehung (−15), schließt Grenzen & kann Krieg auslösen',
      disabled: false,
      className: 'diplo-btn-hostile',
    },
    {
      type: 'GIFT',
      label: '🎁 Geschenk (3 Gold)',
      hint: gold >= 3 ? 'Sofort −3 Gold → +8 Beziehung' : 'Benötigt 3 Gold',
      disabled: gold < 3,
      className: 'diplo-btn-positive',
    },
  ]

  if (!record.met && status === 'UNKNOWN') {
    items.unshift({type: 'GREET', label: 'Gruß senden', hint: 'Kontakt aufnehmen · +3 Beziehung'})
  }
  if (!atWar) {
    const ties = state.v.relations?.[other]
    if (ties) {
      const active = ties.pactUntil >= state.round
      items.push({type:'NON_AGGRESSION', label:'Nichtangriffspakt',
        hint:active ? 'Bis Runde ' + ties.pactUntil : '5 Runden · Bruch schadet dem Vertrauen', disabled:active})
    }
    const cut = ties && !ties.links.length
    items.push(
      {
        type: 'TRADE_PACT',
        label: incomingTrade ? '🤝 Handelsangebot annehmen (+3 Gold)' : '🤝 Handelsabkommen (+3 Gold)',
        hint: cut ? 'Straße oder Hafenverbindung fehlt' : tradeCooldown > 0
          ? 'Handelspause noch ' + tradeCooldown + ' R'
          : 'Sofort +3 Gold für beide Reiche (ab Beziehung −10)',
        disabled: Boolean(cut || tradeCooldown > 0),
      },
      {
        type: 'OPEN_BORDERS',
        label: record.open_borders ? '🚪 Offene Grenzen (Aktiv)' : '🚪 Offene Grenzen',
        hint: record.open_borders ? 'Grenzen sind bereits geöffnet' : 'Durchmarschrecht (ab Beziehung −5)',
        disabled: Boolean(record.open_borders),
      },
      {
        type: 'DEMAND_TRIBUTE',
        label: '⚖ Tribut fordern (3 Gold)',
        hint: 'Fordert bei militärischer Übermacht bis zu 3 Gold (senkt die Beziehung stark)',
        disabled: false,
        className: 'diplo-btn-hostile',
      },
      {
        type: 'DECLARE_WAR',
        label: '⚔ Krieg erklären',
        hint: status === 'TRUCE' ? 'Waffenstillstand bis Runde ' + record.truce_until : 'Sofortiger Kriegszustand & Grenzschließung',
        disabled: status === 'TRUCE' || state.round < (record.cooldown_until || 0),
        className: 'diplo-btn-war',
      }
    )
    if (incomingTrade) {
      items.push({
        type: 'REJECT',
        label: '✖ Handelsangebot ablehnen',
        hint: 'Lehnt das offene Angebot ab (−2 Beziehung)',
        disabled: false,
      })
    }
  } else {
    items.push({
      type: 'MAKE_PEACE',
      label: incomingPeace ? '🕊 Friedensangebot annehmen' : '🕊 Frieden schließen',
      hint: 'Beendet den Krieg sofort, sofern der Herrscher einwilligt',
      disabled: false,
      className: 'diplo-btn-positive',
    })
  }

  renderDeals(section,other)
  for (const item of items) {
    const btn = add(section, 'button', item.label, ('diplo-action-btn ' + (item.className || '')).trim())
    btn.type = 'button'
    btn.title = item.hint
    btn.disabled = item.disabled || diplomacyChatBusy || busy
    btn.onclick = () => executeDiplomacyAction(other, item.type)
  }
}

function renderDiplomacySuggestion(other) {
  const container = $('diplomacy-suggestion')
  container.replaceChildren()
  const suggestion = diplomacySuggestions.get(other)
  container.hidden = !suggestion
  if (!suggestion) return
  add(container, 'span', 'Vorschlag von ' + leaderName(other) + ': ' + suggestion.label)
  const button = add(container, 'button', 'Sofort ausführen')
  button.type = 'button'
  button.disabled = diplomacyChatBusy || busy || state.mode !== 'human'
  button.onclick = () => {
    diplomacySuggestions.delete(other)
    executeDiplomacyAction(other, suggestion.type)
  }
}

function renderDiplomacyModal(other = activeDiplomacyCiv) {
  if (!other || !state.profiles[other]) return false
  const record = diplomacyRecord(other)
  const status = diplomacyStatus(other)
  const relation = Math.max(-100, Math.min(100, Number(state.v.relations?.[other]?.score ?? record?.relation) || 0))
  const met = Boolean(record?.met || state.v.neighbors?.includes(other))
  const portrait = $('diplomacy-portrait')
  portrait.src = leaderPortraits[other]
  portrait.alt = 'Porträt · ' + rulerLabel(other)
  $('diplomacy-modal-title').textContent = rulerLabel(other)
  $('diplomacy-chat-input').placeholder = 'Nachricht an ' + leaderName(other) + '...'
  $('diplomacy-chat-input').setAttribute('aria-label', 'Nachricht an ' + leaderName(other))
  const badge = $('diplomacy-modal-status')
  badge.textContent = diplomacyStatusLabel(status)
  badge.className = 'diplomacy-status ' + ({
    PEACE: 'is-peace', WAR: 'is-war', TRUCE: 'is-truce', UNKNOWN: 'is-unknown',
  }[status] || 'is-unknown')
  $('diplomacy-relation-text').textContent = met ? 'Beziehung ' + relation : 'Noch unbekannt'
  $('diplomacy-relation-fill').style.width = met ? ((relation + 100) / 2) + '%' : '50%'
  const eventNote = $('diplomacy-event-note')
  eventNote.textContent = activeDiplomacyEvent ? diplomacyEventLabel(activeDiplomacyEvent) : record?.last_summary || ''
  eventNote.hidden = !eventNote.textContent
  appendRelations(eventNote.parentElement, state.v.relations?.[other], state.round)
  $('diplomacy-send').disabled = state.mode !== 'human' || diplomacyChatBusy
  $('diplomacy-chat-input').disabled = state.mode !== 'human' || diplomacyChatBusy
  $('diplomacy-send').textContent = diplomacyChatBusy ? 'Sende…' : 'Senden'
  renderDiplomacyChat(other)
  renderDiplomacyActions(other)
  renderDiplomacySuggestion(other)
  return true
}

let ollamaCheck = 0

async function checkDiplomacyModel(other) {
  const request = ++ollamaCheck
  if (state.mode !== 'human') return write('ollama-status', '')
  write('ollama-status', 'Ollama · lädt Modell …')
  const query = new URLSearchParams({game: state.game, other_civ: other})
  try {
    const status = await api('api/diplomacy/ready?' + query, {}, AbortSignal.timeout(115000))
    if (request === ollamaCheck) write('ollama-status', status.status === 'ready'
      ? 'Ollama · bereit' : 'Ollama · ' + status.diagnosis)
  } catch {
    if (request === ollamaCheck) write('ollama-status', 'Ollama · Status unbekannt')
  }
}

function openDiplomacyModal(other, event = null) {
  if (!state?.profiles[other] || other === viewer()) return false
  const dialog = $('diplomacy-modal')
  if (dialog.open) return activeDiplomacyCiv === other
  if ([...document.querySelectorAll('dialog[open]')].length) return false
  activeDiplomacyCiv = other
  activeDiplomacyEvent = event
  renderDiplomacyModal(other)
  dialog.showModal()
  $('diplomacy-chat-error').textContent = ''
  void checkDiplomacyModel(other)
  $('diplomacy-chat-input').focus()
  controls()
  return true
}

function scheduleNextDiplomacyEvent() {
  if (diplomacyEventScheduled) return
  diplomacyEventScheduled = true
  queueMicrotask(() => {
    diplomacyEventScheduled = false
    if (!state || !atLiveTurn() || busy || $('diplomacy-modal').open ||
        [...document.querySelectorAll('dialog[open]')].length) return
    loadDiplomacySession(state.game)
    const event = (state.v.diplomacyQueue || []).find(item =>
      item.recipient === state.player && !seenDiplomacyEvents.has(String(item.id))
    )
    if (event) openDiplomacyModal(event.other_civ, event)
  })
}

function dismissDiplomacyModal() {
  if (!$('diplomacy-modal').open) return
  const eventId = activeDiplomacyEvent?.id
  if (eventId !== undefined) {
    seenDiplomacyEvents.add(String(eventId))
    saveSeenDiplomacyEvents()
  }
  closingDiplomacyEventId = eventId === undefined ? '' : String(eventId)
  activeDiplomacyEvent = null
  activeDiplomacyCiv = null
  $('diplomacy-modal').close()
}

async function respondToDiplomacyProposal(other, message, accept) {
  if (!other || !message?.proposal || message.proposal.status !== 'pending' || diplomacyChatBusy) return
  diplomacyChatBusy = true
  $('diplomacy-chat-error').textContent = ''
  $('diplomacy-chat-error').classList.remove('is-fallback')
  renderDiplomacyModal(other)
  try {
    const response = await api('api/diplomacy/respond', {
      game: state.game,
      other_civ: other,
      action: message.proposal.action,
      accept,
    })
    message.proposal.status = accept ? 'accepted' : 'declined'
    diplomacyMessages(other).push({role: 'assistant', content: response.reply})
    if (response.state) {
      applyDiplomacyStateUpdate(response.state)
    }
    if (response.triggered_action === 'DECLARE_WAR') {
      window.sfx?.play('war')
      $('diplomacy-chat-error').textContent = 'Krieg erklärt! Die Ablehnung hat einen Krieg ausgelöst.'
    } else if (accept) {
      window.sfx?.play('confirm')
    }
  } catch (error) {
    $('diplomacy-chat-error').textContent = 'Aktion fehlgeschlagen: ' + error.message
  } finally {
    diplomacyChatBusy = false
    if ($('diplomacy-modal').open && activeDiplomacyCiv === other) {
      renderDiplomacyModal(other)
    }
  }
}

async function sendDiplomacyMessage() {
  const other = activeDiplomacyCiv
  const input = $('diplomacy-chat-input')
  const message = input.value.trim()
  if (!other || !message || diplomacyChatBusy) return
  const chat = diplomacyMessages(other)
  const history = chat.slice(-4).map(item => ({role: item.role, content: item.content}))
  chat.push({role: 'user', content: message})
  input.value = ''
  $('diplomacy-chat-error').textContent = ''
  $('diplomacy-chat-error').classList.remove('is-fallback')
  diplomacyChatBusy = true
  const game = state.game
  ++ollamaCheck
  try {
    renderDiplomacyModal(other)
    write('ollama-status', 'Ollama · Antwort wird formuliert …')
    const response = await api('api/diplomacy/chat', {
      game, other_civ: other, message, history,
    }, AbortSignal.timeout(160000))
    if (state?.game !== game) return
    if (activeDiplomacyCiv === other) {
      ++ollamaCheck
      write('ollama-status', 'Ollama · ' + (response.fallback ? 'Fallback' : 'bereit') +
        ' · ' + response.elapsed_ms + ' ms')
    }
    const proposalActions = ['DEMAND_TRIBUTE', 'OFFER_TRADE', 'MAKE_PEACE']
    const proposal = proposalActions.includes(response.triggered_action)
      ? {action: response.triggered_action, text: response.demand_text || '', status: 'pending'}
      : null
    chat.push({role: 'assistant', content: response.reply, proposal})
    if (response.suggested_action) diplomacySuggestions.set(other, response.suggested_action)
    if (response.state) {
      applyDiplomacyStateUpdate(response.state)
    }
    let notice = ''
    if (response.applied_action === 'DECLARE_WAR') {
      window.sfx?.play('war')
      notice = 'Krieg erklärt! ' + leaderName(other) + ' (' + profileName(other) + ') hat den Krieg ausgerufen.'
    } else if (response.relation_delta) {
      notice = 'Beziehung ' + (response.relation_delta > 0 ? '+' : '') + response.relation_delta +
        '.'
    }
    if (activeDiplomacyCiv !== other) return
    if (response.fallback) notice = [notice, response.diagnosis, 'Antwort vom Hofprotokoll.'].filter(Boolean).join(' ')
    $('diplomacy-chat-error').textContent = notice
    $('diplomacy-chat-error').classList.toggle('is-fallback', Boolean(response.fallback) && response.applied_action !== 'DECLARE_WAR')
  } catch (error) {
    if (state?.game !== game || activeDiplomacyCiv !== other) return
    write('ollama-status', 'Ollama · Anfrage fehlgeschlagen')
    $('diplomacy-chat-error').textContent = 'Nachricht konnte nicht gesendet werden: ' + error.message
  } finally {
    diplomacyChatBusy = false
    if ($('diplomacy-modal').open && activeDiplomacyCiv === other) {
      renderDiplomacyModal(other)
    }
  }
}

function showDiplomacy() {
  const {v, profiles, mode} = state
  const observer = viewer()
  const section = $('diplomacy')
  section.replaceChildren()
  if (mode === 'arena') add(section, 'p', 'Sicht von ' + profileName(observer), 'muted')
  const cards = add(section, 'div', undefined, 'envoys')
  for (const realm of Object.keys(profiles).filter(realm => realm !== observer)) {
    const contact = mode === 'arena' ? !!v.civs?.[realm] : diplomacyStatus(realm) !== 'UNKNOWN'
    const war = v.wars?.some(pair => pair.includes(observer) && pair.includes(realm))
    const record = v.diplomacy?.[diplomacyKey(observer, realm)]
    const card = add(cards, 'article', undefined, 'envoy')
    card.style.setProperty('--realm', colors[realm])
    const open = add(card, 'button', undefined, 'envoy-open')
    open.type = 'button'
    open.onclick = () => {
      loadDiplomacySession(state.game)
      const event = (v.diplomacyQueue || []).find(item =>
        item.other_civ === realm && item.recipient === state.player &&
        !seenDiplomacyEvents.has(String(item.id))
      )
      openDiplomacyModal(realm, event || null)
    }
    const portrait = add(open, 'img', undefined, 'portrait')
    portrait.src = leaderPortraits[realm]
    portrait.alt = 'Porträt · ' + rulerLabel(realm)
    portrait.width = 60
    portrait.height = 60
    portrait.loading = 'lazy'
    portrait.decoding = 'async'
    const body = add(open, 'span', undefined, 'envoy-details')
    add(body, 'strong', leaderName(realm))
    const status = war ? 'WAR' : contact ? record?.status || 'PEACE' : 'UNKNOWN'
    add(body, 'span', profileName(realm) + ' · ' + diplomacyStatusLabel(status), 'muted')
    if (record?.met) add(body, 'span', 'Beziehung ' + (state.v.relations?.[realm]?.score ?? record.relation) + ' · Kontakt seit Runde ' + record.met_round, 'muted')
    if (record?.tribute_due) add(card, 'p', 'Tributforderung · ' + record.tribute_due + ' Gold', 'offer')
    for (const deal of partnerDeals(v.contracts, observer, realm)) add(card,'p',dealSummary(deal),'offer')
    const offers = (v.offers || []).filter(([from, to]) =>
      (from === observer && to === realm) || (from === realm && to === observer)
    )
    for (const [from, , kind] of offers) {
      const offerName = kind === 'PEACE' ? 'Friedensangebot' :
        kind === 'TRADE' ? 'Handelsangebot' : 'Grenzabkommen'
      add(card, 'p', offerName + (from === observer ? ' gesendet' : ' erhalten'), 'offer')
    }
  }
}

function showRules() {
  const rules = $('rules')
  rules.replaceChildren()
  add(rules, 'p', formatVictoryRules(state))
  if (viewer() === 'E') {
    add(rules, 'p', 'Maya · Die Hauptstadt erhält +1 Wissen. Kalenderkunde bringt +1 Kultur. Truppen durchqueren Forst und Sumpf schneller, Ein intakter Dammweg dort sichert +1 Nahrung je Stadt.')
    add(rules, 'p', 'Obsidian (Stein) oder Jade (Edelsteine) bringen +1 Gold je Handelsweg. Ab vier Städten kostet jede Stadt mehr als sechs Felder vom Kern entfernt +1 Gold Unterhalt.')
    add(rules, 'p', 'Holkan · In Forst, Sumpf und Hügelland +1 Angriff und −1 erlittener Nahkampfschaden gegen Fußtruppen. Reiter und Streitwagen verursachen im offenen Gelände +1 Schaden gegen Holkan.')
    if (state.v.disease?.enabled || Object.values(state.v.cities).some(t => t.disease)) add(rules, 'p', 'Ab drei Einwohnern erhöht Wald oder Sumpf das Malariarisiko. Brunnen und Entwässerung helfen.')
  }
  add(rules, 'p', 'Regeneration am Zugende: Ruhende Einheiten +2 LP im eigenen Gebiet (+1 LP außerhalb, bis zum jeweiligen LP-Maximum); Städte +1 LP (nicht in der Eroberungsrunde). Einheiten im Forst erhalten auf der Hexkarte −1 Kampfschaden.')
  add(rules, 'p', 'Wirtschaft: Bauaufträge für Gebäude, Einheiten und Weltwunder kosten ausschließlich Arbeit der Stadt – beim Start und beim Fortschritt wird kein Gold abgezogen. Jede Runde fließt der gesamte Arbeits-Ertrag der Stadt in den Auftrag: Bevölkerung, Geländeerträge, Modernisierungen (Bauernhof, Bergwerk, Steinbruch, Holzfällerlager, Weide, Rohstoffbetrieb), Gebäude (Nilometer mit Aue/Fluss, Lehrhaus mit Hügel/Gebirge), Weltwunder (Große Pyramiden), projektbezogener Rohstoffbonus (z. B. Eisen für Wache), Glück und Kriegswirtschaft – die Aufschlüsselung steht im Stadtmenü und im Wirtschaftsberater. Gebäude kosten meist 1 Gold/R, militärische Einheiten 1 Gold/R und zivile Einheiten je nach Typ 0–2 Gold/R. Einheiten außerhalb des eigenen Gebietes kosten zusätzlich 1 Gold/R; offene Grenzen kosten 1 Gold/R. Bei mindestens 2 Defizitrunden und höchstens −5 Gold wird Forschung halbiert und Militär verliert 1 LP/R.')
  add(rules, 'p', 'Finanzpolitik: Ausgewogen ohne Modifikator; Merkantilismus tauscht je Stadt 1 Nahrung gegen 1 Gold; Kriegswirtschaft bringt je Stadt 1 Arbeit und kostet je Militäreinheit 1 zusätzliches Gold/R. Rush-Buy kostet 1 Gold je angefangene 2 fehlende Arbeit.')
  add(rules, 'p', 'Flusstal liefert 2 Nahrung / 1 Arbeit / 1 Gold und zählt wie Aue für Ägypten & Nilometer. Ein Flussdelta bringt zusätzlich 2 Nahrung und 1 Gold. Optik bringt Küstenstädten mit Meer im Gebiet +2 Gold. Nach einem Handelsabschluss (+3 Gold) gilt 4 Runden Handelspause.')
  add(rules, 'p', 'Jedes Reich startet mit einem Bauarbeiter. Weitere Bauarbeiter sind ohne Forschung verfügbar. Sie bauen auf ihrem Standort im eigenen Gebiet sowie auf neutralen, begehbaren Feldern außerhalb der Grenzen (nicht in fremdem Gebiet und nicht auf Stadtfeldern) einmal pro Runde. Straßen außerhalb der Grenzen sind sofort für Bewegung und Handel nutzbar; Erträge und Rohstoffe anderer Modernisierungen zählen ab Eingemeindung. Bei einer eigenen Stadt oder direkt daneben können sie nach dem Bewegen noch bauen. Jeder Neubau ersetzt das bisherige Bauwerk. Ressourcen auf einem Stadtfeld sind automatisch erschlossen; auf Stadtfeldern selbst können Bauarbeiter keine Modernisierungen errichten.')
  const stock = [
    ['Geländeausbau', Object.values(improvements).map(({name,bonus}) => [name, bonus])],
    ['Gelände', Object.entries(state.yields).map(([name, values]) => [name, yields(values)])],
    ['Einheiten · ' + profileName(viewer()), Object.entries(state.units).map(([name, values]) => {
      const [,, damage, range, need] = values
      return [name, cost(values) + ' · ' + damage + ' Schaden · Reichweite ' + range + prereq(need ? [need] : [])]
    })],
    ['Forschung · ' + profileName(viewer()), Object.entries(state.tech).map(([name, [knowledge, needs]]) => [name, knowledge + ' Wissen' + prereq(needs)])],
    ['Doktrinen', Object.values(state.profiles).map(profile => [(profile.leader ? profile.leader + ' (' + profile.name + ')' : profile.name), profile.style])]
  ]
  for (const [title, rows] of stock) {
    const group = add(rules, 'div', undefined, 'catalog-group')
    add(group, 'h3', title)
    for (const [name, detail] of rows) {
      const row = add(group, 'p')
      add(row, 'strong', name)
      row.append(' · ' + detail)
    }
  }
}

function showStats() {
  const {v} = state
  const box = $('stats')
  box.replaceChildren()
  const entries = v.civs ? Object.entries(v.civs) : (v.economy ? [[state.player, v.economy]] : [])
  for (const [realm, faction] of entries) {
    const card = add(box, 'div', undefined, 'stat-card')
    card.style.borderLeftColor = colors[realm]
    const civCities = Object.values(v.cities || {}).filter(city => city.c === realm)
    const goldInc = civCities.reduce((sum, city) => sum + (city.income?.[2] || 0), 0)
    const sciInc = civCities.reduce((sum, city) => sum + (city.income?.[3] || 0), 0)
    add(card, 'p', rulerLabel(realm) + ' · ' + faction.gold + ' Gold (+' + goldInc + '/R) · ' + faction.science + ' Wissen (+' + sciInc + '/R)')
    if (faction.goal) {
      const techCatalog = state.catalogs?.[realm]?.tech || state.tech
      const target = techCatalog?.[faction.goal]?.[0] || 1
      const qTail = Array.isArray(faction.research_queue) && faction.research_queue.length
        ? ' → ' + faction.research_queue.map(techLabel).join(' → ')
        : ''
      add(card, 'p', 'Forschung: ' + techLabel(faction.goal) + ' · ' + faction.science + ' / ' + target + ' Wissen' + qTail)
      addBar(card, faction.science, target, 'progress-sci')
    } else if (realm === state.player && canManageOwnRealm() && adminOptions().some(a => a.type === 'RESEARCH')) {
      const button = add(card, 'button', 'Forschung frei')
      button.type = 'button'
      button.id = 'research-notice'
      button.setAttribute('aria-controls', 'science-menu')
      button.onclick = openScienceMenu
    } else {
      add(card, 'p', 'Forschung frei', 'muted')
    }
    if (faction.tech?.length) add(card, 'p', 'Erforscht: ' + faction.tech.map(techLabel).join(', '), 'muted')
  }
}

const economyPolicyDetails = {
  BALANCED: ['Ausgewogen', 'Keine Boni oder Aufschläge.'],
  MERCANTILISM: ['Merkantilismus', '+1 Gold und −1 Nahrung je Stadt und Runde.'],
  WAR_ECONOMY: ['Kriegswirtschaft', '+1 Arbeit je Stadt; +1 Militärunterhalt je Einheit.'],
}

function signedGold(value) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return sign + Math.abs(value)
}

function renderTreasury(summary, faction, advisor) {
  const button = $('treasury-button')
  const balance = $('treasury-balance')
  const delta = $('treasury-delta')
  const lockBadge = $('treasury-lock')
  const tip = $('treasury-tip')
  if (!summary) {
    balance.textContent = (faction.gold ?? 0) + ' Gold'
    delta.textContent = ''
    if (lockBadge) {
      lockBadge.hidden = true
      lockBadge.textContent = ''
    }
    button.classList.remove('is-positive', 'is-neutral', 'is-negative', 'is-low')
    button.setAttribute('aria-label', 'Schatzkammer · Wirtschaftsberater öffnen')
    if (tip) tip.textContent = ''
    return
  }
  const net = summary.net_per_turn
  const deficitStatus = describeDeficitStatus(summary)
  const deficit = net < 0 || summary.treasury < 0 || deficitStatus.inDeficit
  balance.textContent = summary.treasury + ' Gold'
  delta.textContent = signedGold(net) + '/R'
  if (lockBadge) {
    lockBadge.hidden = !deficitStatus.pillText
    lockBadge.textContent = deficitStatus.pillText ? '🔒 ' + deficitStatus.pillText : ''
  }
  button.classList.toggle('is-negative', deficit)
  button.classList.toggle('is-positive', !deficit && net > 0)
  button.classList.toggle('is-neutral', !deficit && net === 0)
  button.classList.toggle('is-low', !deficitStatus.inDeficit && summary.treasury >= 0 && summary.treasury < 15)
  const rounds = advisor?.rounds_to_zero || 0
  const tooltip = [
    'Einnahmen: +' + summary.income.total + ' Gold/Runde',
    'Ausgaben: −' + summary.upkeep.total + ' Gold/Runde',
    'Netto: ' + signedGold(net) + ' Gold/Runde',
  ]
  if (deficitStatus.inDeficit) {
    tooltip.push(deficitStatus.stageTitle + ' · ' + deficitStatus.deficitRounds +
      (deficitStatus.deficitRounds === 1 ? ' Defizitrunde' : ' Defizitrunden'))
    tooltip.push(deficitStatus.effectText)
    if (deficitStatus.goldLocked) tooltip.push(deficitStatus.locksText)
    if (deficitStatus.lastAction) tooltip.push('Letzte Maßnahme: ' + deficitStatus.lastAction)
  } else if (net < 0) {
    tooltip.push(rounds > 0
      ? 'Schatzkammer leer in ' + rounds + (rounds === 1 ? ' Runde' : ' Runden')
      : 'Schatzkammer leer – Defizit frisst die Reserve')
  }
  tooltip.push('Klick oder Taste G: Wirtschaftsberater öffnen')
  if (tip) tip.textContent = tooltip.join('\n')
  button.setAttribute('aria-label', 'Schatzkammer ' + summary.treasury + ' Gold, Netto ' +
    signedGold(net) + ' Gold pro Runde' +
    (deficitStatus.pillText ? ', ' + deficitStatus.pillText : '') +
    ' · Wirtschaftsberater öffnen')
}

function renderFinance() {
  if (!state) return
  const summary = state.v.economySummary
  const advisor = state.v.economyAdvisor
  const civ = viewer()
  const faction = state.v.economy || state.v.civs?.[civ] || {}
  renderTreasury(summary, faction, advisor)
  const stock = $('stock-strip')
  const listing = $('stock-list')
  stock.hidden = listing.hidden = !state.v.supply
  if (state.v.supply) {
    const goods = Object.entries(state.v.supply).filter(([,n])=>n>0)
    stock.textContent = 'Rohstoffe · ' + (goods.slice(0,4).map(([k,n])=>(resources[k] || '◆')+n).join(' ') || '–') +
      (goods.length>4 ? ' +' + (goods.length-4) : '')
    const text = goods.map(([k,n])=>resourceName(k)+' × '+n).join(' · ') || 'Noch keine Rohstoffe verfügbar'
    listing.replaceChildren()
    add(listing,'strong','Verfügbar im Reich')
    add(listing,'p',text)
    add(listing,'p','Luxusgüter · +' + (state.v.luxury || 0) + ' Zufriedenheit')
    for (const deal of state.v.contracts || []) {
      const other = deal.seller===civ ? deal.buyer : deal.seller
      add(listing,'p',profileName(other)+' · '+dealSummary(deal))
    }
  }
  if (!$('finance-menu').open || !summary) return

  const net = summary.net_per_turn
  const rounds = advisor?.rounds_to_zero || 0
  const deficitStatus = describeDeficitStatus(summary)
  const kpis = $('finance-kpis')
  kpis.replaceChildren()
  const bankLabel = deficitStatus.bankruptcyLevel > 0
    ? `Stufe ${deficitStatus.bankruptcyLevel} · ${deficitStatus.deficitRounds} R.`
    : deficitStatus.deficitRounds > 0
      ? `${deficitStatus.deficitRounds} R. im Minus`
      : 'Keine (0 R.)'
  const entries = [
    ['Schatzkammer', summary.treasury + ' Gold', summary.treasury < 0 ? 'is-negative' : ''],
    ['Einnahmen / Runde', '+' + summary.income.total + ' Gold', ''],
    ['Ausgaben / Runde', '−' + summary.upkeep.total + ' Gold', ''],
    ['Netto / Runde', signedGold(net) + ' Gold', net < 0 ? 'is-negative' : net > 0 ? 'is-positive' : 'is-neutral'],
    ['Defizit / Bankrott', bankLabel, deficitStatus.inDeficit ? 'is-negative' : 'is-positive'],
    ['Gold-Ausgaben', deficitStatus.goldLocked ? '🔒 Gesperrt' : 'Frei verfügbar',
      deficitStatus.goldLocked ? 'is-negative' : 'is-positive'],
  ]
  if (net < 0 && !deficitStatus.goldLocked) {
    entries.splice(4, 0, ['Bis 0 Gold', rounds > 0
      ? (rounds === 1 ? 'noch 1 Runde' : 'noch ' + rounds + ' Runden')
      : 'Schatzkammer leer', 'is-negative'])
  }
  for (const [label, value, tone] of entries) {
    const card = add(kpis, 'div', undefined, ('finance-kpi ' + tone).trim())
    add(card, 'span', label)
    add(card, 'strong', value)
  }

  const noticeEl = $('finance-notice')
  noticeEl.replaceChildren()
  noticeEl.className = 'finance-notice'
  if (deficitStatus.inDeficit) {
    const box = add(noticeEl, 'div', undefined, 'finance-lock-banner')
    add(box, 'strong', '⚠ ' + deficitStatus.stageTitle +
      ' (' + deficitStatus.deficitRounds + (deficitStatus.deficitRounds === 1 ? ' Defizitrunde' : ' Defizitrunden') + ')')
    add(box, 'span', deficitStatus.effectText)
    if (deficitStatus.lockItems.length) {
      const chips = add(box, 'div', undefined, 'finance-lock-chips')
      for (const lock of deficitStatus.lockItems) add(chips, 'span', '🔒 ' + lock, 'finance-lock-chip')
    }
    if (deficitStatus.lastAction) add(box, 'span', 'Letzte Maßnahme: ' + deficitStatus.lastAction)
    if (deficitStatus.reliefHint) add(box, 'small', deficitStatus.reliefHint, 'muted')
  } else {
    const warnings = []
    if (summary.notice) warnings.push(summary.notice)
    if (summary.treasury === 0 && net < 0) {
      warnings.push('Die Schatzkammer steht bei 0 Gold – im nächsten Rundenwechsel greift Bankrott-Stufe 1.')
    } else if (net < 0) {
      warnings.push((rounds > 0
        ? 'Defizit-Vorwarnung: In ' + rounds + (rounds === 1 ? ' Runde' : ' Runden') + ' ist die Schatzkammer leer.'
        : 'Defizit-Vorwarnung: Die Schatzkammer schrumpft jede Runde.') +
        ' Sobald Gold unter 0 fällt, werden Beschleunigen & Spionage gesperrt.')
    }
    noticeEl.textContent = warnings.join(' ')
    noticeEl.classList.toggle('is-warning', warnings.length > 0)
  }

  const breakdown = $('finance-breakdown')
  breakdown.replaceChildren()
  const routes = summary.road_routes || []
  const ledgers = [
    ['Einnahmen', '+' + summary.income.total + ' / R', [
      ['Gelände & Modernisierungen', summary.income.tiles],
      ['Gebäude', summary.income.buildings],
      ['Handel & Politik', summary.income.trade],
      ['Straßen-Handelsrouten (' + routes.length + (routes.length === 1 ? ' Route' : ' Routen') + ')',
        summary.road_trade_income || 0, 'finance-sub', 'Ist in „Handel & Politik“ enthalten'],
      ['Weltwunder & Sonderboni', summary.income.wonders],
      ['Plünderung & Einmaliges', summary.income.loot],
    ]],
    ['Ausgaben', '−' + summary.upkeep.total + ' / R', [
      ['Gebäude-Unterhalt', -summary.upkeep.buildings],
      ['Zivile Einheiten', -summary.upkeep.units_civil],
      ['Militärische Einheiten', -summary.upkeep.units_military],
      ['Übersee-Versorgung', -summary.upkeep.units_overseas],
      ['Diplomatie & Tribute', -summary.upkeep.diplomacy],
    ]],
  ]
  for (const [heading, total, items] of ledgers) {
    const column = add(breakdown, 'div', undefined, 'finance-ledger')
    const head = add(column, 'div', undefined, 'finance-ledger-head')
    add(head, 'h4', heading)
    add(head, 'span', total, 'finance-ledger-total')
    for (const [label, amount, kind, note] of items) {
      const row = add(column, 'div', undefined, ('finance-line ' + (kind || '')).trim())
      add(row, 'span', label)
      add(row, 'strong', signedGold(amount))
      if (note) row.title = note
    }
  }
  const netRow = add(breakdown, 'div', undefined, 'finance-line finance-net')
  add(netRow, 'span', 'Netto pro Runde')
  add(netRow, 'strong', signedGold(net) + ' Gold')

  const costs = $('finance-costs')
  costs.replaceChildren()
  const appendCostGroup = (heading, items, kind) => {
    add(costs, 'h4', heading)
    if (!items.length) {
      add(costs, 'p', 'Keine laufenden Kosten.', 'muted')
      return
    }
    for (const item of items) {
      const row = add(costs, 'div', undefined, 'finance-cost-row')
      add(row, 'span', item.name + ' · ' + item.upkeep + ' Gold/R' + (item.overseas ? ' · Übersee' : ''))
      const jump = add(row, 'button', 'Auf Karte')
      jump.type = 'button'
      jump.title = kind === 'city' ? 'Stadt auf der Karte zeigen' : 'Einheit auf der Karte zeigen'
      jump.onclick = () => focusFinanceTarget(kind, item.id)
    }
  }
  appendCostGroup('Städte', summary.top_cost_cities || [], 'city')
  appendCostGroup('Einheiten', summary.top_cost_units || [], 'unit')

  const policies = $('finance-policies')
  policies.replaceChildren()
  const activePolicy = faction.economy_policy || 'BALANCED'
  for (const [policy, [label, tradeoff]] of Object.entries(economyPolicyDetails)) {
    const card = add(policies, 'article', undefined, 'finance-policy')
    const heading = add(card, 'div', undefined, 'finance-policy-heading')
    add(heading, 'strong', label)
    add(heading, 'span', activePolicy === policy ? 'Aktiv' : '', 'muted')
    add(card, 'p', tradeoff)
    const action = options().find(option =>
      option.type === 'ECONOMY_POLICY' && option.policy === policy
    )
    const button = add(card, 'button', activePolicy === policy ? 'Aktuelle Politik' : 'Einführen')
    button.type = 'button'
    button.disabled = activePolicy === policy || !action || busy || plan.length >= 8
    button.onclick = () => preview([...plan, action])
  }

  const cityTable = $('finance-city-table')
  cityTable.replaceChildren()
  const cityRows = advisor?.cities || []
  if (!cityRows.length) {
    add(cityTable, 'p', advisor
      ? 'Keine Städte in diesem Reich.'
      : 'Städtetabelle benötigt den aktuellen Serverstand (Server neu starten).', 'muted')
    return
  }
  const scroll = add(cityTable, 'div', undefined, 'finance-table-scroll')
  const table = add(scroll, 'table', undefined, 'finance-table')
  const headRow = add(add(table, 'thead'), 'tr')
  for (const label of ['Stadt', 'Bevölkerung', 'Gold-Ertrag', 'Unterhalt', 'Saldo', 'Bauprojekt', 'Aktion']) {
    const cell = add(headRow, 'th', label)
    cell.scope = 'col'
  }
  const body = add(table, 'tbody')
  for (const row of cityRows) {
    const tr = add(body, 'tr')
    const name = add(tr, 'th', row.name)
    name.scope = 'row'
    add(tr, 'td', String(row.population), 'finance-num')
    add(tr, 'td', signedGold(row.gold_income), 'finance-num')
    add(tr, 'td', row.upkeep ? '−' + row.upkeep : '0', 'finance-num')
    add(tr, 'td', signedGold(row.balance), 'finance-num ' +
      (row.balance > 0 ? 'finance-ink-positive' : row.balance < 0 ? 'finance-ink-negative' : ''))
    const projectCell = add(tr, 'td', row.project
      ? row.project + ' · ' + row.work_remaining + ' Arbeit' +
        (row.rounds_remaining > 0
          ? ' · noch ' + row.rounds_remaining + (row.rounds_remaining === 1 ? ' Runde' : ' Runden')
          : row.work_remaining > 0 ? ' · diese Runde fertig' : '')
      : 'Kein Bauprojekt', row.project ? 'finance-project' : 'finance-project muted')
    const rowBreakdown = workBreakdownText(row.work_factors)
    if (rowBreakdown) {
      projectCell.title = 'Arbeit/Runde +' + row.work_per_turn + ': ' + rowBreakdown
    }
    const actions = add(tr, 'td', undefined, 'finance-row-actions')
    const jump = add(actions, 'button', 'Auf Karte')
    jump.type = 'button'
    jump.title = 'Stadt auf der Karte zeigen'
    jump.onclick = () => focusFinanceTarget('city', row.id)
    if (row.project) {
      const action = options().find(option => option.type === 'RUSH_BUY' && option.city === row.id)
      const rush = add(actions, 'button', 'Beschleunigen · ' + row.rush_cost + ' Gold')
      rush.type = 'button'
      rush.disabled = !action || busy || plan.length >= 8
      rush.title = action
        ? 'Restliche ' + row.work_remaining + ' Arbeit für ' + row.rush_cost + ' Gold sofort abschließen'
        : deficitStatus.goldLocked
          ? 'Gesperrt: Schatzkammer im Minus (' + deficitStatus.stageTitle + ')'
          : 'Nicht genug Gold oder nicht dein aktiver Zug'
      rush.onclick = () => preview([...plan, action])
    }
  }
}

function focusFinanceTarget(kind, id) {
  const object = kind === 'city' ? state.v.cities?.[id] : state.v.units?.[id]
  if (!object) return
  if ($('finance-menu').open) $('finance-menu').close()
  selected = object.p
  showMap(true)
  $('map').scrollIntoView({block: 'nearest'})
  showOrders()
  controls()
}

function openFinanceMenu() {
  if (!state || !state.v.economySummary || $('finance-menu').open) return
  $('finance-menu').showModal()
  renderFinance()
  $('finance-close').focus()
}

// Wissenschaftsmenü: Technologie-Illustrationen, Info-Buttons ('i') mit Detail-Popover
// sowie automatische Ziel-/Pfad-Forschung (RESEARCH_TARGET) mit Warteschlange.
let activeScienceInfoTech = null

function firstResearchRequired() {
  return requiresFirstResearch(state?.round, atLiveTurn(), economy(), options())
}

function openScienceMenu() {
  if (!state || $('science-menu').open || hasOpenModal()) return false
  council.show(SCIENCE)
  return true
}

function dispatchResearchSelection(techName, catalog, faction) {
  const foreign = isForeignTurn()
  if (!state || (foreign ? manageBusy : busy) || !canManageOwnRealm() || (!foreign && plan.length >= 8)) return
  const direct = adminOptions().find(a => a.type === 'RESEARCH' && a.tech === techName)
  const hasQueue = Array.isArray(faction?.research_queue) && faction.research_queue.length > 0
  // Standard 1-step RESEARCH when no active goal/queue exists (or switching immediately during foreign turn);
  // RESEARCH_TARGET handles multi-step prerequisites (e.g. Archiv -> Optik) and queue rewriting.
  if (direct && (foreign || !faction?.goal) && !hasQueue) {
    executeCivicActions([direct])
    return
  }
  const path = planResearchPath(catalog, faction?.tech || [], faction?.goal || null, techName)
  if (!path.length) return
  executeCivicActions([{type: 'RESEARCH_TARGET', tech: techName}])
}

function renderScienceMenu() {
  const body = $('science-body')
  if (!body) return
  body.replaceChildren()
  if (!state) return
  const realm = viewer()
  const faction = economy()
  if (!faction) {
    add(body, 'p', 'Keine Forschungsdaten verfügbar.', 'muted')
    return
  }
  const catalog = state.catalogs?.[realm]?.tech || state.tech || {}
  const unitCat = state.catalogs?.[realm]?.units || state.units || {}
  const ownBuildings = realmBuildings(state.special?.[realm])
  const buildings = Object.fromEntries(Object.entries(state.buildings || {}).filter(([name]) =>
    !state.uniqueBuildings?.[name] || ownBuildings.includes(name)))
  const researched = faction.tech || []
  const {goal, queue, chain, target: finalTarget} = activeResearchChain(faction, catalog)
  const foreign = isForeignTurn()
  const canCommand = canManageOwnRealm() && (foreign ? !manageBusy : (!busy && plan.length < 8))
  const civCities = Object.values(state.v.cities || {}).filter(c => c.c === realm)
  const sciencePerTurn = civCities.reduce((sum, c) => sum + (c.income?.[3] || 0), 0)

  const required = firstResearchRequired()
  $('science-close').hidden = required
  const subtitleText = required
    ? 'Wähle deine erste Technologie – oder klicke direkt ein späteres Forschungsziel (z. B. Optik).'
    : goal
      ? techLabel(goal) + ' · ' + faction.science + ' / ' + catalog[goal][0] + ' Wissen' +
        (queue.length ? ' · Pfad: ' + chain.map(techLabel).join(' → ') : '') +
        (foreign ? ' · Fremder Zug (Wechsel sofort aktiv)' : '')
      : canManageOwnRealm()
        ? 'Wähle eine Technologie oder ein mehrstufiges Forschungsziel.' + (foreign ? ' (Fremder Zug: sofort aktiv)' : '')
        : 'Forschung und Zielwahl sind im eigenen Zug möglich.'
  write('science-subtitle', subtitleText)
  if (goal && catalog[goal]) addBar(body, faction.science, catalog[goal][0], 'progress-sci')

  // Active Research Path & Queue Bar
  if (chain.length > 0) {
    const queueBar = add(body, 'section', undefined, 'science-queue-bar')
    queueBar.setAttribute('aria-label', 'Aktiver Forschungspfad und Warteschlange')
    const stepsWrap = add(queueBar, 'div', undefined, 'science-queue-steps')
    add(stepsWrap, 'strong', queue.length ? '🎯 Forschungspfad:' : 'Aktive Forschung:', 'science-queue-title')
    chain.forEach((stepTech, idx) => {
      if (idx > 0) add(stepsWrap, 'span', '→', 'science-queue-arrow')
      const chip = add(stepsWrap, 'span', undefined,
        'science-queue-chip' + (idx === 0 ? ' is-current' : idx === chain.length - 1 ? ' is-target' : ''))
      const stepLabel = add(chip, 'button',
        `${idx + 1}. ${techLabel(stepTech)}` + (idx === 0 ? ` (${faction.science}/${catalog[stepTech][0]})` : ` (${catalog[stepTech][0]})`),
        'science-queue-chip-info')
      stepLabel.type = 'button'
      stepLabel.title = 'Details zu ' + stepTech + ' öffnen'
      stepLabel.onclick = () => {
        activeScienceInfoTech = stepTech
        renderScienceMenu()
      }
      if (idx > 0 && canCommand) {
        const removeBtn = add(chip, 'button', '×', 'science-queue-remove')
        removeBtn.type = 'button'
        removeBtn.title = stepTech + ' (und abhängige Folgeschritte) aus der Warteschlange entfernen'
        removeBtn.setAttribute('aria-label', stepTech + ' aus Forschungs-Warteschlange entfernen')
        removeBtn.onclick = () => {
          executeCivicActions([removeQueuedTechAction(chain, stepTech, catalog)])
        }
      }
    })
    if (queue.length > 0 && canCommand) {
      const clearBtn = add(queueBar, 'button', 'Warteschlange leeren', 'science-queue-clear')
      clearBtn.type = 'button'
      clearBtn.title = 'Folgeschritte entfernen, aktuelle Forschung beibehalten'
      clearBtn.onclick = () => executeCivicActions([{type: 'RESEARCH_TARGET', tech: null}])
    }
  }

  const scroll = add(body, 'div', undefined, 'tree-scroll')
  scroll.tabIndex = 0
  scroll.setAttribute('aria-label', 'Technologiebaum · horizontal verschiebbar')
  const tree = add(scroll, 'div', undefined, 'tech-tree')
  const {nodes, edges} = researchLayout(catalog)
  const columns = 1 + Math.max(...nodes.map(n => n.col))
  const rows = 1 + Math.max(...nodes.map(n => n.row))
  const width = columns * 370 - 110
  scroll.style.overflowY = 'auto'
  scroll.style.maxHeight = 'min(55vh, 570px)'
  tree.style.width = width + 'px'
  tree.style.gridTemplateColumns = Array(columns).fill('260px').join(' 110px ')
  tree.style.gridTemplateRows = '30px repeat(' + rows + ', 100px)'
  const headings = ['Grundlagen', 'Fortschritte', 'Vertiefung', 'Staatslehre']
  for (const [i, title] of headings.slice(0, columns).entries()) {
    const heading = add(tree, 'div', title, 'tree-heading')
    heading.style.gridColumn = 1 + 2 * i
  }
  const chainSet = new Set(chain)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + rows*100)
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.setAttribute('aria-hidden', 'true')
  tree.append(svg)
  for (const {from, to, path} of edges) {
    const line = document.createElementNS(svg.namespaceURI, 'path')
    line.setAttribute('d', path)
    const isKnown = researched.includes(from) && researched.includes(to)
    const isQueuedEdge = chainSet.has(to) && (researched.includes(from) || chainSet.has(from))
    line.setAttribute('class', [isKnown ? 'known' : '', isQueuedEdge ? 'queued-path' : ''].filter(Boolean).join(' '))
    line.dataset.from = from
    line.dataset.to = to
    svg.append(line)
  }

  const advice = add(tree, 'aside', undefined, 'tree-advice')
  if (columns > 3) advice.style.gridArea = '2 / 7 / 5 / 8'
  const portrait = add(advice, 'img')
  portrait.src = leaderPortraits[realm]
  portrait.alt = ''
  add(advice, 'strong', rulerLabel(realm))
  const tip = add(advice, 'p')
  tip.setAttribute('role', 'status')
  tip.setAttribute('aria-live', 'polite')
  const intro = required
    ? 'Klicke auf eine Grundlagentechnologie oder wähle direkt ein Fernziel wie Optik – der Pfad wird automatisch geplant.'
    : 'Jede Karte zeigt ihr Artwork und einen [i]-Button für alle Effekte. Auch gesperrte Technologien lassen sich direkt als Forschungsziel wählen.'
  tip.textContent = intro

  if (activeScienceInfoTech && !catalog[activeScienceInfoTech]) {
    activeScienceInfoTech = null
  }

  const highlightPathFor = techName => {
    const previewChain = new Set(planResearchPath(catalog, researched, goal, techName))
    for (const line of svg.children) {
      const hit = line.dataset.to === techName ||
        (previewChain.has(line.dataset.to) && (researched.includes(line.dataset.from) || previewChain.has(line.dataset.from)))
      line.classList.toggle('highlight', hit)
    }
  }

  for (const {name, col, row} of nodes) {
    const detail = describeTechDetails(name, {
      catalog,
      researched,
      goal,
      queue,
      units: unitCat,
      buildings,
      wonders: state.wonders || {},
      unitEffects: state.unitEffects || {},
      buildingEffects: state.buildingEffects || {},
      wonderEffects: state.wonderEffects || {},
      scienceStock: faction.science || 0,
      sciencePerTurn,
    })
    const status = detail.status
    const isSelectable = canCommand && status !== 'Erforscht' &&
      !(status === 'In Forschung' && queue.length === 0) &&
      !(detail.isFinalTarget && finalTarget === name)

    const card = add(tree, 'article', undefined, 'tech-card')
    card.dataset.tech = name
    card.dataset.status = status
    if (activeScienceInfoTech === name) card.classList.add('is-inspected')
    card.style.gridArea = (row + 2) + ' / ' + (col * 2 + 1)

    const mainEl = isSelectable ? add(card, 'button', undefined, 'tech-card-main') : add(card, 'div', undefined, 'tech-card-main')
    if (isSelectable) {
      mainEl.type = 'button'
      mainEl.onclick = () => dispatchResearchSelection(name, catalog, faction)
    } else {
      mainEl.tabIndex = 0
    }

    const artWrap = add(mainEl, 'span', undefined, 'tech-art-wrap')
    const artImg = add(artWrap, 'img', undefined, 'tech-art')
    artImg.src = detail.artwork.src
    artImg.alt = ''
    artImg.decoding = 'async'
    artImg.onerror = () => {
      if (artImg.src !== detail.artwork.fallback) artImg.src = detail.artwork.fallback
    }

    const metaWrap = add(mainEl, 'span', undefined, 'tech-card-meta')
    add(metaWrap, 'strong', techLabel(name))
    add(metaWrap, 'small', detail.cost + ' Wissen' +
      (detail.estimatedTurns && (status === 'In Forschung' || status === 'Verfügbar') ? ` · ~${detail.estimatedTurns} R.` : ''))
    const statusBadgeText = status === 'In Warteschlange' && detail.queuePosition
      ? (detail.isFinalTarget ? `🎯 Ziel (#${detail.queuePosition})` : `Warteschlange #${detail.queuePosition}`)
      : status
    add(metaWrap, 'b', statusBadgeText, 'tech-status-label')
    const firstEffect = detail.effects[0]?.label || ''
    if (firstEffect) add(metaWrap, 'span', firstEffect, 'tech-preview')

    const hoverSummary = [
      `${techLabel(name)} (${detail.cost} Wissen · ${status})`,
      detail.prerequisites.length
        ? 'Voraussetzungen: ' + detail.prerequisites.map(p => techLabel(p.name) + (p.met ? ' ✓' : '')).join(', ')
        : 'Keine Vorbedingungen',
      detail.effects.length
        ? 'Effekte: ' + detail.effects.slice(0, 3).map(e => e.label).join(', ')
        : '',
      status === 'Gesperrt' && detail.path.length > 1
        ? 'Klick setzt Forschungsziel (' + detail.path.map(techLabel).join(' → ') + ')'
        : '',
    ].filter(Boolean).join(' · ')
    mainEl.title = hoverSummary
    mainEl.setAttribute('aria-label', hoverSummary)
    mainEl.onmouseenter = mainEl.onfocus = () => {
      tip.textContent = hoverSummary
      highlightPathFor(name)
    }

    const infoBtn = add(card, 'button', 'i', 'tech-info-btn')
    infoBtn.type = 'button'
    infoBtn.title = 'Details & konkrete Effekte zu ' + name
    infoBtn.setAttribute('aria-label', 'Details zu ' + techLabel(name))
    infoBtn.setAttribute('aria-controls', 'science-detail-panel')
    infoBtn.setAttribute('aria-expanded', String(activeScienceInfoTech === name))
    infoBtn.onclick = event => {
      event.stopPropagation()
      activeScienceInfoTech = activeScienceInfoTech === name ? null : name
      renderScienceMenu()
      $('science-detail-panel')?.focus?.({preventScroll: true})
    }
  }

  // Enlarged Technology Info Panel / Popover
  if (activeScienceInfoTech && catalog[activeScienceInfoTech]) {
    const info = describeTechDetails(activeScienceInfoTech, {
      catalog,
      researched,
      goal,
      queue,
      units: unitCat,
      buildings,
      wonders: state.wonders || {},
      unitEffects: state.unitEffects || {},
      buildingEffects: state.buildingEffects || {},
      wonderEffects: state.wonderEffects || {},
      scienceStock: faction.science || 0,
      sciencePerTurn,
    })
    const panel = add(body, 'section', undefined, 'science-detail-panel')
    panel.id = 'science-detail-panel'
    panel.tabIndex = -1
    panel.setAttribute('role', 'region')
    panel.setAttribute('aria-label', 'Technologie-Details: ' + info.name)

    const artLarge = add(panel, 'img', undefined, 'science-detail-art')
    artLarge.src = info.artwork.src
    artLarge.alt = 'Illustration · ' + info.name
    artLarge.width = 116
    artLarge.height = 116
    artLarge.onerror = () => {
      if (artLarge.src !== info.artwork.fallback) artLarge.src = info.artwork.fallback
    }

    const content = add(panel, 'div', undefined, 'science-detail-content')
    const headRow = add(content, 'div', undefined, 'science-detail-head')
    const titleGroup = add(headRow, 'div', undefined, 'science-detail-title')
    add(titleGroup, 'h3', techLabel(info.name))
    add(titleGroup, 'span', info.status + ' · ' + info.cost + ' Wissen' +
      (info.estimatedTurns && info.status !== 'Erforscht' ? ` (~${info.estimatedTurns} R. bei +${sciencePerTurn} Wissen/R)` : ''),
      'science-detail-badge')
    const closeInfo = add(headRow, 'button', '×', 'science-detail-close')
    closeInfo.type = 'button'
    closeInfo.setAttribute('aria-label', 'Technologie-Details schließen')
    closeInfo.onclick = () => {
      const closedTech = info.name
      activeScienceInfoTech = null
      renderScienceMenu()
      const restore = document.querySelector('#science-body .tech-card[data-tech="' + closedTech.replace(/"/g, '\\"') + '"] .tech-info-btn')
      restore?.focus?.({preventScroll: true})
    }

    add(content, 'p', info.artwork.flavor, 'science-detail-flavor')

    const relations = add(content, 'div', undefined, 'science-detail-relations')
    const preBox = add(relations, 'div')
    add(preBox, 'strong', 'Voraussetzungen: ')
    if (!info.prerequisites.length) {
      add(preBox, 'span', 'Keine (sofort ab Runde 1 verfügbar)', 'muted')
    } else {
      for (const pre of info.prerequisites) {
        const chip = add(preBox, 'button', (pre.met ? '✓ ' : '○ ') + techLabel(pre.name),
          'science-rel-chip' + (pre.met ? ' is-met' : ' is-missing'))
        chip.type = 'button'
        chip.onclick = () => {
          activeScienceInfoTech = pre.name
          renderScienceMenu()
        }
      }
    }

    const nextBox = add(relations, 'div')
    add(nextBox, 'strong', 'Folge-Technologien: ')
    if (!info.followUps.length) {
      add(nextBox, 'span', info.name === 'Signal' ? (state.victory_progress?.science ? 'Gipfeltechnologie (Forschungssieg)' : 'Forschungssieg deaktiviert') : 'Keine weiteren Folgestufen', 'muted')
    } else {
      for (const nxt of info.followUps) {
        const chip = add(nextBox, 'button', '→ ' + techLabel(nxt), 'science-rel-chip')
        chip.type = 'button'
        chip.onclick = () => {
          activeScienceInfoTech = nxt
          renderScienceMenu()
        }
      }
    }

    if (info.effects.length) {
      const list = add(content, 'ul', undefined, 'science-detail-effects')
      for (const eff of info.effects) {
        const li = add(list, 'li')
        add(li, 'span', eff.category, 'science-effect-cat')
        add(li, 'strong', eff.label)
        li.append(' — ' + eff.detail)
      }
    } else {
      add(content, 'p', 'Grundlagenstufe für nachfolgende Entdeckungen.', 'muted')
    }

    if (info.status !== 'Erforscht') {
      const footer = add(content, 'div', undefined, 'science-detail-actions')
      if (info.path.length > 1) {
        add(footer, 'span',
          `Pfad: ${info.path.map(techLabel).join(' → ')} (${info.pathTotalCost} Wissen gesamt` +
          (info.pathEstimatedTurns ? ` · ~${info.pathEstimatedTurns} R.` : '') + ')',
          'science-path-summary')
      }
      if (canCommand) {
        if (info.status === 'In Warteschlange') {
          const rmBtn = add(footer, 'button', 'Aus Warteschlange entfernen')
          rmBtn.type = 'button'
          rmBtn.onclick = () => executeCivicActions([removeQueuedTechAction(chain, info.name, catalog)])
        }
        if (!(info.status === 'In Forschung' && queue.length === 0) && !(info.isFinalTarget && finalTarget === info.name)) {
          const pickLabel = info.path.length > 1
            ? `🎯 Als Forschungsziel planen (${info.path.map(techLabel).join(' → ')})`
            : info.status === 'In Forschung'
              ? 'Nur diese Technologie erforschen (Folge-Queue leeren)'
              : 'Jetzt erforschen'
          const pickBtn = add(footer, 'button', pickLabel, 'science-pick-btn')
          pickBtn.type = 'button'
          pickBtn.onclick = () => dispatchResearchSelection(info.name, catalog, faction)
        }
      }
    }
  }
}


function render(center = false) {
  const endButton = $('endgame-open-btn')
  endButton.hidden = false
  endButton.title = endButton.textContent = state.winner ? 'Endbericht' : 'Siegziele'
  if (state.winner) {
    auto = false
    write('msg', endMessage(state))
    observeEndgameTransition()
    if (state.winner === 'Ausgeschieden') {
      write('status', endMessage(state))
      $('slider').max = head
      $('slider').value = state.n
      controls()
      return
    }
  }
  syncDraftPlanWithState()
  observeCityProduction()
  observeWonderCompletions()
  loadDiplomacySession(state.game)
  reconcileUnitRoutes()
  syncAutoUnitSelection()
  const focusMode = center ? true : pendingSoftFocus ? 'soft' : false
  pendingSoftFocus = false
  const {event, profiles, active, round, winner, mode, n} = state
  $('slider').max = head
  $('slider').value = n
  const phase = winner ? state.outcome_text || 'Partie beendet' : 'Runde ' + round + ' · ' + rulerLabel(active)
  const mapTypeText = state.mapConfig ? formatMapBadge(state.mapConfig) + ' · ' : ''
  const sizeLabel = state.grid.layout === 'odd-r'
    ? (window.MeridianScreens.mapLabel(state.map_size) || ({tiny: 'Winzig'})[state.map_size] || state.map_size) + ' · '
    : ''
  write('status', phase + ' · Zug ' + n + ' von ' + head + ' · ' + mapTypeText + sizeLabel + state.grid.width + ' × ' + state.grid.height)
  const headingRealm = mode === 'arena' ? active : state.player
  write('title', mode === 'arena' ? 'KI-Arena · ' + rulerLabel(active) : rulerLabel(state.player))
  const playerPortrait = $('player-portrait')
  if (playerPortrait && leaderPortraits[headingRealm]) {
    playerPortrait.src = leaderPortraits[headingRealm]
    playerPortrait.alt = 'Porträt · ' + rulerLabel(headingRealm)
    playerPortrait.style.setProperty('--realm', colors[headingRealm] || '#d9b566')
  }
  $('traits').replaceChildren()
  for (const realm of mode === 'arena' ? Object.keys(profiles) : [state.player]) {
    const profile = profiles[realm]
    const line = add($('traits'), 'p', rulerLabel(realm) + ' · ' + profile.capital + ' · ' + profile.trait)
    line.style.borderLeft = '3px solid ' + colors[realm]
  }
  showStats()
  showCourt(state, add, addBar, openCityMenu)
  renderFinance()
  showMap(focusMode)
  showTerrainLegend()
  showDiplomacy()
  showSpecial()
  showCities()
  showOrders()
  showRules()
  syncMoodMusic()
  write('reason', plan.length ? 'Vorschau · ' + plan.length + '/8 Befehle' : [event.actor ? rulerLabel(event.actor) : '', event.source, event.reason].filter(Boolean).join(' · ') || 'Die Partie hat begonnen.')
  write('log', plan.length ? plan.map(describeAction).join('\n') : [
    ...(state.v.culture?.events || []),
    ...(event.actions || []).map(describeAction),
    ...(event.attempts || []).map(attempt => attempt.ms + ' ms · Tokens ' + (attempt.tokensIn ?? '–') + '/' + (attempt.tokensOut ?? '–') + ' · ' + (attempt.error || 'OK'))
  ].join('\n'))
  write('dump', JSON.stringify(state, null, 2))
  if ($('city-menu').open) renderCityMenu(cityMenuId)
  if ($('diplomacy-modal').open) renderDiplomacyModal(activeDiplomacyCiv)
  const firstCity = firstCityProductionRequired()
  if (firstCity.required && $('start-screen').hidden) {
    if ($('science-menu').open) $('science-menu').close()
    if (!$('city-menu').open || cityMenuId !== firstCity.cityId) {
      openCityMenu(firstCity.cityId, true)
    } else {
      renderCityMenu(cityMenuId)
    }
  } else if ($('science-menu').open) {
    if (economy()?.goal && $('science-close').hidden) $('science-menu').close()
    else council.refresh()
  } else if (firstResearchRequired() && $('start-screen').hidden && !$('city-menu').open) {
    openScienceMenu()
  }
  renderRound1Hint()
  controls()
  scheduleUnitRoutes()
  scheduleNextWonderPopup()
  scheduleNextCityMenu()
  scheduleNextDiplomacyEvent()
  maybeAutosaveTurn()
  observeEndgameTransition()
}

let previewPathCache = {key: '', value: null}
let lastAutosaveKey = ''
let autosaveBusy = false
let lastObservedWinnerKey = ''
let endgameHistory = null
let endgameMetric = 'power'
let replayTimer = null
let replayFrameIndex = 0

function stopReplayPlayback() {
  if (replayTimer) {
    clearInterval(replayTimer)
    replayTimer = null
  }
  const btn = $('replay-play')
  if (btn) btn.textContent = 'Abspielen'
}

function setSaveLoadStatus(text, isError = false) {
  const el = $('save-load-status')
  if (!el) return
  el.textContent = text || ''
  el.classList.toggle('is-error', Boolean(isError))
}

function formatSlotMeta(entry) {
  const s = entry.summary || {}
  const dt = entry.savedAt ? new Date(entry.savedAt) : null
  const timeText = dt && !Number.isNaN(dt.getTime())
    ? dt.toLocaleString('de-DE', {dateStyle: 'short', timeStyle: 'short'})
    : ''
  return [
    s.leader || s.realm || entry.bundle?.player,
    'Runde ' + (entry.round ?? entry.bundle?.round ?? 1),
    s.cities != null ? s.cities + ' Städte' : null,
    s.gold != null ? s.gold + ' Gold' : null,
    timeText || null,
  ].filter(Boolean).join(' · ')
}

function renderSaveLists() {
  const paint = (hostId, slots, allowDelete) => {
    const host = $(hostId)
    if (!host) return
    host.replaceChildren()
    if (!slots.length) {
      add(host, 'li', 'Noch keine Einträge.', 'qol-empty')
      return
    }
    for (const entry of slots) {
      const li = add(host, 'li', '', 'qol-save-item')
      const meta = add(li, 'div', '', 'qol-save-meta')
      add(meta, 'strong', entry.label || 'Spielstand')
      add(meta, 'small', formatSlotMeta(entry))
      const actions = add(li, 'div', '', 'qol-save-actions')
      const loadBtn = add(actions, 'button', 'Laden')
      loadBtn.type = 'button'
      loadBtn.onclick = () => importSaveBundle(entry.bundle, entry.label)
      if (allowDelete) {
        const delBtn = add(actions, 'button', 'Löschen')
        delBtn.type = 'button'
        delBtn.onclick = () => {
          const next = deleteSaveSlot(loadStoredSaves(localStorage, MANUAL_SAVE_STORAGE_KEY), entry.id)
          persistStoredSaves(localStorage, MANUAL_SAVE_STORAGE_KEY, next)
          renderSaveLists()
          setSaveLoadStatus('Speicherstand gelöscht.')
        }
      }
    }
  }
  paint('save-manual-list', loadStoredSaves(localStorage, MANUAL_SAVE_STORAGE_KEY), true)
  paint('save-auto-list', loadStoredSaves(localStorage, AUTOSAVE_STORAGE_KEY), false)
}

async function fetchSaveExport() {
  if (!state?.game) throw new Error('Keine aktive Partie zum Speichern.')
  return await api('api/save/export?game=' + encodeURIComponent(state.game))
}

async function maybeAutosaveTurn() {
  if (!state || state.mode !== 'human' || state.n !== head || state.winner || autosaveBusy) return
  if (state.active !== state.player) return
  const key = state.game + ':' + state.round
  if (key === lastAutosaveKey) return
  lastAutosaveKey = key
  autosaveBusy = true
  try {
    const bundle = await fetchSaveExport()
    const current = loadStoredSaves(localStorage, AUTOSAVE_STORAGE_KEY)
    const next = recordAutosave(current, {
      gameId: bundle.game,
      round: bundle.round,
      summary: bundle.summary,
      bundle,
    }, 5)
    persistStoredSaves(localStorage, AUTOSAVE_STORAGE_KEY, next)
    if ($('save-load-modal')?.open) renderSaveLists()
  } catch (err) {
    console.warn('Auto-Save fehlgeschlagen:', err)
  } finally {
    autosaveBusy = false
  }
}

async function importSaveBundle(bundle, label = '') {
  const check = validateSaveBundle(bundle)
  if (!check.ok) {
    setSaveLoadStatus(check.error, true)
    return
  }
  setSaveLoadStatus('Lade Spielstand …')
  try {
    const loaded = await api('api/save/import', check.bundle)
    state = loaded
    head = loaded.n
    localStorage.antike = loaded.game
    loadedFromSave = true
    plan = []
    planTurnKey = null
    selected = null
    auto = false
    autoBlocked = false
    lastAutosaveKey = loaded.game + ':' + loaded.round
    lastObservedWinnerKey = ''
    syncPersistedCityIds(loaded)
    resetWonderTracking(loaded)
    loadUnitRoutes(loaded.game, true)
    $('realm').value = loaded.player
    if ($('difficulty') && loaded.difficulty) $('difficulty').value = loaded.difficulty
    $('save-load-modal')?.close()
    $('endgame-modal')?.close()
    window.MeridianScreens.showGame()
    render(true)
    if (!loaded.winner) write('msg', (label ? label + ' geladen.' : 'Spielstand geladen.'))
  } catch (err) {
    setSaveLoadStatus(err?.message || 'Spielstand konnte nicht geladen werden.', true)
  }
}

function openSaveLoadModal() {
  window.sfx?.play?.('click')
  setSaveLoadStatus('')
  const manualBtn = $('save-manual-btn')
  const exportBtn = $('save-export-btn')
  const hasGame = Boolean(state?.game)
  if (manualBtn) manualBtn.disabled = !hasGame
  if (exportBtn) exportBtn.disabled = !hasGame
  renderSaveLists()
  const modal = $('save-load-modal')
  if (modal && !modal.open) modal.showModal()
}

function openHotkeysModal() {
  window.sfx?.play?.('click')
  const modal = $('hotkeys-modal')
  if (!modal) return
  if (modal.open) modal.close()
  else modal.showModal()
}

function paintReplayFrame(idx) {
  const timeline = endgameHistory?.timeline || []
  if (!timeline.length) return
  replayFrameIndex = Math.max(0, Math.min(timeline.length - 1, Number(idx) || 0))
  const slider = $('replay-slider')
  if (slider) slider.value = String(replayFrameIndex)
  write('replay-round-label', 'Runde ' + (timeline[replayFrameIndex]?.round ?? 1))
  renderReplayMiniMap($('replay-canvas'), endgameHistory, replayFrameIndex, colors)
}

function renderEndgameGraphs() {
  const host = $('endgame-graph-host')
  if (!host || !endgameHistory) return
  host.innerHTML = renderEndgameGraphSvg(endgameHistory.timeline, endgameMetric, endgameHistory.profiles || state?.profiles || {}, colors)
  document.querySelectorAll('#endgame-metric-tabs button').forEach(btn => {
    btn.setAttribute('aria-selected', String(btn.dataset.metric === endgameMetric))
  })
}

async function openEndgameModal() {
  if (!state?.game) return
  if (!state.winner) {
    const host = $('victory-lines')
    host.replaceChildren()
    for (const line of victoryLines(state)) add(host, 'p', line)
    $('victory-preview').showModal()
    return
  }
  stopReplayPlayback()
  const frame = state
  const modal = $('endgame-modal')
  const title = {draw: 'Remis', defeat: 'Niederlage', victory: 'Sieg'}[frame.outcome] || 'Partie beendet'
  write('endgame-badge', title)
  write('endgame-title', frame.outcome_text || title)
  write('endgame-subtitle', endMessage({...frame, outcome_text: null}))
  $('endgame-continue').disabled = frame.winner === 'Ausgeschieden'
  write('endgame-score', '…')
  $('endgame-stats')?.replaceChildren()
  if (!modal.open) modal.showModal()
  let history
  try {
    history = await api('api/history?game=' + encodeURIComponent(frame.game))
  } catch (err) {
    console.warn('Verlauf konnte nicht geladen werden:', err)
    history = {
      game: frame.game,
      grid: state.grid,
      tiles: [],
      profiles: state.profiles,
      player: state.player,
      winner: state.winner,
      victoryReason: state.victoryReason,
      finalRound: state.round,
      timeline: [],
    }
  }
  if (!modal.open || state.game !== frame.game || state.n !== frame.n) return
  endgameHistory = history
  const civId = state.mode === 'arena' ? state.winner_faction || state.active : state.player || 'A'
  const summary = computeEndgameScore(
    endgameHistory.timeline,
    civId,
    state.winner ?? endgameHistory.winner,
    state.victoryReason ?? endgameHistory.victoryReason
  )
  write('endgame-score', summary.score.toLocaleString('de-DE'))
  write('endgame-ruler-title', summary.title)
  const statsHost = $('endgame-stats')
  if (statsHost) {
    statsHost.replaceChildren()
    const pairs = [
      ['Städte', summary.stats.cities],
      ['Bevölkerung', summary.stats.pop],
      ['Gebiet', summary.stats.territory],
      ['Weltwunder', summary.stats.wonders],
      ['Kultur', summary.stats.culture],
      ['Forschung', summary.stats.science],
    ]
    for (const [label, val] of pairs) {
      const tile = add(statsHost, 'div', '', 'endgame-stat-tile')
      add(tile, 'span', label)
      add(tile, 'strong', String(val))
    }
  }
  endgameMetric = 'power'
  renderEndgameGraphs()
  const slider = $('replay-slider')
  const maxIdx = Math.max(0, (endgameHistory.timeline?.length || 1) - 1)
  if (slider) slider.max = String(maxIdx)
  paintReplayFrame(maxIdx)
}

function observeEndgameTransition() {
  if (!state || state.n !== head || !$('start-screen')?.hidden) return
  if (!state.winner) {
    lastObservedWinnerKey = ''
    return
  }
  const key = state.game + ':' + state.winner
  if (key === lastObservedWinnerKey) return
  lastObservedWinnerKey = key
  if (!$('endgame-modal')?.open) openEndgameModal()
}

$('start-save-load')?.addEventListener('click', openSaveLoadModal)
$('save-load-btn')?.addEventListener('click', openSaveLoadModal)
$('hotkeys-btn')?.addEventListener('click', openHotkeysModal)
$('endgame-open-btn')?.addEventListener('click', openEndgameModal)
$('save-load-close')?.addEventListener('click', () => $('save-load-modal')?.close())
$('save-load-modal')?.addEventListener('click', event => {
  if (event.target === $('save-load-modal')) $('save-load-modal').close()
})
$('hotkeys-close')?.addEventListener('click', () => $('hotkeys-modal')?.close())
$('hotkeys-modal')?.addEventListener('click', event => {
  if (event.target === $('hotkeys-modal')) $('hotkeys-modal').close()
})
$('endgame-close')?.addEventListener('click', () => {
  stopReplayPlayback()
  $('endgame-modal')?.close()
})
$('endgame-modal')?.addEventListener('close', stopReplayPlayback)
$('endgame-modal')?.addEventListener('click', event => {
  if (event.target === $('endgame-modal')) {
    stopReplayPlayback()
    $('endgame-modal').close()
  }
})
$('endgame-save-btn')?.addEventListener('click', openSaveLoadModal)
$('endgame-menu-btn')?.addEventListener('click', () => {
  stopReplayPlayback()
  $('endgame-modal')?.close()
  $('menu')?.click()
})
$('endgame-continue')?.addEventListener('click', async () => {
  if (!state?.game) return
  try {
    const next = await api('api/continue', {game: state.game})
    state = next
    head = next.n
    lastObservedWinnerKey = ''
    stopReplayPlayback()
    $('endgame-modal')?.close()
    render()
    write('msg', 'Endlosspiel fortgesetzt – nur noch eine Runde!')
  } catch (err) {
    write('msg', err?.message || 'Fortsetzen fehlgeschlagen.')
  }
})
$('endgame-metric-tabs')?.addEventListener('click', event => {
  const btn = event.target.closest('button[data-metric]')
  if (!btn) return
  window.sfx?.play?.('click')
  endgameMetric = btn.dataset.metric
  renderEndgameGraphs()
})
$('replay-slider')?.addEventListener('input', event => {
  stopReplayPlayback()
  paintReplayFrame(Number(event.target.value))
})
$('replay-play')?.addEventListener('click', () => {
  const timeline = endgameHistory?.timeline || []
  if (timeline.length < 2) return
  if (replayTimer) {
    stopReplayPlayback()
    return
  }
  if (replayFrameIndex >= timeline.length - 1) paintReplayFrame(0)
  $('replay-play').textContent = 'Pause'
  replayTimer = setInterval(() => {
    if (replayFrameIndex >= timeline.length - 1) {
      stopReplayPlayback()
      return
    }
    paintReplayFrame(replayFrameIndex + 1)
  }, 550)
})
$('save-manual-btn')?.addEventListener('click', async () => {
  try {
    const bundle = await fetchSaveExport()
    const customLabel = $('save-slot-name')?.value?.trim()
    const next = upsertManualSave(loadStoredSaves(localStorage, MANUAL_SAVE_STORAGE_KEY), {
      label: customLabel || (bundle.summary?.realm || bundle.player) + ' · Runde ' + bundle.round,
      gameId: bundle.game,
      round: bundle.round,
      summary: bundle.summary,
      bundle,
    })
    persistStoredSaves(localStorage, MANUAL_SAVE_STORAGE_KEY, next)
    if ($('save-slot-name')) $('save-slot-name').value = ''
    renderSaveLists()
    setSaveLoadStatus('Spielstand lokal gespeichert.')
  } catch (err) {
    setSaveLoadStatus(err?.message || 'Speichern fehlgeschlagen.', true)
  }
})
$('save-export-btn')?.addEventListener('click', async () => {
  try {
    const bundle = await fetchSaveExport()
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {type: 'application/json'})
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `meridian-antike-r${bundle.round}-${bundle.player}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setSaveLoadStatus('JSON-Spielstand exportiert.')
  } catch (err) {
    setSaveLoadStatus(err?.message || 'Export fehlgeschlagen.', true)
  }
})
$('save-import-file')?.addEventListener('change', async event => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const check = validateSaveBundle(text)
    if (!check.ok) {
      setSaveLoadStatus(check.error, true)
      return
    }
    await importSaveBundle(check.bundle, file.name)
  } catch {
    setSaveLoadStatus('Datei konnte nicht gelesen werden.', true)
  }
})
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.isComposing) return
  const key = event.key
  if (key !== '?' && key.toLowerCase() !== 'h') return
  const target = event.target
  if (target instanceof Element && target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
  )) return
  if ($('hotkeys-modal')?.open) {
    event.preventDefault()
    $('hotkeys-modal').close()
    return
  }
  if (hasOpenModal()) return
  // Let worker hotkey 'h' (FARM) win when a free worker is selected in live turn.
  if (key.toLowerCase() === 'h' && atLiveTurn() && selected !== null) {
    const hasWorkerFarm = options().some(item => {
      if (item.type !== 'BUILD' || item.improvement !== 'FARM') return false
      const unit = state?.v?.units?.[item.unit]
      return unit && !unit.used && unit.p === selected && unit.c === state.player &&
        (unit.k === 'Bauarbeiter' || unit.k === 'Han-Pionier')
    })
    if (hasWorkerFarm) return
  }
  event.preventDefault()
  openHotkeysModal()
}, true)

if ($('wonder-modal')) {
  const closeWonder = () => $('wonder-modal').close()
  $('wonder-modal-close')?.addEventListener('click', closeWonder)
  $('wonder-modal-ok')?.addEventListener('click', closeWonder)
  $('wonder-modal').addEventListener('click', event => {
    if (event.target === $('wonder-modal')) closeWonder()
  })
  $('wonder-modal-locate')?.addEventListener('click', () => {
    const targetCell = wonderLocateCell
    closeWonder()
    if (targetCell !== null) {
      selected = targetCell
      showMap(true)
      $('map')?.scrollIntoView({block: 'nearest'})
      showOrders()
      controls()
    }
  })
  $('wonder-modal').addEventListener('close', () => {
    activeWonderPopup = null
    wonderLocateCell = null
    scheduleNextWonderPopup()
    scheduleNextCityMenu()
    scheduleNextDiplomacyEvent()
    flushPendingAutoSelection()
  })
}

$('debug').onclick = () => $('modal').showModal()
$('treasury-button').onclick = openFinanceMenu
$('finance-close').onclick = () => $('finance-menu').close()
$('finance-menu').addEventListener('click', event => {
  if (event.target === $('finance-menu')) $('finance-menu').close()
})
$('city-menu-close').onclick = dismissCityMenu
if ($('city-prev')) {
  $('city-prev').onclick = () => {
    const nextId = adjacentCityId(state?.v?.cities || {}, viewer(), cityMenuId, -1)
    if (nextId && nextId !== cityMenuId) {
      selectCityInMenu(nextId)
    }
  }
}
if ($('city-next')) {
  $('city-next').onclick = () => {
    const nextId = (canManageOwnRealm() && (pendingCityMenus.find(id => id !== cityMenuId) ||
      openProduction.find(id => id !== cityMenuId))) || adjacentCityId(state?.v?.cities || {}, viewer(), cityMenuId, 1)
    if (nextId && nextId !== cityMenuId) {
      selectCityInMenu(nextId)
    }
  }
}
$('diplomacy-close').onclick = dismissDiplomacyModal
$('diplomacy-modal').addEventListener('cancel', event => {
  event.preventDefault()
  dismissDiplomacyModal()
})
$('diplomacy-modal').addEventListener('close', () => {
  if (closingDiplomacyEventId !== null) {
    closingDiplomacyEventId = null
  } else if (activeDiplomacyEvent?.id !== undefined) {
    seenDiplomacyEvents.add(String(activeDiplomacyEvent.id))
    saveSeenDiplomacyEvents()
  }
  activeDiplomacyEvent = null
  activeDiplomacyCiv = null
  scheduleNextWonderPopup()
  scheduleNextCityMenu()
  scheduleNextDiplomacyEvent()
  flushPendingAutoSelection()
})
$('diplomacy-chat-form').addEventListener('submit', event => {
  event.preventDefault()
  sendDiplomacyMessage()
})
$('city-menu').addEventListener('cancel', event => {
  event.preventDefault()
  dismissCityMenu()
})
$('city-menu').addEventListener('close', () => {
  if (cityMenuClosingId) {
    cityMenuClosingId = null
  } else if (cityMenuId) {
    if (cityMenuWasQueued) {
      pendingCityMenus = pendingCityMenus.filter(id => id !== cityMenuId)
    }
    cityMenuId = null
    cityMenuWasQueued = false
  }
  scheduleUnitRoutes()
  scheduleNextWonderPopup()
  scheduleNextCityMenu()
  scheduleNextDiplomacyEvent()
  if (firstResearchRequired() && !firstCityProductionRequired().required) openScienceMenu()
  flushPendingAutoSelection()
})
$('modal').addEventListener('close', () => {
  scheduleNextWonderPopup()
  scheduleNextCityMenu()
  scheduleNextDiplomacyEvent()
  flushPendingAutoSelection()
})
$('finance-menu').addEventListener('cancel', event => {
  event.preventDefault()
  $('finance-menu').close()
})
$('finance-menu').addEventListener('close', () => {
  scheduleNextWonderPopup()
  scheduleNextCityMenu()
  scheduleNextDiplomacyEvent()
  flushPendingAutoSelection()
})
const council = createCouncil({
  getState: () => state,
  required: firstResearchRequired,
  renderScience: renderScienceMenu,
  policy: economyPolicyDetails,
  status: id => diplomacyStatusLabel(diplomacyStatus(id)),
  navigate(kind, id) {
    $('science-menu').close()
    if (kind === 'contact') openDiplomacyModal(id)
    if (kind === 'city') openCityMenu(id)
    if (kind === 'field') {
      selected = id
      unitStack = []
      render(true)
      $('map').scrollIntoView({block:'nearest'})
    }
  },
})
$('council-button').onclick = () => council.show(0)
document.addEventListener('keydown', event => {
  if (!state || state.mode !== 'human' || (busy && !canManageOwnRealm()) || $('game-shell').hidden ||
      (!$('science-menu').open && hasOpenModal())) return
  council.key(event)
}, true)
function dismissScienceMenu() {
  if (!firstResearchRequired()) $('science-menu').close()
}
$('science-close').onclick = dismissScienceMenu
$('science-menu').addEventListener('click', event => {
  if (event.target === $('science-menu')) dismissScienceMenu()
})
$('science-menu').addEventListener('cancel', event => {
  event.preventDefault()
  dismissScienceMenu()
})
$('science-menu').addEventListener('close', () => {
  scheduleUnitRoutes()
  scheduleNextWonderPopup()
  scheduleNextCityMenu()
  scheduleNextDiplomacyEvent()
  flushPendingAutoSelection()
})
const mapSelector = createMapSelector({
  getPlayer: () => $('start-realm')?.value || $('realm')?.value || 'A',
  onChange(cfg) {
    if ($('seed')) $('seed').value = String(cfg.seed)
  },
})

$('human').onclick = () => start('human')
$('arena').onclick = () => start('arena')
$('start-human').onclick = () => {
  const selection = window.MeridianScreens.selection()
  $('realm').value = selection.realm
  $('seed').value = selection.seed
  if ($('difficulty')) $('difficulty').value = selection.difficulty || 'serf'
  start('human', selection.map_size)
}
$('start-arena').onclick = () => {
  const selection = window.MeridianScreens.selection()
  $('realm').value = selection.realm
  $('seed').value = selection.seed
  if ($('difficulty')) $('difficulty').value = selection.difficulty || 'serf'
  start('arena', selection.map_size)
}
$('continue-game').onclick = () => {
  window.MeridianScreens.showGame()
  if (firstResearchRequired()) openScienceMenu()
  flushPendingAutoSelection()
}
$('menu').onclick = () => {
  auto = false
  window.MeridianScreens.showStart({
    realm: $('realm').value,
    seed: $('seed').value,
    map_size: state?.map_size,
    difficulty: $('difficulty')?.value || 'serf',
    canContinue: !!state,
  })
  mapSelector.restoreWorldSelection()
}
$('go').onclick = handlePrimaryTurnAction
if ($('end-turn')) $('end-turn').onclick = handleEndTurnNow
document.addEventListener('keydown', event => {
  if (event.target?.closest?.('.naval-dock')) return
  if (event.key !== 'Tab' || !state || $('game-shell').hidden || !atLiveTurn() || busy || auto) return
  const direction = unitTabDirection(event, hasOpenModal())
  if (!direction) return
  event.preventDefault()
  if (event.repeat) return
  if (!focusNextOpenUnit(direction, true)) {
    const message = 'Keine freie Einheit mehr in dieser Runde.'
    write('msg', message)
    setTimeout(() => {
      if ($('msg').textContent === message) write('msg', '')
    }, 2200)
  }
}, true)

document.addEventListener('keydown', event => {
  if (event.target?.closest?.('.naval-dock')) return
  if (event.key !== 'Enter' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.repeat || event.isComposing) return
  const target = event.target
  if (target instanceof Element && target.closest(
    'input, textarea, select, button, a, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], audio, video'
  )) return
  if (hasOpenModal() || $('game-shell').hidden || $('go').disabled) return
  event.preventDefault()
  event.stopImmediatePropagation()
  handlePrimaryTurnAction()
}, true)
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.isComposing) return
  if (event.key.toLowerCase() !== 'g') return
  const target = event.target
  if (target instanceof Element && target.closest(
    'input, textarea, select, button, a, summary, [contenteditable]:not([contenteditable="false"])'
  )) return
  if (hasOpenModal() || $('game-shell').hidden || !state ||
      $('treasury-button').disabled || !state.v.economySummary) return
  event.preventDefault()
  event.stopImmediatePropagation()
  openFinanceMenu()
}, true)
const WORKER_HOTKEYS = {
  r: 'ROAD',
  h: 'FARM',
  m: 'MINE',
  i: 'IRRIGATION',
  q: 'QUARRY',
  l: 'LUMBER_CAMP',
  p: 'TRADING_POST',
  t: 'DRAIN_MARSH',
  c: 'CLEAR_FOREST',
  e: 'REPAIR',
}

function confirmAndDisbandUnit(unitId) {
  if (!unitId || busy || !atLiveTurn() || plan.length >= 8) return false
  const unit = state?.v?.units?.[unitId]
  const action = options().find(item => item.type === 'DISBAND' && item.unit === unitId)
  if (!unit || !action) return false
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    const warning = navalCargoState(unitId, state.v.units)?.hasCargo ? 'Die gesamte Fracht geht verloren! ' : ''
    const ok = window.confirm(warning + unit.k + ' (' + unitId + ') wirklich auflösen? (Bis Zugende über „Befehl zurücknehmen“ rückgängig machbar.)')
    if (!ok) return false
  }
  unitStack = unitStack.filter(id => id !== unitId)
  unitCycle.pendingAutoAdvanceFrom = unitId
  preview([...plan, action])
  return true
}

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.isComposing) return
  const key = event.key.toLowerCase()
  if ((key === 'e' || key === 'l') && !hasOpenModal() && !$('game-shell').hidden &&
      !busy && atLiveTurn() && selected !== null && plan.length < 8 &&
      !event.target?.closest?.('input,textarea,select,[contenteditable="true"]')) {
    const choices = $('info').querySelectorAll('[data-naval-key="' + key + '"]:not(:disabled)')
    if (choices.length) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (choices.length === 1) choices[0].click()
      else {
        choices[0].focus()
        write('msg', 'Mehrere Ziele · Auf der Karte oder mit Tab und Enter auswählen.')
      }
      return
    }
  }
  const isActionKey = key === 'f' || key === 'b' || key === 'x' || Object.prototype.hasOwnProperty.call(WORKER_HOTKEYS, key)
  if (!isActionKey) return
  const target = event.target
  if (target instanceof Element && target.closest(
    'input, textarea, select, button, [contenteditable]:not([contenteditable="false"])'
  )) return
  if (hasOpenModal() || $('game-shell').hidden ||
      busy || !atLiveTurn() || plan.length >= 8 || selected === null) return

  if (key === 'x') {
    const ownOnTile = Object.entries(state.v.units || {}).filter(([, u]) => u.p === selected && u.c === state.player)
    const targetId = (unitStack[0] && ownOnTile.some(([id]) => id === unitStack[0]))
      ? unitStack[0]
      : (unitCycle.selectedUnitId && ownOnTile.some(([id]) => id === unitCycle.selectedUnitId))
        ? unitCycle.selectedUnitId
        : ownOnTile[0]?.[0]
    if (!targetId) return
    event.preventDefault()
    event.stopImmediatePropagation()
    confirmAndDisbandUnit(targetId)
    return
  }

  if (key === 'f' && unitStack.length >= 2) {
    const stackFortify = buildStackFortifyActions(unitStack, options(), 8 - plan.length)
    if (stackFortify.length) {
      event.preventDefault()
      event.stopImmediatePropagation()
      unitCycle.pendingAutoAdvanceFrom = stackFortify[stackFortify.length - 1].unit
      unitStack = []
      preview([...plan, ...stackFortify])
      return
    }
  }

  let action = null
  if (key === 'f') {
    const preferredId = unitStack[0] || unitCycle.selectedUnitId
    action = options().find(item =>
      ['FORTIFY', 'UNFORTIFY'].includes(item.type) &&
      item.unit === preferredId &&
      state.v.units?.[item.unit]?.p === selected
    ) || options().find(item =>
      ['FORTIFY', 'UNFORTIFY'].includes(item.type) &&
      state.v.units?.[item.unit]?.p === selected
    )
  } else {
    const orders = tileOrders(options(), state.v.units || {}, selected, unitCycle.selectedUnitId)
    action = orders.find(item => key === 'b'
      ? item.type === 'FOUND_CITY'
      : item.type === 'BUILD' && item.improvement === WORKER_HOTKEYS[key])
  }
  if (!action) return
  event.preventDefault()
  event.stopImmediatePropagation()
  unitCycle.pendingAutoAdvanceFrom = action.unit
  preview([...plan, action])
}, true)
window.addEventListener('keydown', event => {
  const code = numpadCommand(event)
  if (!code || $('city-menu').open || $('game-shell').hidden ||
      busy || !atLiveTurn() || plan.length >= 8 || selected === null) return

  const unitEntry = Object.entries(state.v.units || {}).find(([uid, u]) =>
    u.p === selected && isFreeManualUnit(uid, u)
  )
  if (!unitEntry) return
  const [unitId, unit] = unitEntry

  if (code === 'Numpad5') {
    event.preventDefault()
    event.stopImmediatePropagation()
    skipUnit(unitId)
    return
  }

  const destCell = hexStepByNumpad(routeGrid(), unit.p, code)
  if (destCell === null) return
  const action = options().find(item =>
    item.unit === unitId &&
    (item.type === 'MOVE' || item.type === 'ATTACK') &&
    resolveTargetCell(item) === destCell
  )
  if (!action) return
  event.preventDefault()
  event.stopImmediatePropagation()
  unitCycle.pendingAutoAdvanceFrom = unitId
  preview([...plan, action])
}, true)
document.addEventListener('keydown', event => {
  if (event.code !== 'Space' && event.key !== ' ') return
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.isComposing) return
  const target = event.target
  // Texteingaben (z. B. Diplomatie-Chat) behalten die Leertaste.
  if (target instanceof Element && target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
  )) return
  if (hasOpenModal() || $('game-shell').hidden ||
      busy || !atLiveTurn() || plan.length >= 8 || selected === null) return
  if (!skipSelectedUnitBySpace()) return
  event.preventDefault()
  event.stopImmediatePropagation()
}, true)
$('undo').onclick = undoLastAction
$('auto').onclick = () => {
  auto = !auto
  controls()
  if (auto) step()
}
if ($('autoki')) {
  $('autoki').onchange = () => {
    autoBlocked = false
    controls()
    if (shouldAutoKi()) step()
  }
}
$('back').onclick = () => seek(state.n - 1)
$('next').onclick = () => seek(state.n + 1)
$('slider').onchange = event => seek(+event.target.value)
$('live').onclick = () => seek(head)

setupMusic()

if (localStorage.antike) {
  run(async () => {
    try {
      loadedFromSave = true
      state = await api('frame?game=' + localStorage.antike)
      syncPersistedCityIds(state)
      resetWonderTracking(state)
      head = state.n
      $('realm').value = state.player
      if ($('difficulty') && state.difficulty) $('difficulty').value = state.difficulty
      loadUnitRoutes(state.game)
      window.MeridianScreens.showGame()
    } catch (error) {
      loadedFromSave = false
      const info = formatSaveLoadError(error)
      if (info.shouldClearSave) localStorage.removeItem('antike')
      window.MeridianScreens.showStart({
        realm: $('realm').value,
        seed: $('seed').value,
        canContinue: false,
      })
      mapSelector.restoreWorldSelection()
      window.MeridianScreens.setMessage(info.message, true)
      $('msg')?.classList.add('is-error')
      write('msg', info.message)
    }
  })
} else {
  window.MeridianScreens.showStart({
    realm: $('realm').value,
    seed: $('seed').value,
    canContinue: false,
  })
  mapSelector.restoreWorldSelection()
}
