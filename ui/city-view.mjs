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
  Aue: '#6e8449',
  Fluss: '#4d8a8e',
  Hügel: '#9a7143',
  Gebirge: '#73685d',
  Forst: '#3e5e44',
  Wüste: '#b88f54',
  Salzpfanne: '#b8b39a',
  Ruinen: '#7e6f5b',
  Sumpf: '#486353',
  Meer: '#325d72',
})

function hexPoints(cx, cy, r) {
  const pts = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30)
    pts.push((cx + r * Math.cos(angle)).toFixed(1) + ',' + (cy + r * Math.sin(angle)).toFixed(1))
  }
  return pts.join(' ')
}

function buildingSvgMarkup(layer, x, y) {
  const dash = layer.underConstruction ? ' stroke-dasharray="3 2" opacity="0.82"' : ''
  const title = '<title>' + layer.name + (layer.underConstruction ? ' (im Bau)' : '') + '</title>'
  switch (layer.svgKind) {
    case 'wall':
      return `<g class="cv-bldg cv-wall" data-building="${layer.name}"${dash}>${title}<circle cx="${x}" cy="${y}" r="30" fill="none" stroke="#d9c08c" stroke-width="2.6" stroke-dasharray="6 3"/></g>`
    case 'aqueduct':
      return `<g class="cv-bldg" data-building="${layer.name}"${dash}>${title}<path d="M${x - 16} ${y + 6} h32 v-9 h-32 z M${x - 12} ${y + 6} a4 5 0 0 1 8 0 M${x + 4} ${y + 6} a4 5 0 0 1 8 0" fill="#c9b48a" stroke="#42321e" stroke-width="1"/><rect x="${x - 16}" y="${y - 5}" width="32" height="2.5" fill="#5cc2d6"/></g>`
    case 'well':
    case 'cistern':
    case 'bathhouse':
    case 'sewer':
      return `<g class="cv-bldg" data-building="${layer.name}"${dash}>${title}<circle cx="${x}" cy="${y}" r="9" fill="#2c7b96" stroke="#e4c88c" stroke-width="1.6"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10" fill="#f7f0dc">${layer.icon}</text></g>`
    case 'wonder':
      return `<g class="cv-bldg cv-wonder" data-building="${layer.name}"${dash}>${title}<polygon points="${x},${y - 13} ${x + 12},${y + 7} ${x - 12},${y + 7}" fill="#e6be5c" stroke="#4a3110" stroke-width="1.4"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="9" fill="#241605">✦</text></g>`
    default:
      return `<g class="cv-bldg" data-building="${layer.name}"${dash}>${title}<rect x="${x - 10}" y="${y - 9}" width="20" height="17" rx="2.5" fill="${layer.underConstruction ? '#38464d' : '#c49b5a'}" stroke="#2f210e" stroke-width="1.2"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" fill="#181209">${layer.icon}</text></g>`
  }
}

function terraformSvgMarkup(tf, cx, cy) {
  const dash = tf.underConstruction ? ' stroke-dasharray="3 2" opacity="0.85"' : ''
  const title = '<title>' + tf.label + '</title>'
  if (tf.svgKind === 'irrigation') {
    return `<g class="cv-tf cv-irrigation" data-terraform="${tf.kind}"${dash}>${title}<path d="M${cx - 18} ${cy + 8} Q${cx} ${cy - 2} ${cx + 18} ${cy + 8} M${cx - 14} ${cy + 14} Q${cx} ${cy + 5} ${cx + 14} ${cy + 14}" fill="none" stroke="#5ed4e8" stroke-width="2.4" stroke-linecap="round"/></g>`
  }
  if (tf.svgKind === 'road') {
    return `<g class="cv-tf cv-road" data-terraform="ROAD"${dash}>${title}<line x1="${cx - 16}" y1="${cy + 12}" x2="${cx + 16}" y2="${cy - 12}" stroke="#e7d2a4" stroke-width="2.8" stroke-linecap="round"/></g>`
  }
  if (tf.svgKind === 'drainage') {
    return `<g class="cv-tf cv-drainage" data-terraform="DRAINAGE"${dash}>${title}<path d="M${cx - 14} ${cy + 10} L${cx + 14} ${cy + 10}" stroke="#7cd1a8" stroke-width="2.2" stroke-dasharray="4 2"/></g>`
  }
  return `<g class="cv-tf" data-terraform="${tf.kind}"${dash}>${title}<circle cx="${cx + 12}" cy="${cy - 11}" r="8" fill="#141e22d8" stroke="${tf.underConstruction ? '#ffd875' : '#b7975c'}" stroke-width="1.1"/><text x="${cx + 12}" y="${cy - 7.5}" text-anchor="middle" font-size="9.5" fill="#f7ebcf">${tf.icon}</text></g>`
}

/**
 * Renders the dynamic Civ-3-inspired city diorama as self-contained SVG markup.
 */
export function renderCityDioramaSvg(model) {
  if (!model) return ''
  const W = 460
  const H = 228
  const centerX = W / 2
  const centerY = H / 2 + 4
  const R = 34
  const ringDist = 64

  const parts = [
    `<svg class="city-diorama-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Stadtkranz und Gebäude von ${model.name}">`,
    `<defs><radialGradient id="cv-sky" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#2b3d47"/><stop offset="100%" stop-color="#0d1920"/></radialGradient></defs>`,
    `<rect x="0" y="0" width="${W}" height="${H}" rx="8" fill="url(#cv-sky)"/>`,
  ]

  // Surrounding ring hexes + center hex
  const ring = model.ringTiles.slice(1)
  const positions = [{x: centerX, y: centerY}]
  for (let i = 0; i < ring.length; i++) {
    const angle = (Math.PI * 2 * i) / Math.max(1, ring.length) - Math.PI / 2
    positions.push({
      x: centerX + Math.cos(angle) * ringDist * 1.18,
      y: centerY + Math.sin(angle) * ringDist * 0.92,
    })
  }

  model.ringTiles.forEach((tile, idx) => {
    const pos = positions[idx] || {x: centerX, y: centerY}
    const fill = TERRAIN_PALETTE[tile.terrain] || '#6b7556'
    const stroke = tile.isCenter ? '#f3cf7a' : '#d2b47c88'
    const sw = tile.isCenter ? 2.4 : 1.2
    parts.push(`<g class="cv-tile" data-cell="${tile.cell}" data-terrain="${tile.terrain}">`)
    parts.push(`<title>Feld ${tile.cell} · ${tile.terrain} (${tile.yields.join('/')})</title>`)
    parts.push(`<polygon points="${hexPoints(pos.x, pos.y, R)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`)
    for (const tf of tile.terraforms) {
      parts.push(terraformSvgMarkup(tf, pos.x, pos.y))
    }
    const yText = tile.yields.slice(0, 3).join('·')
    parts.push(`<text x="${pos.x}" y="${pos.y + R - 9}" text-anchor="middle" font-size="9.5" fill="#fff4d6" font-family="Georgia,serif">${yText}</text>`)
    parts.push('</g>')
  })

  // City center emblem + dynamic buildings/wonders/construction layers
  parts.push(`<g class="cv-center">`)
  parts.push(`<circle cx="${centerX}" cy="${centerY}" r="16" fill="#2a1d11e6" stroke="#f0ca72" stroke-width="1.8"/>`)
  parts.push(`<text x="${centerX}" y="${centerY + 5}" text-anchor="middle" font-size="14" fill="#ffe6a8" font-family="Georgia,serif">${model.pop}</text>`)
  parts.push('</g>')

  const nonWall = model.buildingLayers.filter(l => l.svgKind !== 'wall')
  for (const wall of model.buildingLayers.filter(l => l.svgKind === 'wall')) {
    parts.push(buildingSvgMarkup(wall, centerX, centerY))
  }
  nonWall.forEach((layer, idx) => {
    const col = idx % 4
    const row = Math.floor(idx / 4)
    const side = col < 2 ? -1 : 1
    const bx = side < 0 ? 34 + (col * 28) : W - 62 + ((col - 2) * 28)
    const by = 34 + row * 32
    parts.push(buildingSvgMarkup(layer, bx, by))
  })

  parts.push('</svg>')
  return parts.join('')
}
