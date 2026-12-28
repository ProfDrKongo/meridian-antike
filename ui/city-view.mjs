/**
 * Pure city-view & mandatory Round-1 production gate logic for Meridian · Antike.
 *
 * Read-only view model derived strictly from the player's snapshot:
 * - Never mutates game state or affects audit.verify().
 * - Deterministic building & terraforming layer resolution with safe fallbacks.
 */
import {firstOwnCityId, compareCityIds} from './round1-gate.mjs'
import {adjacentCells} from './unit-routes.mjs'

export const BUILDING_VISUALS = Object.freeze({
  Palast: {svgKind: 'palace', icon: '♛', category: 'civic', slot: 0},
  Stadtmauer: {svgKind: 'wall', icon: '🏰', category: 'defense', slot: 1},
  Kaserne: {svgKind: 'barracks', icon: '⚔', category: 'military', slot: 2},
  Kornspeicher: {svgKind: 'granary', icon: '🌾', category: 'food', slot: 3},
  Speicherhof: {svgKind: 'storehouse', icon: '🏛', category: 'health', slot: 4},
  Brunnen: {svgKind: 'well', icon: '⛲', category: 'health', slot: 5},
  Zisterne: {svgKind: 'cistern', icon: '💧', category: 'health', slot: 6},
  Badeanlage: {svgKind: 'bathhouse', icon: '♨', category: 'health', slot: 7},
  Heilhaus: {svgKind: 'clinic', icon: '⚕', category: 'health', slot: 8},
  Aquädukt: {svgKind: 'aqueduct', icon: '🌉', category: 'water', slot: 9},
  Abwasserkanal: {svgKind: 'sewer', icon: '〰', category: 'health', slot: 10},
  Entwässerung: {svgKind: 'drainage', icon: '🌿', category: 'health', slot: 11},
  Bibliothek: {svgKind: 'library', icon: '📚', category: 'science', slot: 12},
  Markt: {svgKind: 'market', icon: '⚖', category: 'trade', slot: 13},
  Nilometer: {svgKind: 'obelisk', icon: '𓆣', category: 'special', slot: 14},
  Satrapenpalast: {svgKind: 'satrap', icon: '🏛', category: 'special', slot: 14},
  Akademie: {svgKind: 'academy', icon: '🎓', category: 'special', slot: 14},
  Lehrhaus: {svgKind: 'scrollhouse', icon: '📜', category: 'special', slot: 14},
  Tempel: {svgKind: 'temple', icon: '🏛', category: 'culture', slot: 15},
  Heiligtum: {svgKind: 'shrine', icon: '✧', category: 'culture', slot: 16},
})

export const TERRAFORM_VISUALS = Object.freeze({
  IRRIGATION: {label: 'Bewässerung', svgKind: 'irrigation', icon: '💧'},
  FARM: {label: 'Bauernhof', svgKind: 'farm', icon: '🌾'},
  MINE: {label: 'Bergwerk', svgKind: 'mine', icon: '⛏'},
  QUARRY: {label: 'Steinbruch', svgKind: 'quarry', icon: '🪨'},
  LUMBER_CAMP: {label: 'Holzfäller-Lager', svgKind: 'lumber', icon: '🪵'},
  PASTURE: {label: 'Viehweide', svgKind: 'pasture', icon: '🐑'},
  FISHERY: {label: 'Fischerei', svgKind: 'fishery', icon: '🐟'},
  ORCHARD: {label: 'Obstgarten', svgKind: 'orchard', icon: '🌳'},
  WORKS: {label: 'Rohstoffbetrieb', svgKind: 'works', icon: '⚒'},
  TRADING_POST: {label: 'Handelsposten', svgKind: 'trading_post', icon: '🏪'},
  ROAD: {label: 'Straße', svgKind: 'road', icon: '▤'},
})

export function ownCityIds(cities, player) {
  if (!cities || typeof cities !== 'object' || !player) return []
  return Object.keys(cities)
    .filter(id => cities[id]?.c === player)
    .sort(compareCityIds)
}

export function adjacentCityId(cities, player, currentId, delta) {
  const ids = ownCityIds(cities, player)
  if (ids.length <= 1) return null
  const idx = ids.indexOf(String(currentId))
  if (idx < 0) return ids[0]
  return ids[(idx + delta + ids.length) % ids.length]
}

/**
 * Mandatory Round-1 production gate:
 * Active only in Round 1 of a fresh human game when the player's first own city
 * has no active build/queue yet and at least one legal PRODUCE order exists.
 * Never triggers on Round > 1, loaded saves, arena mode, or foreign turns.
 */
export function requiresFirstCityProduction({
  round,
  mode,
  player,
  active,
  cities,
  atLiveTurn = false,
  options = [],
  winner = null,
  isLoadedSave = false,
} = {}) {
  const none = {required: false, cityId: null, reason: ''}
  if (isLoadedSave || winner || mode !== 'human' || !atLiveTurn || active !== player) return none
  if (Number(round) !== 1) return none
  const cityId = firstOwnCityId(cities, player)
  if (!cityId) return none
  const city = cities[cityId]
  const hasProject = Boolean(city?.build) || (Array.isArray(city?.queue) && city.queue.length > 0)
  if (hasProject) return none
  const canProduce = Array.isArray(options) && options.some(a => a?.type === 'PRODUCE' && a.city === cityId)
  if (!canProduce) return none
  return {
    required: true,
    cityId,
    reason: 'Runde 1: Bitte wähle zuerst ein Bauprojekt für ' + (city?.name || 'deine Startstadt') + '.',
  }
}

export function buildCityViewModel({
  cityId,
  city,
  town = null,
  round = 1,
  grid = {width: 17, height: 13, layout: 'hex'},
  tiles = [],
  exploredTiles = [],
  tileYields = {},
  defaultYields = {},
  improvements = {},
  roads = {},
  resources = {},
  plan = [],
  units = {},
  wonders = {},
} = {}) {
  if (!city) return null
  const tileMap = new Map()
  for (const entry of exploredTiles || []) tileMap.set(entry[0], {terrain: entry[1], owner: null})
  for (const entry of tiles || []) tileMap.set(entry[0], {terrain: entry[1], owner: entry[2] ?? null})

  const plannedBuildCells = new Map()
  for (const action of plan || []) {
    if (action?.type === 'BUILD' && units?.[action.unit]) {
      plannedBuildCells.set(units[action.unit].p, action.improvement)
    }
  }

  const hasDrainage = Array.isArray(city.buildings) && city.buildings.includes('Entwässerung')
  const ringCells = [city.p, ...adjacentCells(grid, city.p)]
  const ringTiles = ringCells.map((cell, index) => {
    const info = tileMap.get(cell) || {terrain: 'Aue', owner: city.c}
    const imp = improvements?.[cell] || improvements?.[String(cell)] || null
    const road = roads?.[cell] || roads?.[String(cell)] || null
    const plannedImp = plannedBuildCells.get(cell) || null
    const terraforms = []
    if (imp?.kind && imp.kind !== 'ROAD') {
      const spec = TERRAFORM_VISUALS[imp.kind] || {label: imp.kind, svgKind: 'generic', icon: '⚒'}
      terraforms.push({
        kind: imp.kind,
        label: spec.label,
        svgKind: spec.svgKind,
        icon: spec.icon,
        pillaged: Boolean(imp.pillaged),
        underConstruction: false,
      })
    }
    if (road || imp?.kind === 'ROAD') {
      terraforms.push({
        kind: 'ROAD',
        label: 'Straße',
        svgKind: 'road',
        icon: '▤',
        pillaged: Boolean(road?.pillaged || imp?.pillaged),
        underConstruction: false,
      })
    }
    if (hasDrainage && info.terrain === 'Sumpf') {
      terraforms.push({
        kind: 'DRAINAGE',
        label: 'Entwässerung',
        svgKind: 'drainage',
        icon: '🌿',
        pillaged: false,
        underConstruction: false,
      })
    }
    if (plannedImp) {
      const spec = TERRAFORM_VISUALS[plannedImp] || {label: plannedImp, svgKind: 'generic', icon: '⚒'}
      terraforms.push({
        kind: plannedImp,
        label: spec.label + ' (im Bau)',
        svgKind: spec.svgKind,
        icon: spec.icon,
        pillaged: false,
        underConstruction: true,
      })
    }
    const yields = tileYields?.[cell] || tileYields?.[String(cell)] || defaultYields?.[info.terrain] || [0, 0, 0, 0]
    return {
      cell,
      ringIndex: index,
      isCenter: index === 0,
      terrain: info.terrain,
      owner: info.owner,
      resource: resources?.[cell] || resources?.[String(cell)] || null,
      yields,
      terraforms,
    }
  })

  const buildingLayers = []
  const builtNames = [...(city.buildings || [])]
  for (const name of builtNames) {
    const spec = BUILDING_VISUALS[name] || {svgKind: 'fallback', icon: '🏛', category: 'civic', slot: 20}
    buildingLayers.push({
      id: 'building:' + name,
      name,
      svgKind: spec.svgKind,
      icon: spec.icon,
      category: spec.category,
      slot: spec.slot,
      isWonder: false,
      underConstruction: false,
      fallback: !BUILDING_VISUALS[name],
    })
  }
  for (const name of city.wonders || []) {
    buildingLayers.push({
      id: 'wonder:' + name,
      name,
      svgKind: 'wonder',
      icon: '✦',
      category: 'wonder',
      slot: 30,
      isWonder: true,
      underConstruction: false,
      fallback: false,
    })
  }
  if (city.build) {
    const isWonder = Boolean(wonders?.[city.build])
    const spec = BUILDING_VISUALS[city.build]
    buildingLayers.push({
      id: 'project:' + city.build,
      name: city.build,
      svgKind: spec?.svgKind || (isWonder ? 'wonder' : 'construction'),
      icon: spec?.icon || (isWonder ? '✦' : '🏗'),
      category: 'project',
      slot: 40,
      isWonder,
      underConstruction: true,
      fallback: !spec && !isWonder,
    })
  }

  const pop = Math.max(1, Number(city.pop) || 1)
  const specialists = Array.isArray(city.specialists) ? city.specialists : []
  const happiness = town?.happiness ?? 0
  const mood = happiness > 0 ? 'happy' : happiness < 0 ? 'unhappy' : 'content'
  const citizens = Array.from({length: pop}, (_, idx) => {
    const role = specialists[idx] || null
    return {
      index: idx,
      role: role || 'Bürger',
      isSpecialist: Boolean(role),
      mood,
    }
  })

  const stage = town?.stage || (pop >= 7 ? 'Großstadt' : pop >= 3 ? 'Stadt' : 'Siedlung')
  const eraLabel = 'Antike · Runde ' + round

  return {
    cityId: String(cityId),
    name: city.name || ('Stadt ' + city.p),
    realm: city.c,
    stage,
    eraLabel,
    pop,
    ringTiles,
    buildingLayers,
    citizens,
    diseasePhase: city.disease?.phase || null,
  }
}

const TERRAIN_PALETTE = Object.freeze({
  Aue: ['#88a056', '#5e733b'],
  Fluss: ['#639fa0', '#3f7377'],
  Hügel: ['#b2844c', '#7d572d'],
  Gebirge: ['#8c8073', '#5c5247'],
  Forst: ['#4f7553', '#304a34'],
  Wüste: ['#d8b06c', '#a97d42'],
  Salzpfanne: ['#dcd6be', '#b0a88e'],
  Ruinen: ['#a48f71', '#6e5e49'],
  Sumpf: ['#587462', '#394d42'],
  Meer: ['#447891', '#274d61'],
})

function hexPoints(cx, cy, rx, ry = rx * 0.72) {
  const pts = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30)
    pts.push((cx + rx * Math.cos(angle)).toFixed(1) + ',' + (cy + ry * Math.sin(angle)).toFixed(1))
  }
  return pts.join(' ')
}

function terrainDetailMarkup(terrain, cx, cy) {
  switch (terrain) {
    case 'Forst':
      return `<g class="cv-detail" opacity="0.92">`
        + `<ellipse cx="${cx - 12}" cy="${cy - 4}" rx="7" ry="4" fill="#182a1b" opacity="0.45"/>`
        + `<polygon points="${cx - 12},${cy - 22} ${cx - 4},${cy - 5} ${cx - 20},${cy - 5}" fill="#2b5a34"/>`
        + `<polygon points="${cx + 8},${cy - 25} ${cx + 16},${cy - 7} ${cx},${cy - 7}" fill="#234c2b"/>`
        + `<polygon points="${cx - 2},${cy - 18} ${cx + 6},${cy - 1} ${cx - 10},${cy - 1}" fill="#356e3f"/>`
        + `<polygon points="${cx + 15},${cy - 14} ${cx + 22},${cy + 1} ${cx + 8},${cy + 1}" fill="#2e6036"/>`
        + `</g>`
    case 'Gebirge':
      return `<g class="cv-detail">`
        + `<polygon points="${cx - 18},${cy + 4} ${cx - 4},${cy - 20} ${cx + 10},${cy + 4}" fill="#6e655b" stroke="#423a32" stroke-width="0.8"/>`
        + `<polygon points="${cx - 4},${cy - 20} ${cx + 3},${cy - 8} ${cx - 4},${cy + 4}" fill="#9c9388" opacity="0.6"/>`
        + `<polygon points="${cx - 2},${cy + 6} ${cx + 11},${cy - 15} ${cx + 24},${cy + 6}" fill="#5c534a" stroke="#3b342d" stroke-width="0.8"/>`
        + `<polygon points="${cx - 7},${cy - 14} ${cx - 4},${cy - 20} ${cx - 1},${cy - 14}" fill="#efe7d6" opacity="0.85"/>`
        + `</g>`
    case 'Hügel':
      return `<g class="cv-detail">`
        + `<path d="M${cx - 22} ${cy + 5} Q${cx - 8} ${cy - 14} ${cx + 6} ${cy + 5} Z" fill="#9a6c3a" stroke="#5b3e1f" stroke-width="0.7"/>`
        + `<path d="M${cx - 4} ${cy + 8} Q${cx + 10} ${cy - 10} ${cx + 24} ${cy + 8} Z" fill="#b7864e" stroke="#6b4a26" stroke-width="0.7"/>`
        + `</g>`
    case 'Wüste':
      return `<g class="cv-detail">`
        + `<path d="M${cx - 24} ${cy - 4} Q${cx - 6} ${cy - 13} ${cx + 12} ${cy - 4} Q${cx + 20} ${cy} ${cx + 24} ${cy - 4}" fill="none" stroke="#f0d399" stroke-width="1.6" opacity="0.75"/>`
        + `<path d="M${cx - 18} ${cy + 6} Q${cx} ${cy - 2} ${cx + 18} ${cy + 6}" fill="none" stroke="#9e7135" stroke-width="1.2" opacity="0.55"/>`
        + `<ellipse cx="${cx + 10}" cy="${cy - 9}" rx="4.5" ry="2.5" fill="#4696a1" opacity="0.8"/>`
        + `</g>`
    case 'Sumpf':
      return `<g class="cv-detail">`
        + `<ellipse cx="${cx - 7}" cy="${cy + 1}" rx="12" ry="5" fill="#2c4e4a" opacity="0.8"/>`
        + `<ellipse cx="${cx + 10}" cy="${cy - 7}" rx="8" ry="3.5" fill="#3a665f" opacity="0.75"/>`
        + `<path d="M${cx - 14} ${cy + 1} l-2 -10 M${cx - 10} ${cy + 2} l1 -11 M${cx + 8} ${cy - 6} l2 -9 M${cx + 12} ${cy - 5} l-1 -8" stroke="#93b37a" stroke-width="1.4" stroke-linecap="round"/>`
        + `</g>`
    case 'Meer':
      return `<g class="cv-detail" fill="none" stroke="#b7e2f2" stroke-width="1.3" stroke-linecap="round" opacity="0.7">`
        + `<path d="M${cx - 20} ${cy - 6} q6 -4 12 0 t12 0 t12 0"/>`
        + `<path d="M${cx - 16} ${cy + 4} q6 -4 12 0 t12 0"/>`
        + `</g>`
    case 'Fluss':
      return `<g class="cv-detail">`
        + `<path d="M${cx - 26} ${cy - 10} Q${cx - 6} ${cy + 12} ${cx + 4} ${cy - 4} T${cx + 28} ${cy + 6}" fill="none" stroke="#397a8c" stroke-width="9" stroke-linecap="round"/>`
        + `<path d="M${cx - 26} ${cy - 10} Q${cx - 6} ${cy + 12} ${cx + 4} ${cy - 4} T${cx + 28} ${cy + 6}" fill="none" stroke="#8adce8" stroke-width="3" stroke-linecap="round" opacity="0.8"/>`
        + `</g>`
    case 'Ruinen':
      return `<g class="cv-detail">`
        + `<rect x="${cx - 12}" y="${cy - 10}" width="4" height="14" fill="#d9caa8" stroke="#5b4e3c" stroke-width="0.6"/>`
        + `<rect x="${cx - 2}" y="${cy - 14}" width="4" height="18" fill="#cfc09c" stroke="#5b4e3c" stroke-width="0.6"/>`
        + `<rect x="${cx + 8}" y="${cy - 6}" width="5" height="10" fill="#bfb08d" stroke="#5b4e3c" stroke-width="0.6"/>`
        + `</g>`
    case 'Salzpfanne':
      return `<g class="cv-detail" opacity="0.8">`
        + `<path d="M${cx - 16} ${cy - 5} h10 l5 6 h-12 z M${cx + 2} ${cy - 9} h11 l4 7 h-10 z" fill="#f3f0e4" stroke="#b7ae94" stroke-width="0.7"/>`
        + `</g>`
    default:
      // Aue: sunlit meadow wisps
      return `<g class="cv-detail" fill="none" stroke="#b9d17b" stroke-width="1.2" opacity="0.65">`
        + `<path d="M${cx - 18} ${cy - 2} q6 -3 12 0 M${cx + 4} ${cy - 8} q6 -3 12 0 M${cx - 8} ${cy + 6} q6 -3 12 0"/>`
        + `</g>`
  }
}

function yieldBadgesMarkup(yields, cx, cy) {
  const specs = [
    {v: yields[0] || 0, icon: '🌾', bg: '#2c4724', border: '#8ec47a'},
    {v: yields[1] || 0, icon: '⚒', bg: '#47331e', border: '#d99e63'},
    {v: yields[2] || 0, icon: '🪙', bg: '#4a3d14', border: '#f0cc66'},
    {v: yields[3] || 0, icon: '📜', bg: '#1d364a', border: '#7ebde8'},
  ].filter(s => s.v > 0)
  if (!specs.length) return ''
  const w = 22
  const startX = cx - ((specs.length - 1) * w) / 2
  return `<g class="cv-yields">` + specs.map((s, idx) => {
    const x = startX + idx * w
    return `<rect x="${x - 10}" y="${cy + 14}" width="20" height="14" rx="4" fill="${s.bg}" stroke="${s.border}" stroke-width="0.9"/>`
      + `<text x="${x}" y="${cy + 24.2}" text-anchor="middle" font-size="8.8" fill="#fff4d6" font-family="Georgia,serif">${s.icon}${s.v}</text>`
  }).join('') + `</g>`
}

function buildingSvgMarkup(layer, x, y) {
  const dash = layer.underConstruction ? ' stroke-dasharray="3 2" opacity="0.82"' : ''
  const title = '<title>' + layer.name + (layer.underConstruction ? ' (im Bau)' : '') + '</title>'
  switch (layer.svgKind) {
    case 'wall':
      return `<g class="cv-bldg cv-wall" data-building="${layer.name}"${dash}>${title}<ellipse cx="${x}" cy="${y}" rx="68" ry="44" fill="none" stroke="#e4c88c" stroke-width="4" stroke-dasharray="10 4"/><ellipse cx="${x}" cy="${y}" rx="64" ry="40" fill="none" stroke="#5b4322" stroke-width="1.4"/></g>`
    case 'aqueduct':
      return `<g class="cv-bldg" data-building="${layer.name}"${dash}>${title}<path d="M${x - 22} ${y + 10} h44 v-14 h-44 z M${x - 16} ${y + 10} a5 6 0 0 1 10 0 M${x - 2} ${y + 10} a5 6 0 0 1 10 0 M${x + 12} ${y + 10} a5 6 0 0 1 8 0" fill="#d7c296" stroke="#42321e" stroke-width="1"/><rect x="${x - 22}" y="${y - 6}" width="44" height="3.2" fill="#5cd4e8"/></g>`
    case 'well':
    case 'cistern':
    case 'bathhouse':
    case 'sewer':
      return `<g class="cv-bldg" data-building="${layer.name}"${dash}>${title}<ellipse cx="${x}" cy="${y + 2}" rx="15" ry="11" fill="#236b87" stroke="#ecd092" stroke-width="1.8"/><text x="${x}" y="${y + 6}" text-anchor="middle" font-size="11.5" fill="#f7f0dc">${layer.icon}</text></g>`
    case 'wonder':
      return `<g class="cv-bldg cv-wonder" data-building="${layer.name}"${dash}>${title}<polygon points="${x},${y - 20} ${x + 20},${y + 12} ${x - 20},${y + 12}" fill="#e8bf5a" stroke="#4a3110" stroke-width="1.5"/><polygon points="${x},${y - 20} ${x + 20},${y + 12} ${x},${y + 12}" fill="#b88d32" opacity="0.55"/><text x="${x}" y="${y + 7}" text-anchor="middle" font-size="10" fill="#241605">✦</text></g>`
    default:
      return `<g class="cv-bldg" data-building="${layer.name}"${dash}>${title}<rect x="${x - 15}" y="${y - 11}" width="30" height="22" rx="4" fill="${layer.underConstruction ? '#38464d' : '#c79f5e'}" stroke="#2f210e" stroke-width="1.3"/><path d="M${x - 17} ${y - 10} L${x} ${y - 20} L${x + 17} ${y - 10} Z" fill="${layer.underConstruction ? '#51636b' : '#8f5232'}" stroke="#2f210e" stroke-width="1"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="11.5" fill="#181209">${layer.icon}</text></g>`
  }
}

function terraformSvgMarkup(tf, cx, cy) {
  const dash = tf.underConstruction ? ' stroke-dasharray="3 2" opacity="0.88"' : ''
  const title = '<title>' + tf.label + '</title>'
  if (tf.svgKind === 'irrigation') {
    return `<g class="cv-tf cv-irrigation" data-terraform="${tf.kind}"${dash}>${title}<path d="M${cx - 28} ${cy + 6} Q${cx} ${cy - 8} ${cx + 28} ${cy + 6}" fill="none" stroke="#5ed4e8" stroke-width="3.2" stroke-linecap="round"/><path d="M${cx - 22} ${cy + 12} Q${cx} ${cy + 1} ${cx + 22} ${cy + 12}" fill="none" stroke="#9be7f2" stroke-width="1.6" stroke-linecap="round"/></g>`
  }
  if (tf.svgKind === 'road') {
    return `<g class="cv-tf cv-road" data-terraform="ROAD"${dash}>${title}<line x1="${cx - 28}" y1="${cy + 12}" x2="${cx + 28}" y2="${cy - 12}" stroke="#4e3d28" stroke-width="5.2" stroke-linecap="round"/><line x1="${cx - 28}" y1="${cy + 12}" x2="${cx + 28}" y2="${cy - 12}" stroke="#e7d2a4" stroke-width="3" stroke-linecap="round"/></g>`
  }
  if (tf.svgKind === 'drainage') {
    return `<g class="cv-tf cv-drainage" data-terraform="DRAINAGE"${dash}>${title}<path d="M${cx - 22} ${cy + 10} L${cx + 22} ${cy + 10}" stroke="#7cd1a8" stroke-width="2.8" stroke-dasharray="5 2.5"/></g>`
  }
  return `<g class="cv-tf" data-terraform="${tf.kind}"${dash}>${title}<circle cx="${cx + 20}" cy="${cy - 14}" r="10.5" fill="#141e22e6" stroke="${tf.underConstruction ? '#ffd875' : '#c9a661'}" stroke-width="1.3"/><text x="${cx + 20}" y="${cy - 10}" text-anchor="middle" font-size="11" fill="#f7ebcf">${tf.icon}</text></g>`
}

/**
 * Renders a full-width, Civ-3-inspired ancient city-ring panorama as self-contained SVG.
 */
export function renderCityDioramaSvg(model) {
  if (!model) return ''
  const W = 940
  const H = 310
  const centerX = W / 2
  const centerY = H / 2 + 12
  const Rx = 68
  const Ry = 46

  const parts = [
    `<svg class="city-diorama-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Stadtkranz und Gebäude von ${model.name}">`,
    `<defs>`
      + `<linearGradient id="cv-horizon" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#3c4c57"/><stop offset="38%" stop-color="#6e6656"/><stop offset="100%" stop-color="#19282c"/></linearGradient>`
      + `<radialGradient id="cv-sun" cx="50%" cy="22%" r="48%"><stop offset="0%" stop-color="#ffdfa055"/><stop offset="100%" stop-color="#ffdfa000"/></radialGradient>`
      + `<radialGradient id="cv-vig" cx="50%" cy="50%" r="65%"><stop offset="60%" stop-color="#0000"/><stop offset="100%" stop-color="#090c0e99"/></radialGradient>`
      + Object.entries(TERRAIN_PALETTE).map(([k, [top, bot]]) =>
          `<linearGradient id="t-${k}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${top}"/><stop offset="100%" stop-color="${bot}"/></linearGradient>`
        ).join('')
      + `</defs>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#cv-horizon)"/>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#cv-sun)"/>`,
    // Distant ancient mountain silhouette
    `<path d="M0 110 Q90 62 185 95 T390 78 T600 98 T805 68 T940 96 V180 H0 Z" fill="#2c353a" opacity="0.55"/>`,
    `<path d="M0 135 Q120 96 245 122 T510 110 T775 128 T940 114 V310 H0 Z" fill="#1e2a29" opacity="0.65"/>`,
  ]

  // Surrounding ring hexes (elongated perspective) + center hex
  const ring = model.ringTiles.slice(1)
  const positions = [{x: centerX, y: centerY}]
  for (let i = 0; i < ring.length; i++) {
    const angle = (Math.PI * 2 * i) / Math.max(1, ring.length) - Math.PI / 2
    positions.push({
      x: centerX + Math.cos(angle) * 148,
      y: centerY + Math.sin(angle) * 88,
    })
  }

  model.ringTiles.forEach((tile, idx) => {
    const pos = positions[idx] || {x: centerX, y: centerY}
    const fill = TERRAIN_PALETTE[tile.terrain] ? `url(#t-${tile.terrain})` : '#6b7556'
    const stroke = tile.isCenter ? '#f5d27d' : '#d2b47cb3'
    const sw = tile.isCenter ? 2.6 : 1.4
    parts.push(`<g class="cv-tile" data-cell="${tile.cell}" data-terrain="${tile.terrain}">`)
    parts.push(`<title>Feld ${tile.cell} · ${tile.terrain} (${tile.yields.join('/')})</title>`)
    // Subtle 3D rim drop shadow
    parts.push(`<polygon points="${hexPoints(pos.x, pos.y + 6, Rx, Ry)}" fill="#0e1416" opacity="0.5"/>`)
    parts.push(`<polygon points="${hexPoints(pos.x, pos.y, Rx, Ry)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`)
    parts.push(terrainDetailMarkup(tile.terrain, pos.x, pos.y))
    for (const tf of tile.terraforms) {
      parts.push(terraformSvgMarkup(tf, pos.x, pos.y))
    }
    if (!tile.isCenter) {
      parts.push(yieldBadgesMarkup(tile.yields, pos.x, pos.y))
    }
    parts.push('</g>')
  })

  // City walls around center
  for (const wall of model.buildingLayers.filter(l => l.svgKind === 'wall')) {
    parts.push(buildingSvgMarkup(wall, centerX, centerY))
  }

  // City center acropolis / palace skyline
  parts.push(`<g class="cv-center">`)
  parts.push(`<ellipse cx="${centerX}" cy="${centerY + 12}" rx="44" ry="18" fill="#18120c" opacity="0.45"/>`)
  parts.push(`<rect x="${centerX - 30}" y="${centerY - 12}" width="60" height="22" rx="3" fill="#d3ba8a" stroke="#47341c" stroke-width="1.3"/>`)
  parts.push(`<polygon points="${centerX - 34},${centerY - 12} ${centerX},${centerY - 34} ${centerX + 34},${centerY - 12}" fill="#a45a33" stroke="#3e2412" stroke-width="1.2"/>`)
  parts.push(`<circle cx="${centerX}" cy="${centerY - 1}" r="14" fill="#2a1d11ee" stroke="#f0ca72" stroke-width="1.8"/>`)
  parts.push(`<text x="${centerX}" y="${centerY + 4}" text-anchor="middle" font-size="13.5" font-weight="bold" fill="#ffe6a8" font-family="Georgia,serif">${model.pop}</text>`)
  parts.push('</g>')

  // Dynamic buildings & wonders arranged in flanking temple/market terraces
  const nonWall = model.buildingLayers.filter(l => l.svgKind !== 'wall')
  nonWall.forEach((layer, idx) => {
    const side = idx % 2 === 0 ? -1 : 1
    const row = Math.floor(idx / 2)
    const col = row % 3
    const tier = Math.floor(row / 3)
    const bx = side < 0 ? (68 + col * 52) : (W - 68 - col * 52)
    const by = 66 + tier * 58 + (col % 2) * 16
    parts.push(buildingSvgMarkup(layer, bx, by))
  })

  // Subtle brass frame vignette
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#cv-vig)" pointer-events="none"/>`)
  parts.push(`<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="6" fill="none" stroke="#c9a25288" stroke-width="2" pointer-events="none"/>`)
  parts.push('</svg>')
  return parts.join('')
}
