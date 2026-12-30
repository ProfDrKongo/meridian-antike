/**
 * Pure city-view & mandatory Round-1 production gate logic for Meridian · Antike.
 *
 * Read-only view model derived strictly from the player's snapshot:
 * - Never mutates game state or affects audit.verify().
 * - Provides 3D plot anchors for world.snapshotCity() and a full-bleed,
 *   perspective 2.5D city & countryside panorama SVG fallback (zero flat hexes).
 */
import {firstOwnCityId, compareCityIds} from './round1-gate.mjs'
import {adjacentCells} from './unit-routes.mjs'

export const BUILDING_VISUALS = Object.freeze({
  Stadtkern: {svgKind: 'acropolis', icon: '🏛', category: 'core', slot: -1, dx: 0, dz: -0.05, lift: 0.56},
  Palast: {svgKind: 'palace', icon: '♛', category: 'civic', slot: 0, dx: 0.44, dz: -0.32, lift: 0.44},
  Rathaus: {svgKind: 'palace', icon: '⚖', category: 'civic', slot: 0, dx: 0.44, dz: -0.32, lift: 0.36},
  Gerichtshaus: {svgKind: 'palace', icon: '⚖', category: 'civic', slot: 0, dx: 0.44, dz: -0.32, lift: 0.36},
  Versammlungshalle: {svgKind: 'assembly', icon: '🏛', category: 'civic', slot: 1, dx: -0.43, dz: -0.14, lift: 0.34},
  Stadtmauer: {svgKind: 'wall', icon: '🏰', category: 'defense', slot: 2, dx: 0.68, dz: 0.24, lift: 0.30},
  Kaserne: {svgKind: 'barracks', icon: '⚔', category: 'military', slot: 3, dx: 0.50, dz: 0.11, lift: 0.38},
  Arsenal: {svgKind: 'barracks', icon: '⚔', category: 'military', slot: 3, dx: 0.50, dz: 0.11, lift: 0.38},
  Wachturm: {svgKind: 'barracks', icon: '♜', category: 'defense', slot: 3, dx: 0.55, dz: 0.08, lift: 0.44},
  Kornspeicher: {svgKind: 'granary', icon: '🌾', category: 'food', slot: 4, dx: -0.45, dz: -0.38, lift: 0.40},
  Speicherhof: {svgKind: 'storehouse', icon: '▥', category: 'health', slot: 5, dx: -0.36, dz: -0.45, lift: 0.30},
  Lagerhaus: {svgKind: 'storehouse', icon: '▥', category: 'trade', slot: 5, dx: -0.36, dz: -0.45, lift: 0.30},
  Hafen: {svgKind: 'storehouse', icon: '⚓', category: 'trade', slot: 5, dx: -0.36, dz: -0.45, lift: 0.30},
  Hafenlager: {svgKind: 'storehouse', icon: '⚓', category: 'trade', slot: 5, dx: -0.36, dz: -0.45, lift: 0.30},
  Brunnen: {svgKind: 'well', icon: '⛲', category: 'health', slot: 6, dx: 0.116, dz: 0.535, lift: 0.26},
  Zisterne: {svgKind: 'cistern', icon: '💧', category: 'health', slot: 7, dx: 0.30, dz: 0.48, lift: 0.26},
  Badeanlage: {svgKind: 'bathhouse', icon: '♨', category: 'health', slot: 8, dx: 0.30, dz: 0.48, lift: 0.30},
  Abwasserkanal: {svgKind: 'sewer', icon: '〰', category: 'health', slot: 9, dx: 0.30, dz: 0.48, lift: 0.22},
  Heilhaus: {svgKind: 'clinic', icon: '⚕', category: 'health', slot: 10, dx: -0.33, dz: 0.45, lift: 0.30},
  Aquädukt: {svgKind: 'aqueduct', icon: '🌉', category: 'water', slot: 11, dx: -0.57, dz: 0.08, lift: 0.36},
  Entwässerung: {svgKind: 'drainage', icon: '🌿', category: 'health', slot: 12, dx: 0.05, dz: 0.67, lift: 0.16},
  Bibliothek: {svgKind: 'library', icon: '📚', category: 'science', slot: 13, dx: -0.19, dz: -0.54, lift: 0.36},
  Schreibschule: {svgKind: 'library', icon: '✒', category: 'science', slot: 13, dx: -0.19, dz: -0.54, lift: 0.34},
  Archiv: {svgKind: 'library', icon: '📜', category: 'science', slot: 13, dx: -0.19, dz: -0.54, lift: 0.34},
  Stadtarchiv: {svgKind: 'library', icon: '📜', category: 'science', slot: 13, dx: -0.19, dz: -0.54, lift: 0.34},
  Markt: {svgKind: 'market', icon: '⚖', category: 'trade', slot: 14, dx: 0.43, dz: 0.34, lift: 0.28},
  Karawanserei: {svgKind: 'market', icon: '🐪', category: 'trade', slot: 14, dx: 0.43, dz: 0.34, lift: 0.28},
  Festplatz: {svgKind: 'plaza', icon: '☀', category: 'culture', slot: 15, dx: 0.0, dz: 0.50, lift: 0.20},
  Werkstatt: {svgKind: 'workshop', icon: '⚒', category: 'work', slot: 16, dx: 0.49, dz: -0.11, lift: 0.30},
  Töpferei: {svgKind: 'workshop', icon: '🏺', category: 'work', slot: 16, dx: 0.49, dz: -0.11, lift: 0.30},
  Münzstätte: {svgKind: 'workshop', icon: '🪙', category: 'trade', slot: 16, dx: 0.49, dz: -0.11, lift: 0.30},
  Theater: {svgKind: 'theater', icon: '🎭', category: 'culture', slot: 16, dx: 0.49, dz: -0.11, lift: 0.24},
  Nilometer: {svgKind: 'obelisk', icon: '𓆣', category: 'special', slot: 17, dx: -0.49, dz: 0.26, lift: 0.46},
  Satrapenpalast: {svgKind: 'satrap', icon: '🏛', category: 'special', slot: 17, dx: -0.49, dz: 0.26, lift: 0.36},
  Akademie: {svgKind: 'academy', icon: '🎓', category: 'special', slot: 17, dx: -0.19, dz: -0.54, lift: 0.38},
  Observatorium: {svgKind: 'observatory', icon: '✦', category: 'special', slot: 17, dx: -0.49, dz: 0.26, lift: 0.42},
  Stufenpyramide: {svgKind: 'stepPyramid', icon: '▲', category: 'special', slot: 20, dx: 0.39, dz: -0.38, lift: 0.52},
  Lehrhaus: {svgKind: 'scrollhouse', icon: '📜', category: 'special', slot: 17, dx: -0.19, dz: -0.54, lift: 0.36},
  Tempel: {svgKind: 'temple', icon: '🏛', category: 'culture', slot: 18, dx: 0.19, dz: -0.538, lift: 0.42},
  Heiligtum: {svgKind: 'shrine', icon: '✧', category: 'culture', slot: 19, dx: 0.19, dz: -0.538, lift: 0.38},
})

export const TERRAFORM_VISUALS = Object.freeze({
  IRRIGATION: {label: 'Bewässerung', svgKind: 'irrigation', icon: '💧'},
  FARM: {label: 'Bauernhof', svgKind: 'farm', icon: '🌾'},
  MINE: {label: 'Bergwerk', svgKind: 'mine', icon: '⛏'},
  QUARRY: {label: 'Steinbruch', svgKind: 'quarry', icon: '🪨'},
  LUMBER_CAMP: {label: 'Holzfäller-Lager', svgKind: 'lumber', icon: '🪵'},
  PASTURE: {label: 'Viehweide', svgKind: 'pasture', icon: '🐑'},
  PEARL_DIVER: {label: 'Perlenfischerei', svgKind: 'fishery', icon: '🦪'},
  SALT_WORKS: {label: 'Saline', svgKind: 'fishery', icon: '◈'},
  FISHERY: {label: 'Fischerei', svgKind: 'fishery', icon: '🐟'},
  ORCHARD: {label: 'Obstgarten', svgKind: 'orchard', icon: '🌳'},
  WORKS: {label: 'Rohstoffbetrieb', svgKind: 'works', icon: '⚒'},
  TRADING_POST: {label: 'Handelsposten', svgKind: 'trading_post', icon: '🏪'},
  ROAD: {label: 'Straße', svgKind: 'road', icon: '▤'},
})

const YIELD_SPECS = Object.freeze([
  {index: 0, label: 'Nahrung', icon: '🌾', color: '#a8df8e'},
  {index: 1, label: 'Arbeit', icon: '⚒', color: '#f0b87a'},
  {index: 2, label: 'Gold', icon: '🪙', color: '#ffe07d'},
  {index: 3, label: 'Wissen', icon: '📜', color: '#9ad4f5'},
])

/**
 * Formats tile yields purely as readable ancient symbols (never mini numeric triples like "2-0-0").
 */
export function formatYieldSymbols(yields = []) {
  const groups = []
  for (const spec of YIELD_SPECS) {
    const amount = Math.max(0, Number(yields[spec.index]) || 0)
    if (!amount) continue
    groups.push({
      ...spec,
      amount,
      pips: amount <= 3 ? spec.icon.repeat(amount) : spec.icon.repeat(3) + '⁺',
    })
  }
  return groups
}

export function formatSectorTooltip(tile) {
  if (!tile) return ''
  const yieldParts = YIELD_SPECS
    .map(s => (Number(tile.yields?.[s.index]) || 0) > 0 ? `${tile.yields[s.index]} ${s.label}` : '')
    .filter(Boolean)
  const tfParts = (tile.terraforms || []).map(tf => tf.label)
  return [
    `Umland (Feld ${tile.cell}) · ${tile.terrain}`,
    tile.resource ? `Rohstoff: ${tile.resource}` : '',
    tfParts.length ? `Ausbau: ${tfParts.join(', ')}` : '',
    yieldParts.length ? `Ertrag: ${yieldParts.join(' · ')}` : 'Kein direkter Feldertrag',
  ].filter(Boolean).join(' — ')
}

/**
 * Deterministic, read-only summary of deficit_rounds, bankruptcy_level (1-3),
 * and active gold spending locks for the treasury bar & finance advisor.
 */
export function describeDeficitStatus(summary) {
  if (!summary) {
    return {
      inDeficit: false,
      goldLocked: false,
      deficitRounds: 0,
      bankruptcyLevel: 0,
      stageTitle: 'Solide Staatskasse',
      pillText: '',
      locksText: '',
      LockList: [],
      effectText: 'Keine Einschränkungen aktiv.',
      reliefHint: '',
    }
  }
  const treasury = Number(summary.treasury) || 0
  const net = Number(summary.net_per_turn) || 0
  const deficitRounds = Math.max(0, Number(summary.deficit_rounds ?? summary.deficit_streak) || 0)
  const bankruptcyLevel = Math.max(0, Number(summary.bankruptcy_level) || 0)
  const goldLocked = Boolean(summary.gold_locked ?? (treasury < 0))
  const inDeficit = goldLocked || bankruptcyLevel > 0 || deficitRounds > 0

  const stageTitles = {
    0: net < 0 ? 'Defizit-Vorwarnung' : 'Solide Staatskasse',
    1: 'Bankrott-Stufe 1 · Forschungsbremse',
    2: 'Bankrott-Stufe 2 · Notverwaltung',
    3: 'Bankrott-Stufe 3 · Staatsbankrott',
  }
  const stageEffects = {
    0: net < 0
      ? 'Laufendes Minus zehrt an der Schatzkammer. Bei Gold < 0 greifen Ausgabensperren.'
      : 'Keine Einschränkungen aktiv.',
    1: 'Forschung −25 % pro Runde.',
    2: 'Forschung −50 % pro Runde; optionaler Gebäude-Unterhalt ruht.',
    3: 'Forschung −50 %; teuerste überzählige Militäreinheit (Übersee zuerst) wird pro Runde aufgelöst.',
  }
  const lockItems = goldLocked
    ? ['Kein Beschleunigen (Rush-Buy)', 'Keine Spionage (8 Gold)', 'Keine Gold-Geschenke / Feste']
    : []

  let pillText = ''
  if (bankruptcyLevel > 0) {
    pillText = `Bankrott St. ${bankruptcyLevel} (${deficitRounds} R.)${goldLocked ? ' · Gold gesperrt' : ''}`
  } else if (goldLocked) {
    pillText = `Gold < 0${deficitRounds ? ` (${deficitRounds} R.)` : ''} · Ausgaben gesperrt`
  }

  return {
    inDeficit,
    goldLocked,
    deficitRounds,
    bankruptcyLevel,
    stageTitle: stageTitles[bankruptcyLevel] || stageTitles[3],
    pillText,
    locksText: lockItems.length ? 'Sperren aktiv: ' + lockItems.join(' · ') : 'Gold-Ausgaben frei verfügbar',
    lockItems,
    effectText: stageEffects[bankruptcyLevel] || stageEffects[3],
    lastAction: summary.last_bankruptcy_action || '',
    reliefHint: (inDeficit || net < 0)
      ? 'Kostenlose Entlastung: Überzählige Einheit mit [X] auflösen, Politik „Merkantilismus“ wählen oder Handelsabkommen schließen.'
      : '',
  }
}

/**
 * Transparent German breakdown of a city's food yield and net growth rate,
 * explicitly explaining zero, throttled, or negative growth without touching engine math.
 */
export function explainCityFoodAndGrowth({
  city,
  town = null,
  economyPolicy = 'BALANCED',
  ringTiles = [],
  wondersBuilt = {},
} = {}) {
  if (!city) return null
  const pop = Math.max(1, Number(city.pop) || 1)
  const grossFood = Number(city.income?.[0] ?? 0)
  const netGrowth = Number(town ? (town.growth ?? grossFood) : grossFood)
  const buildings = Array.isArray(city.buildings) ? city.buildings : []
  const specialists = Array.isArray(city.specialists) ? city.specialists.length : 0
  const positives = []
  const deductions = []

  const tileFood = (ringTiles || []).reduce((sum, t) => sum + Math.max(0, Number(t.yields?.[0]) || 0), 0)
  if (tileFood > 0) positives.push(`+${tileFood} Umland & Ausbau`)
  const hasFlood = (ringTiles || []).some(t => t.terrain === 'Aue' || t.terrain === 'Fluss')
  if (city.c === 'A' && hasFlood) positives.push('+2 Ägypten-Flussaue')
  if (buildings.includes('Kornspeicher')) positives.push('+2 Kornspeicher')
  if (buildings.includes('Aquädukt')) positives.push('+3 Aquädukt')
  if (wondersBuilt?.['Große Pyramiden']?.civ === city.c || city.wonders?.includes('Große Pyramiden')) {
    positives.push('+2 Große Pyramiden')
  }
  if (wondersBuilt?.['Hängende Gärten']?.civ === city.c || city.wonders?.includes('Hängende Gärten')) {
    positives.push('+2 Hängende Gärten')
  }

  if (specialists > 0) {
    deductions.push(`−${specialists} Spezialist${specialists > 1 ? 'en' : ''} (keine Feldarbeit)`)
  }
  if (economyPolicy === 'MERCANTILISM') {
    deductions.push('−1 Steuerpolitik (Merkantilismus)')
  }
  if (city.disease?.paused) {
    deductions.push('Weide ruht (−1 Nahrung je Weide)')
  }
  const diseaseFoodCut = Number(city.disease?.loss?.[0]) || 0
  if (diseaseFoodCut > 0) {
    deductions.push(`−${diseaseFoodCut} Seuchenkrise`)
  }
  if (buildings.includes('Entwässerung') && (ringTiles || []).some(t => t.terrain === 'Sumpf')) {
    deductions.push('−1 Sumpf-Entwässerung')
  }

  if (town) {
    const popConsumption = Math.max(0, pop - 2)
    if (popConsumption > 0) {
      deductions.push(`−${popConsumption} Bevölkerungsbedarf (Größe ${pop})`)
    }
    const capacity = Number(town.capacity ?? pop)
    const stress = Math.max(0, pop - capacity)
    if (stress > 0) {
      deductions.push(`−${stress} Überlastung (${pop}/${capacity} Kapazität)`)
    }
    const healthBonus = Math.min(3, Math.max(0, Number(town.health) || 0))
    if (healthBonus > 0) {
      positives.push(`+${healthBonus} Hygiene (Gesundheit ${town.health})`)
    }
    if ((Number(town.stability) || 0) < 0) {
      deductions.push(`×0,5 Unruhen-Drossel (Stabilität ${town.stability})`)
    }
  }

  const tone = netGrowth < 0 ? 'negative' : netGrowth === 0 ? 'stalled' : deductions.length ? 'throttled' : 'positive'
  let headline = ''
  if (netGrowth < 0) {
    headline = `Nahrungsmangel (${netGrowth}/R): Verbrauch übersteigt die Zufuhr!`
  } else if (netGrowth === 0) {
    headline = deductions.length
      ? 'Stagnation (0/R): Abzüge zehren den Nahrungsertrag auf.'
      : 'Stagnation (0/R): Bewässerung, Bauernhof oder Kornspeicher benötigt.'
  } else {
    headline = `+${netGrowth}/R Netto-Wachstum`
  }

  const summaryLine = deductions.length
    ? 'Abzüge: ' + deductions.join(' · ')
    : (positives.length ? 'Quellen: ' + positives.join(' · ') : '')

  const tooltip = [
    headline,
    `Stadtertrag Nahrung: +${grossFood}/R` + (town ? ` → Netto-Wachstum: ${netGrowth >= 0 ? '+' : ''}${netGrowth}/R` : ''),
    positives.length ? 'Zufuhr: ' + positives.join(', ') : '',
    deductions.length ? 'Drosselung/Abzug: ' + deductions.join(', ') : '',
  ].filter(Boolean).join('\n')

  return {
    grossFood,
    netGrowth,
    tone,
    headline,
    positives,
    deductions,
    summaryLine,
    tooltip,
  }
}

/**
 * Deterministic 2D collision-free & edge-clamped overlay layout for the 3D city scene.
 * Guarantees that Stadtkern, construction badges, building emblems, and sector yield pills
 * never clip at the 960x340 border and never overlap one another.
 */
export function layoutCitySceneOverlays({
  buildingProjections = [],
  ringProjections = [],
  ringTiles = [],
  cityName = 'Stadt',
  pop = 1,
  buildingEffects = {},
  wonderEffects = {},
  workProgress = '',
  width = 960,
  height = 340,
} = {}) {
  const padX = 16
  const padY = 16
  const gapX = 8
  const gapY = 6
  const cx = width * 0.5
  const cy = height * 0.54

  const builtNonCore = buildingProjections.filter(b => b.inView !== false && !b.isCore && !b.underConstruction)
  const useCompactEmblems = builtNonCore.length >= 4
  const items = []

  for (const b of buildingProjections) {
    if (b.inView === false) continue
    const px = ((Number(b.u) || 50) / 100) * width
    const py = ((Number(b.v) || 50) / 100) * height
    const compact = Boolean(useCompactEmblems && !b.isCore && !b.underConstruction)
    let text = ''
    if (b.isCore) text = `${b.icon || '🏛'} Stadtkern · ${pop}`
    else if (b.underConstruction) text = `🏗 ${b.name} · im Bau`
    else if (compact) text = b.icon || '🏛'
    else text = `${b.icon || '🏛'} ${b.name}`

    const estW = compact ? 30 : Math.min(230, Math.max(66, Math.round(text.length * 7.2 + 18)))
    const estH = compact ? 26 : 24
    const effect = buildingEffects?.[b.name] || wonderEffects?.[b.name] || ''
    const statusText = b.isCore
      ? `${cityName} · Stadtkern (Bevölkerung ${pop})`
      : b.underConstruction
        ? `Aktive Baustelle: ${b.name}${workProgress ? ' · ' + workProgress : ''}`
        : `${b.name} (${b.isWonder ? 'Weltwunder' : 'errichtetes Bauwerk'})`
    const tooltip = [statusText, effect].filter(Boolean).join(' — ')

    items.push({
      kind: 'building',
      id: b.id || b.name,
      name: b.name,
      icon: b.icon || '🏛',
      text,
      compact,
      isCore: Boolean(b.isCore),
      isWonder: Boolean(b.isWonder),
      underConstruction: Boolean(b.underConstruction),
      tooltip,
      x: px,
      y: py,
      w: estW,
      h: estH,
      weight: b.isCore ? 4 : b.underConstruction ? 2.5 : 1,
    })
  }

  const projByCell = new Map((ringProjections || []).map(p => [p.cell, p]))
  const neighbors = (ringTiles || []).slice(1)
  neighbors.forEach((tile, idx) => {
    const proj = projByCell.get(tile.cell)
    const yieldGroups = formatYieldSymbols(tile.yields)
    const tfIcons = (tile.terraforms || []).map(tf => tf.icon).join('')
    if (!yieldGroups.length && !tfIcons) return

    const fallbackAngle = -Math.PI / 2 + (idx * Math.PI * 2) / Math.max(1, neighbors.length)
    let px = proj ? (proj.u / 100) * width : cx + Math.cos(fallbackAngle) * 290
    let py = proj ? (proj.v / 100) * height : cy + Math.sin(fallbackAngle) * 115

    // Push countryside sector pills outward from the central acropolis so they stay on the surrounding terrain
    let dx = px - cx
    let dy = py - cy
    const norm = Math.hypot(dx / 215, dy / 92)
    if (norm < 1) {
      const scaleOut = 1 / Math.max(0.18, norm)
      px = cx + dx * scaleOut
      py = cy + dy * scaleOut
    }

    const yieldCharCount = yieldGroups.reduce((sum, g) => sum + Math.min(4, g.amount), 0)
    const tfCount = (tile.terraforms || []).length
    const estW = Math.min(180, Math.max(48, 20 + tfCount * 16 + yieldCharCount * 14))
    const estH = 24
    const tooltip = formatSectorTooltip(tile)

    items.push({
      kind: 'sector',
      id: 'sector:' + tile.cell,
      cell: tile.cell,
      terrain: tile.terrain,
      tfIcons,
      yieldGroups,
      underConstruction: (tile.terraforms || []).some(tf => tf.underConstruction),
      tooltip,
      x: px,
      y: py,
      w: estW,
      h: estH,
      weight: 1.4,
    })
  })

  const clampItem = it => {
    const halfW = it.w / 2
    const halfH = it.h / 2
    it.x = Math.max(padX + halfW, Math.min(width - padX - halfW, it.x))
    it.y = Math.max(padY + halfH, Math.min(height - padY - halfH, it.y))
  }
  items.forEach(clampItem)

  for (let pass = 0; pass < 32; pass++) {
    let moved = false
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i]
        const b = items[j]
        const reqX = (a.w + b.w) / 2 + gapX
        const reqY = (a.h + b.h) / 2 + gapY
        let dx = b.x - a.x
        let dy = b.y - a.y
        const overlapX = reqX - Math.abs(dx)
        const overlapY = reqY - Math.abs(dy)
        if (overlapX <= 0 || overlapY <= 0) continue

        moved = true
        const totalW = a.weight + b.weight
        const shareA = b.weight / totalW
        const shareB = a.weight / totalW
        if (overlapX < overlapY) {
          const dir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx)
          a.x -= dir * overlapX * shareA
          b.x += dir * overlapX * shareB
        } else {
          const dir = dy === 0 ? (j % 2 === 0 ? 1 : -1) : Math.sign(dy)
          a.y -= dir * overlapY * shareA
          b.y += dir * overlapY * shareB
        }
        clampItem(a)
        clampItem(b)
      }
    }
    if (!moved) break
  }

  return items.map(it => ({
    ...it,
    leftPct: Number(((it.x / width) * 100).toFixed(2)),
    topPct: Number(((it.y / height) * 100).toFixed(2)),
  }))
}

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
  planStartUnits = units,
  wonders = {},
} = {}) {
  if (!city) return null
  const tileMap = new Map()
  for (const entry of exploredTiles || []) tileMap.set(entry[0], {terrain: entry[1], owner: null})
  for (const entry of tiles || []) tileMap.set(entry[0], {terrain: entry[1], owner: entry[2] ?? null})

  // The preview already contains the resulting improvements and final positions.
  // Resolve each construction site at the instant of BUILD, before a workshop move.
  const positions = new Map(Object.entries(planStartUnits).map(([id, u]) => [id, u.p]))
  const plannedBuildCells = new Map()
  for (const action of plan || []) {
    if (action?.type === 'MOVE') positions.set(action.unit, action.to)
    if (action?.type === 'MOVE_STACK') {
      for (const id of action.units) positions.set(id, action.to)
    }
    if (action?.type === 'BUILD' && positions.has(action.unit)) {
      const cell = positions.get(action.unit)
      if (!plannedBuildCells.has(cell)) plannedBuildCells.set(cell, new Set())
      plannedBuildCells.get(cell).add(action.improvement)
    }
  }

  const hasDrainage = Array.isArray(city.buildings) && city.buildings.includes('Entwässerung')
  const layout = grid.layout === 'hex' ? 'odd-r' : grid.layout
  const ringCells = [city.p, ...adjacentCells({...grid, layout}, city.p).filter(cell =>
    layout !== 'square' || [1, grid.width].includes(Math.abs(cell - city.p)))]
  const ringTiles = ringCells.map((cell, index) => {
    const info = tileMap.get(cell) || {terrain: 'Unbekannt', owner: null}
    const imp = improvements?.[cell] || improvements?.[String(cell)] || null
    const road = roads?.[cell] || roads?.[String(cell)] || null
    const planned = plannedBuildCells.get(cell) || []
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
        pillaged: Boolean(road?.pillaged || (imp?.kind === 'ROAD' && imp.pillaged)),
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
    for (const plannedImp of planned) {
      const existing = terraforms.find(tf => tf.kind === plannedImp)
      if (existing) {
        existing.underConstruction = true
        existing.label += ' (im Bau)'
        continue
      }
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
  builtNames.forEach((name, idx) => {
    const spec = BUILDING_VISUALS[name]
    const fallbackAngle = 0.4 + idx * 0.85
    buildingLayers.push({
      id: 'building:' + name,
      name,
      svgKind: spec?.svgKind || 'fallback',
      icon: spec?.icon || '🏛',
      category: spec?.category || 'civic',
      slot: spec?.slot ?? (20 + idx),
      dx: spec?.dx ?? Number((0.46 * Math.cos(fallbackAngle)).toFixed(3)),
      dz: spec?.dz ?? Number((0.46 * Math.sin(fallbackAngle)).toFixed(3)),
      lift: spec?.lift ?? 0.32,
      isWonder: false,
      underConstruction: false,
      fallback: !spec,
    })
  })
  const wonderList = city.wonders || []
  wonderList.forEach((name, idx) => {
    const angle = Math.PI * (0.73 + (idx * 2) / Math.max(4, wonderList.length))
    buildingLayers.push({
      id: 'wonder:' + name,
      name,
      svgKind: 'wonder',
      icon: '✦',
      category: 'wonder',
      slot: 30 + idx,
      dx: Number((0.572 * Math.cos(angle)).toFixed(3)),
      dz: Number((0.572 * Math.sin(angle)).toFixed(3)),
      lift: 0.56,
      isWonder: true,
      underConstruction: false,
      fallback: false,
    })
  })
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
      dx: -0.118,
      dz: 0.585,
      lift: 0.46,
      isWonder,
      underConstruction: true,
      fallback: !spec && !isWonder,
    })
  }

  const garrison = Object.entries(units || {})
    .filter(([, u]) => u && u.p === city.p && u.c === city.c)
    .map(([id, u]) => ({id, kind: u.k || 'Wache', fortified: Boolean(u.fortified), hp: u.hp ?? 8}))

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
    garrison,
    citizens,
    diseasePhase: city.disease?.phase || null,
  }
}

const SECTOR_PATCHES = Object.freeze([
  // 0: NW upper-left hillside
  {cx: 155, cy: 138, path: 'M0,96 L330,96 L285,188 L0,196 Z'},
  // 1: NE upper-right valley/ridge
  {cx: 805, cy: 138, path: 'M630,96 L960,96 L960,196 L675,188 Z'},
  // 2: W mid-left plain
  {cx: 145, cy: 222, path: 'M0,196 L285,188 L265,264 L0,274 Z'},
  // 3: E mid-right plain
  {cx: 815, cy: 222, path: 'M675,188 L960,196 L960,274 L695,264 Z'},
  // 4: SW foreground left
  {cx: 225, cy: 298, path: 'M0,274 L265,264 L470,278 L470,340 L0,340 Z'},
  // 5: SE foreground right
  {cx: 735, cy: 298, path: 'M695,264 L960,274 L960,340 L470,340 L470,278 Z'},
])

const TERRAIN_TONES = Object.freeze({
  Aue: ['#88a54e', '#5d7634'],
  Fluss: ['#639d76', '#3d7465'],
  Hügel: ['#b8894c', '#7f592d'],
  Gebirge: ['#8c8276', '#595046'],
  Forst: ['#4b7348', '#2d492d'],
  Wüste: ['#dfb46b', '#ab7d3e'],
  Salzpfanne: ['#dfd8bf', '#afa78b'],
  Ruinen: ['#a79272', '#6e5e47'],
  Sumpf: ['#58755e', '#364b3d'],
  Meer: ['#387694', '#1d4961'],
})

function sectorLandscapeScenery(tile, cx, cy) {
  const out = []
  switch (tile.terrain) {
    case 'Forst':
      for (const [dx, dy, s] of [[-46, -6, 1], [-18, -14, 1.15], [16, -9, 1.05], [44, -2, 0.95], [2, 6, 0.9]]) {
        const x = cx + dx, y = cy + dy
        out.push(`<ellipse cx="${x}" cy="${y + 10}" rx="${9 * s}" ry="${3.8 * s}" fill="#142416" opacity="0.4"/>`)
        out.push(`<rect x="${x - 1.6}" y="${y}" width="3.2" height="${10 * s}" fill="#5c3d22"/>`)
        out.push(`<polygon points="${x},${y - 20 * s} ${x + 10 * s},${y + 2} ${x - 10 * s},${y + 2}" fill="#2c5c33"/>`)
        out.push(`<polygon points="${x},${y - 26 * s} ${x + 7.5 * s},${y - 7 * s} ${x - 7.5 * s},${y - 7 * s}" fill="#3d7843"/>`)
      }
      break
    case 'Gebirge':
      out.push(`<polygon points="${cx - 58},${cy + 14} ${cx - 16},${cy - 34} ${cx + 24},${cy + 14}" fill="#766d63" stroke="#474039" stroke-width="1"/>`)
      out.push(`<polygon points="${cx - 16},${cy - 34} ${cx + 4},${cy - 10} ${cx - 16},${cy + 14}" fill="#9d9489" opacity="0.55"/>`)
      out.push(`<polygon points="${cx - 24},${cy - 24} ${cx - 16},${cy - 34} ${cx - 8},${cy - 24}" fill="#f5efe2"/>`)
      out.push(`<polygon points="${cx - 4},${cy + 16} ${cx + 30},${cy - 26} ${cx + 62},${cy + 16}" fill="#635a51" stroke="#3f3831" stroke-width="1"/>`)
      out.push(`<polygon points="${cx + 23},${cy - 17} ${cx + 30},${cy - 26} ${cx + 37},${cy - 17}" fill="#efe7d6"/>`)
      break
    case 'Hügel':
      out.push(`<path d="M${cx - 60} ${cy + 12} Q${cx - 22} ${cy - 22} ${cx + 16} ${cy + 12} Z" fill="#a2733e" stroke="#634320" stroke-width="0.9"/>`)
      out.push(`<path d="M${cx - 14} ${cy + 16} Q${cx + 24} ${cy - 18} ${cx + 62} ${cy + 16} Z" fill="#be8c51" stroke="#704e27" stroke-width="0.9"/>`)
      break
    case 'Fluss':
      out.push(`<path d="M${cx - 72} ${cy - 10} C${cx - 25} ${cy + 18}, ${cx + 22} ${cy - 16}, ${cx + 72} ${cy + 12}" fill="none" stroke="#2c6f85" stroke-width="15" stroke-linecap="round"/>`)
      out.push(`<path d="M${cx - 72} ${cy - 10} C${cx - 25} ${cy + 18}, ${cx + 22} ${cy - 16}, ${cx + 72} ${cy + 12}" fill="none" stroke="#85dce8" stroke-width="5" stroke-linecap="round" opacity="0.8"/>`)
      break
    case 'Meer':
      out.push(`<path d="M${cx - 56} ${cy - 6} q14 -6 28 0 t28 0 t28 0 M${cx - 44} ${cy + 8} q14 -5 28 0 t28 0" fill="none" stroke="#bce6f5" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>`)
      break
    case 'Sumpf':
      out.push(`<ellipse cx="${cx - 18}" cy="${cy + 4}" rx="26" ry="8" fill="#274b47" opacity="0.78"/>`)
      out.push(`<ellipse cx="${cx + 24}" cy="${cy - 4}" rx="18" ry="6" fill="#325c56" opacity="0.72"/>`)
      out.push(`<path d="M${cx - 32} ${cy + 4} l-2 -13 M${cx - 26} ${cy + 5} l2 -14 M${cx + 18} ${cy - 3} l-1 -12 M${cx + 24} ${cy - 3} l2 -11" stroke="#98b87b" stroke-width="1.6" stroke-linecap="round"/>`)
      break
    case 'Wüste':
      out.push(`<path d="M${cx - 64} ${cy + 4} Q${cx - 18} ${cy - 14} ${cx + 24} ${cy + 4} T${cx + 68} ${cy + 2}" fill="none" stroke="#f4d89e" stroke-width="2.2" opacity="0.8"/>`)
      out.push(`<rect x="${cx + 28}" y="${cy - 14}" width="2.6" height="15" fill="#784f27"/><circle cx="${cx + 29}" cy="${cy - 16}" r="6" fill="#5e8729"/>`)
      break
    default:
      out.push(`<path d="M${cx - 48} ${cy + 2} q14 -5 28 0 M${cx + 10} ${cy - 6} q14 -5 28 0" fill="none" stroke="#bdd67c" stroke-width="1.5" opacity="0.6"/>`)
  }
  return out.join('')
}

function sectorTerraformMarkup(tf, cx, cy, centerX, centerY) {
  const dash = tf.underConstruction ? ' stroke-dasharray="4 2.5" opacity="0.9"' : ''
  const title = `<title>${tf.label}</title>`
  const scaffold = tf.underConstruction
    ? `<rect x="${cx - 30}" y="${cy - 16}" width="60" height="28" rx="4" fill="none" stroke="#ffd875" stroke-width="1.6" stroke-dasharray="5 3"/>`
    : ''
  switch (tf.svgKind) {
    case 'irrigation':
      return `<g class="cv-tf cv-irrigation" data-terraform="${tf.kind}"${dash}>${title}`
        + `<polygon points="${cx - 42},${cy + 2} ${cx + 12},${cy - 12} ${cx + 46},${cy + 4} ${cx - 8},${cy + 18}" fill="#6fa63a" opacity="0.85"/>`
        + `<line x1="${cx - 36}" y1="${cy + 2}" x2="${cx + 12}" y2="${cy - 10}" stroke="#59d5e8" stroke-width="3.6" stroke-linecap="round"/>`
        + `<line x1="${cx - 22}" y1="${cy + 9}" x2="${cx + 26}" y2="${cy - 3}" stroke="#59d5e8" stroke-width="3.4" stroke-linecap="round"/>`
        + `<line x1="${cx - 8}" y1="${cy + 16}" x2="${cx + 40}" y2="${cy + 4}" stroke="#8ce7f5" stroke-width="2.6" stroke-linecap="round"/>`
        + scaffold + `</g>`
    case 'road': {
      const mx = (cx + centerX) / 2, my = (cy + centerY) / 2 + 8
      return `<g class="cv-tf cv-road" data-terraform="ROAD"${dash}>${title}`
        + `<path d="M${cx} ${cy + 4} Q${mx} ${my} ${centerX} ${centerY + 14}" fill="none" stroke="#53422c" stroke-width="7.5" stroke-linecap="round"/>`
        + `<path d="M${cx} ${cy + 4} Q${mx} ${my} ${centerX} ${centerY + 14}" fill="none" stroke="#e6d0a2" stroke-width="4.2" stroke-linecap="round"/>`
        + `</g>`
    }
    case 'farm':
      return `<g class="cv-tf cv-farm" data-terraform="${tf.kind}"${dash}>${title}`
        + `<polygon points="${cx - 38},${cy + 4} ${cx + 8},${cy - 10} ${cx + 40},${cy + 4} ${cx - 6},${cy + 17}" fill="#d6a537" stroke="#7d5824" stroke-width="0.9"/>`
        + `<line x1="${cx - 24}" y1="${cy + 8}" x2="${cx + 18}" y2="${cy - 5}" stroke="#8fb339" stroke-width="2.4"/>`
        + `<rect x="${cx - 32}" y="${cy - 11}" width="13" height="9" fill="#d9c39a" stroke="#4d371d" stroke-width="0.8"/>`
        + `<polygon points="${cx - 34},${cy - 11} ${cx - 25.5},${cy - 17} ${cx - 17},${cy - 11}" fill="#a84e2b"/>`
        + scaffold + `</g>`
    case 'pasture':
      return `<g class="cv-tf cv-pasture" data-terraform="${tf.kind}"${dash}>${title}`
        + `<polygon points="${cx - 34},${cy + 3} ${cx + 4},${cy - 9} ${cx + 36},${cy + 4} ${cx - 2},${cy + 16}" fill="none" stroke="#b98548" stroke-width="1.8"/>`
        + `<ellipse cx="${cx - 6}" cy="${cy + 2}" rx="6.5" ry="4.2" fill="#f7eed7"/><circle cx="${cx - 1}" cy="${cy + 1}" r="2.5" fill="#4f3d32"/>`
        + `<ellipse cx="${cx + 11}" cy="${cy + 5}" rx="6" ry="3.8" fill="#f7eed7"/><circle cx="${cx + 15}" cy="${cy + 4}" r="2.3" fill="#4f3d32"/>`
        + scaffold + `</g>`
    case 'mine':
    case 'quarry':
      return `<g class="cv-tf cv-mine" data-terraform="${tf.kind}"${dash}>${title}`
        + `<polygon points="${cx - 22},${cy + 10} ${cx - 4},${cy - 14} ${cx + 18},${cy + 10}" fill="#7f7468" stroke="#433c35" stroke-width="1"/>`
        + `<rect x="${cx - 9}" y="${cy - 2}" width="10" height="12" fill="#201916" stroke="#9e6d3a" stroke-width="1.6"/>`
        + `<rect x="${cx + 12}" y="${cy + 2}" width="11" height="7" fill="#d4bfa0" stroke="#594a37" stroke-width="0.8"/>`
        + scaffold + `</g>`
    case 'drainage':
      return `<g class="cv-tf cv-drainage" data-terraform="DRAINAGE"${dash}>${title}`
        + `<line x1="${cx - 32}" y1="${cy + 8}" x2="${cx + 32}" y2="${cy + 8}" stroke="#6ed4b0" stroke-width="3.2" stroke-dasharray="6 3"/>`
        + `</g>`
    default:
      return `<g class="cv-tf" data-terraform="${tf.kind}"${dash}>${title}`
        + `<rect x="${cx - 14}" y="${cy - 8}" width="28" height="15" rx="3" fill="#c79f62" stroke="#452f16" stroke-width="1"/>`
        + `<polygon points="${cx - 16},${cy - 8} ${cx},${cy - 16} ${cx + 16},${cy - 8}" fill="#8f462c"/>`
        + scaffold + `</g>`
  }
}

function symbolicYieldPillSvg(tile, cx, cy) {
  const groups = formatYieldSymbols(tile.yields)
  if (!groups.length) return ''
  const text = groups.map(g => g.pips).join(' ')
  const pillW = Math.max(44, Math.min(126, 16 + groups.reduce((n, g) => n + Math.min(4, g.amount) * 12, 0)))
  const tip = formatSectorTooltip(tile).replace(/[<>&"]/g, '')
  return `<g class="cv-yields" role="group" aria-label="${tip}">`
    + `<title>${tip}</title>`
    + `<rect x="${cx - pillW / 2}" y="${cy + 15}" width="${pillW}" height="18" rx="9" fill="#0d171ce6" stroke="#c9a45acc" stroke-width="1.1"/>`
    + `<text x="${cx}" y="${cy + 27.5}" text-anchor="middle" font-size="10.5" fill="#fff3d1">${text}</text>`
    + `</g>`
}

function architecturalBuildingSvg(layer, x, y, realm) {
  const under = layer.underConstruction
  const dashAttr = under ? ' stroke-dasharray="4 2.5" opacity="0.92"' : ''
  const title = `<title>${layer.name}${under ? ' (Baustelle · im Bau)' : ' (errichtet)'}</title>`
  const roofColor = realm === 'C' ? '#1c4a5c' : realm === 'B' ? '#1d698a' : realm === 'D' ? '#c9973e' : '#b86234'
  const wallColor = realm === 'D' ? '#f3ead5' : '#dfc696'

  let art = ''
  switch (layer.svgKind) {
    case 'observatory':
      art = `<g transform="translate(${x} ${y})" stroke="#243949">
        <path fill="#d2b686" d="M-25-3v10a25 8 0 0 0 50 0V-3Z"/>
        <ellipse cy="-3" rx="25" ry="8" fill="#ffefcb"/>
        <path fill="#25998d" d="M-17-20v17a17 6 0 0 0 34 0v-17Z"/>
        <path stroke-width="4" d="M-9-13v10m9-8v10m9-12v10"/>
        <ellipse cy="-20" rx="19" ry="6" fill="#ffefcb"/>
        <ellipse cy="-20" rx="12" ry="3" fill="#536976"/>
      </g>`
      break
    case 'stepPyramid':
      art = [28, 23, 18, 13, 8].map((w, i) =>
        `<g transform="translate(${x} ${y + 6 - 6 * i})" stroke="#334052" stroke-width=".8">
          <path fill="#d2b686" d="M-${w} 0v6l${w} 7V7Z"/>
          <path fill="#758689" d="M${w} 0v6L0 13V7Z"/>
          <path fill="#fff1cd" d="M-${w} 0 0-7 ${w} 0 0 7Z"/>
        </g>`).join('')
      break
    case 'wall':
      return `<g class="cv-bldg cv-wall" data-building="${layer.name}"${dashAttr}>${title}`
        + `<ellipse cx="${x}" cy="${y + 8}" rx="178" ry="62" fill="none" stroke="#d8be8a" stroke-width="6.5" stroke-dasharray="18 5"/>`
        + `<ellipse cx="${x}" cy="${y + 8}" rx="174" ry="59" fill="none" stroke="#5c4524" stroke-width="1.6"/>`
        + `<rect x="${x - 22}" y="${y + 56}" width="14" height="20" fill="#e5cfa0" stroke="#4d381c" stroke-width="1.1"/>`
        + `<rect x="${x + 8}" y="${y + 56}" width="14" height="20" fill="#e5cfa0" stroke="#4d381c" stroke-width="1.1"/>`
        + `</g>`
    case 'aqueduct':
      art = `<path d="M${x - 32} ${y + 12} V${y - 10} H${x + 32} V${y + 12} H${x + 23} V${y + 1} A7 7 0 0 0 ${x + 9} ${y + 1} V${y + 12} H${x - 1} V${y + 1} A7 7 0 0 0 ${x - 15} ${y + 1} V${y + 12} Z" fill="${wallColor}" stroke="#4b381e" stroke-width="1.1"/>`
        + `<rect x="${x - 33}" y="${y - 13}" width="66" height="4" fill="#59d4e8" stroke="#2c6778" stroke-width="0.8"/>`
      break
    case 'assembly':
    case 'library':
    case 'academy':
    case 'scrollhouse':
    case 'temple':
    case 'shrine':
      art = `<ellipse cx="${x}" cy="${y + 12}" rx="28" ry="8" fill="#120f0a" opacity="0.38"/>`
        + `<rect x="${x - 24}" y="${y + 6}" width="48" height="6" fill="#c7ae7e" stroke="#4a371d" stroke-width="0.9"/>`
        + `<rect x="${x - 20}" y="${y - 10}" width="40" height="16" fill="${wallColor}" stroke="#4a371d" stroke-width="1"/>`
        + [-14, -5, 5, 14].map(dx => `<rect x="${x + dx - 1.8}" y="${y - 10}" width="3.6" height="16" fill="#fff6e0" stroke="#6e5530" stroke-width="0.6"/>`).join('')
        + `<polygon points="${x - 25},${y - 10} ${x},${y - 24} ${x + 25},${y - 10}" fill="${roofColor}" stroke="#382310" stroke-width="1.1"/>`
      break
    case 'storehouse':
    case 'granary':
      art = `<ellipse cx="${x}" cy="${y + 12}" rx="26" ry="8" fill="#120f0a" opacity="0.38"/>`
        + `<rect x="${x - 22}" y="${y - 6}" width="44" height="17" rx="2" fill="#d4b483" stroke="#4d361b" stroke-width="1"/>`
        + `<path d="M${x - 23} ${y - 6} Q${x - 11} ${y - 18} ${x} ${y - 6} Q${x + 11} ${y - 18} ${x + 23} ${y - 6} Z" fill="#a85a32" stroke="#3f2110" stroke-width="1"/>`
        + `<circle cx="${x - 10}" cy="${y + 8}" r="3.2" fill="#9c4e28"/><circle cx="${x - 2}" cy="${y + 8}" r="3.2" fill="#9c4e28"/>`
      break
    case 'well':
    case 'cistern':
    case 'bathhouse':
    case 'sewer':
      art = `<ellipse cx="${x}" cy="${y + 5}" rx="21" ry="10" fill="#c9b286" stroke="#4b3920" stroke-width="1.1"/>`
        + `<ellipse cx="${x}" cy="${y + 4}" rx="15" ry="6.8" fill="#329db5"/>`
        + `<path d="M${x} ${y + 3} V${y - 9} M${x} ${y - 9} q-5 3 -7 8 M${x} ${y - 9} q5 3 7 8" fill="none" stroke="#aeeeff" stroke-width="1.6" stroke-linecap="round"/>`
      break
    case 'barracks':
      art = `<rect x="${x - 22}" y="${y - 6}" width="28" height="17" fill="#c9b188" stroke="#45331b" stroke-width="1"/>`
        + `<rect x="${x + 4}" y="${y - 20}" width="15" height="31" fill="${wallColor}" stroke="#45331b" stroke-width="1"/>`
        + `<polygon points="${x + 3},${y - 20} ${x + 11.5},${y - 29} ${x + 20},${y - 20}" fill="${roofColor}"/>`
      break
    case 'wonder':
      art = `<ellipse cx="${x}" cy="${y + 14}" rx="32" ry="10" fill="#120d06" opacity="0.45"/>`
        + `<polygon points="${x},${y - 28} ${x + 27},${y + 12} ${x - 27},${y + 12}" fill="#e6be5c" stroke="#593c12" stroke-width="1.3"/>`
        + `<polygon points="${x},${y - 28} ${x + 27},${y + 12} ${x},${y + 12}" fill="#b88d32" opacity="0.55"/>`
      break
    default:
      art = `<ellipse cx="${x}" cy="${y + 11}" rx="23" ry="7.5" fill="#120f0a" opacity="0.36"/>`
        + `<rect x="${x - 18}" y="${y - 8}" width="36" height="18" rx="2" fill="${wallColor}" stroke="#4a351b" stroke-width="1"/>`
        + `<polygon points="${x - 21},${y - 8} ${x},${y - 20} ${x + 21},${y - 8}" fill="${roofColor}" stroke="#3b2210" stroke-width="1"/>`
  }

  const scaffoldOverlay = under
    ? `<g class="cv-scaffold">`
      + `<rect x="${x - 27}" y="${y - 26}" width="54" height="42" rx="3" fill="#1a252b44" stroke="#ffd978" stroke-width="1.6" stroke-dasharray="5 3"/>`
      + `<line x1="${x - 23}" y1="${y + 14}" x2="${x - 23}" y2="${y - 22}" stroke="#8c5c2e" stroke-width="2.2"/>`
      + `<line x1="${x + 23}" y1="${y + 14}" x2="${x + 23}" y2="${y - 22}" stroke="#8c5c2e" stroke-width="2.2"/>`
      + `<line x1="${x - 25}" y1="${y - 6}" x2="${x + 25}" y2="${y - 6}" stroke="#c98b46" stroke-width="2"/>`
      + `<line x1="${x + 12}" y1="${y - 22}" x2="${x + 28}" y2="${y - 34}" stroke="#8c5c2e" stroke-width="2.4"/>`
      + `<line x1="${x + 27}" y1="${y - 33}" x2="${x + 27}" y2="${y - 16}" stroke="#e5d2a8" stroke-width="1.2"/>`
      + `</g>`
    : ''

  const labelW = Math.min(132, Math.max(58, layer.name.length * 6.4 + 22))
  const lx = Math.max(10 + labelW / 2, Math.min(950 - labelW / 2, x))
  const ly = Math.min(318, y + 14)
  const labelTag = `<rect x="${lx - labelW / 2}" y="${ly}" width="${labelW}" height="15" rx="4" fill="#0d161be6" stroke="${under ? '#ffd978' : '#b89452aa'}" stroke-width="1"${under ? ' stroke-dasharray="3 2"' : ''}/>`
    + `<text x="${lx}" y="${ly + 10.5}" text-anchor="middle" font-size="9.2" fill="${under ? '#ffe69e' : '#f4e6c6'}" font-family="Georgia,serif">${under ? '🏗 ' : ''}${layer.name}</text>`

  return `<g class="cv-bldg${under ? ' is-construction' : ''}" data-building="${layer.name}"${dashAttr}>${title}${art}${scaffoldOverlay}${labelTag}</g>`
}

/**
 * Full-bleed (960x340, zero side margins, zero hexagons) perspective 2.5D city & countryside diorama fallback.
 */
export function renderCityDioramaSvg(model) {
  if (!model) return ''
  const W = 960
  const H = 340
  const centerX = 480
  const centerY = 198
  const ring = model.ringTiles.slice(1, 7)

  const parts = [
    `<svg class="city-diorama-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Stadtansicht und Umland von ${model.name}">`,
    `<defs>`
      + `<linearGradient id="cv-sky" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#3a6078"/><stop offset="55%" stop-color="#8da09c"/><stop offset="100%" stop-color="#d9be8c"/></linearGradient>`
      + `<linearGradient id="cv-valley" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#6b8848"/><stop offset="100%" stop-color="#455c2e"/></linearGradient>`
      + Object.entries(TERRAIN_TONES).map(([k, [top, bot]]) =>
          `<linearGradient id="sect-${k}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${top}"/><stop offset="100%" stop-color="${bot}"/></linearGradient>`
        ).join('')
      + `</defs>`,
    // Sky, warm sun glow & distant horizon mountains across the entire 960px width
    `<rect x="0" y="0" width="${W}" height="122" fill="url(#cv-sky)"/>`,
    `<circle cx="740" cy="48" r="56" fill="#fff0be" opacity="0.32"/>`,
    `<path d="M0,104 L88,68 L178,94 L290,56 L412,92 L530,64 L655,95 L784,58 L890,88 L960,72 V128 H0 Z" fill="#4f5f68" opacity="0.72"/>`,
    `<path d="M0,114 Q160,84 330,106 T670,102 T960,108 V340 H0 Z" fill="url(#cv-valley)"/>`,
  ]

  // 6 seamless perspective countryside sectors (no hex polygons!)
  ring.forEach((tile, idx) => {
    const patch = SECTOR_PATCHES[idx] || SECTOR_PATCHES[0]
    const fill = TERRAIN_TONES[tile.terrain] ? `url(#sect-${tile.terrain})` : 'url(#sect-Aue)'
    const tip = formatSectorTooltip(tile).replace(/[<>&"]/g, '')
    parts.push(`<g class="cv-sector" data-cell="${tile.cell}" data-terrain="${tile.terrain}">`)
    parts.push(`<title>${tip}</title>`)
    parts.push(`<path d="${patch.path}" fill="${fill}" opacity="0.92"/>`)
    parts.push(sectorLandscapeScenery(tile, patch.cx, patch.cy))
    for (const tf of tile.terraforms) {
      parts.push(sectorTerraformMarkup(tf, patch.cx, patch.cy, centerX, centerY))
    }
    parts.push('</g>')
  })

  // Central Acropolis Hill & Domestic Quarter
  parts.push(`<ellipse cx="${centerX}" cy="${centerY + 12}" rx="225" ry="76" fill="#7c6c4a" opacity="0.62"/>`)
  parts.push(`<ellipse cx="${centerX}" cy="${centerY + 8}" rx="194" ry="64" fill="#a89064" opacity="0.78"/>`)
  // Radial stone avenues inside city
  parts.push(`<line x1="${centerX - 170}" y1="${centerY + 8}" x2="${centerX + 170}" y2="${centerY + 8}" stroke="#d9c396" stroke-width="5" opacity="0.7"/>`)
  parts.push(`<line x1="${centerX}" y1="${centerY - 46}" x2="${centerX}" y2="${centerY + 66}" stroke="#d9c396" stroke-width="6" opacity="0.75"/>`)

  // Ambient mudbrick/stone houses scaled with population
  const houseOffsets = [[-92, -16], [92, -16], [-115, 16], [115, 16], [-64, 28], [64, 28], [-58, -32], [58, -32]]
  for (let i = 0; i < Math.min(houseOffsets.length, model.pop + 2); i++) {
    const [hx, hy] = houseOffsets[i]
    parts.push(`<rect x="${centerX + hx - 12}" y="${centerY + hy - 8}" width="24" height="14" fill="#dfd0b0" stroke="#5b4628" stroke-width="0.8"/>`)
    parts.push(`<polygon points="${centerX + hx - 14},${centerY + hy - 8} ${centerX + hx},${centerY + hy - 15} ${centerX + hx + 14},${centerY + hy - 8}" fill="#9e5632"/>`)
  }

  // City walls if built
  for (const wall of model.buildingLayers.filter(l => l.svgKind === 'wall')) {
    parts.push(architecturalBuildingSvg(wall, centerX, centerY, model.realm))
  }

  // Central Stadtkern Acropolis monument
  const coreRoof = model.realm === 'C' ? '#194557' : model.realm === 'B' ? '#1c6788' : model.realm === 'D' ? '#c9973e' : '#c88338'
  parts.push(`<g class="cv-center" data-building="Stadtkern">`)
  parts.push(`<title>Stadtkern von ${model.name} · Bevölkerung ${model.pop}</title>`)
  parts.push(`<ellipse cx="${centerX}" cy="${centerY + 12}" rx="54" ry="18" fill="#1a130b" opacity="0.42"/>`)
  parts.push(`<rect x="${centerX - 42}" y="${centerY - 2}" width="84" height="12" fill="#cbb284" stroke="#4c381d" stroke-width="1"/>`)
  parts.push(`<rect x="${centerX - 34}" y="${centerY - 24}" width="68" height="23" fill="#efe2c4" stroke="#4c381d" stroke-width="1.1"/>`)
  parts.push(`<polygon points="${centerX - 40},${centerY - 24} ${centerX},${centerY - 46} ${centerX + 40},${centerY - 24}" fill="${coreRoof}" stroke="#3b2310" stroke-width="1.2"/>`)
  parts.push(`<rect x="${centerX - 38}" y="${centerY + 11}" width="76" height="15" rx="4" fill="#121c21eb" stroke="#e2be70" stroke-width="1.1"/>`)
  parts.push(`<text x="${centerX}" y="${centerY + 21.5}" text-anchor="middle" font-size="9.6" font-weight="bold" fill="#ffe9af" font-family="Georgia,serif">🏛 Stadtkern · ${model.pop}</text>`)
  parts.push(`</g>`)

  // Dynamic built structures & active construction scaffolding placed on distinct non-overlapping terrace plots
  const BUILDING_SLOTS = [
    [-132, -20], [132, -20], [-152, 24], [152, 24],
    [-82, -52], [82, -52], [-96, 48], [96, 48],
    [0, -64], [-212, -8], [212, -8], [-222, 34],
    [222, 34], [-178, -50], [178, -50], [0, 56],
  ]
  const nonWall = model.buildingLayers.filter(l => l.svgKind !== 'wall')
  nonWall.forEach((layer, idx) => {
    const [ox, oy] = layer.underConstruction
      ? [-48, 44]
      : BUILDING_SLOTS[idx % BUILDING_SLOTS.length]
    parts.push(architecturalBuildingSvg(layer, centerX + ox, centerY + oy, model.realm))
  })

  // Garrison figures at the southern gate
  if (model.garrison?.length) {
    model.garrison.slice(0, 3).forEach((u, idx) => {
      const gx = centerX + 34 + idx * 16, gy = centerY + 46
      parts.push(`<g class="cv-garrison"><title>Garnison: ${u.kind}${u.fortified ? ' (verschanzt)' : ''}</title>`)
      parts.push(`<ellipse cx="${gx}" cy="${gy + 6}" rx="6" ry="2.5" fill="#0d1214" opacity="0.6"/>`)
      parts.push(`<line x1="${gx - 4}" y1="${gy + 5}" x2="${gx - 4}" y2="${gy - 11}" stroke="#6e4726" stroke-width="1.5"/>`)
      parts.push(`<circle cx="${gx}" cy="${gy - 5}" r="3.2" fill="#d9a86c"/><rect x="${gx - 3}" y="${gy - 2}" width="6" height="8" rx="1.5" fill="#b88944"/>`)
      parts.push(`</g>`)
    })
  }

  // Symbolic yield pills rendered on top of the 6 countryside sectors
  ring.forEach((tile, idx) => {
    const patch = SECTOR_PATCHES[idx] || SECTOR_PATCHES[0]
    parts.push(symbolicYieldPillSvg(tile, patch.cx, patch.cy))
  })

  parts.push('</svg>')
  return parts.join('')
}

const DEFAULT_LUXURIES = new Set(['Salz', 'Gold', 'Weihrauch', 'Edelsteine', 'Seide', 'Papyrus', 'Zedernholz'])
const DEFAULT_STRATEGIC = new Set(['Kupfer', 'Zinn', 'Eisen', 'Pferde', 'Holz', 'Stein'])

export function formatCityHeaderData({
  city = null,
  town = null,
  citySupply = null,
  empireSupply = null,
  luxuryNames = DEFAULT_LUXURIES,
  strategicNames = DEFAULT_STRATEGIC,
} = {}) {
  const localSet = new Set(citySupply?.resources || [])
  const merged = new Map()
  for (const name of localSet) {
    merged.set(name, {
      name,
      count: Math.max(1, Number(empireSupply?.[name]) || 1),
      local: true,
      category: strategicNames.has(name) ? 'strategic' : luxuryNames.has(name) ? 'luxury' : 'food',
    })
  }
  for (const [name, count] of Object.entries(empireSupply || {})) {
    if (merged.has(name) || !(Number(count) > 0)) continue
    if (strategicNames.has(name) || luxuryNames.has(name)) {
      merged.set(name, {
        name,
        count: Number(count),
        local: false,
        category: strategicNames.has(name) ? 'strategic' : 'luxury',
      })
    }
  }
  const order = {strategic: 0, food: 1, luxury: 2}
  const resources = [...merged.values()].sort(
    (a, b) => Number(b.local) - Number(a.local) || (order[a.category] ?? 9) - (order[b.category] ?? 9) || a.name.localeCompare(b.name)
  )
  const culture = town?.culture ?? city?.culture ?? 0
  const rate = town?.rate ?? 0
  const nextBorder = town?.nextBorder ?? null
  const borderTurns = nextBorder != null && rate > 0
    ? Math.max(1, Math.ceil(Math.max(0, nextBorder - culture) / rate))
    : null
  return {
    resources,
    culture,
    rate,
    nextBorder,
    borderTurns,
    hasCulture: town != null || city?.culture != null,
  }
}

export function buildProductionProgressGrid(work, cost, maxCells = 16) {
  const safeCost = Math.max(0, Number(cost) || 0)
  const safeWork = Math.max(0, Number(work) || 0)
  const total = Math.max(1, Math.min(maxCells, safeCost > 0 ? Math.min(maxCells, Math.max(8, safeCost)) : 12))
  if (safeCost <= 0) return {filled: 0, total, pct: 0}
  const pct = Math.min(100, Math.round((safeWork / safeCost) * 100))
  const filled = safeWork >= safeCost ? total : Math.min(total - (safeWork < safeCost ? 1 : 0), Math.floor((safeWork / safeCost) * total))
  return {filled: Math.max(0, filled), total, pct}
}

export function computeScrollOverflowState({
  scrollTop = 0,
  clientHeight = 0,
  scrollHeight = 0,
  hiddenBelowCount = 0,
  hiddenAboveCount = 0,
  threshold = 2,
} = {}) {
  const hasOverflow = scrollHeight > clientHeight + threshold
  const canScrollUp = Boolean(hasOverflow && scrollTop > threshold)
  const canScrollDown = Boolean(hasOverflow && (scrollTop + clientHeight) < (scrollHeight - threshold))
  const upLabel = hiddenAboveCount > 0 ? '↑ +' + hiddenAboveCount + ' oben' : '↑ Nach oben'
  const downLabel = hiddenBelowCount > 0 ? '+' + hiddenBelowCount + ' weitere ↓' : 'Weitere Aufträge ↓'
  return {hasOverflow, canScrollUp, canScrollDown, upLabel, downLabel}
}

export function canManageOwnCity({
  mode = 'human',
  winner = null,
  n = 0,
  head = null,
  player = null,
  city = null,
} = {}) {
  if (winner) return {allowed: false, reason: 'Partie beendet'}
  if (mode !== 'human') return {allowed: false, reason: 'KI-Arena (Beobachtung)'}
  if (head != null && n !== head) return {allowed: false, reason: 'Verlauf (auf Live wechseln)'}
  if (!city || city.c !== player) return {allowed: false, reason: 'Fremde Stadt'}
  return {allowed: true, reason: null}
}

const CULTURE_REQUIRES = Object.freeze({
  Tempel: 'Heiligtum',
  Arsenal: 'Kaserne',
  Badeanlage: 'Brunnen',
  'Tempel von Karnak': 'Tempel',
  'Tempel von Jerusalem': 'Tempel',
  'Monumentales Wasserwerk': 'Zisterne',
  'Kaiserliches Observatorium': 'Bibliothek',
  'Königlicher Garten': 'Brunnen',
})

const DISEASE_REQUIRES = Object.freeze({
  Abwasserkanal: 'Brunnen',
})

const CULTURE_MONUMENTS = new Set([
  'Tempel von Karnak',
  'Königlicher Garten',
  'Kaiserliches Observatorium',
  'Tempel von Jerusalem',
  'Monumentales Wasserwerk',
])

import {WATER_UNIT_KINDS} from './unit-stack.mjs?v=stack3'
export const WATER_UNITS = new Set(WATER_UNIT_KINDS)

export function buildingBlockReasons({
  item,
  kind,
  city = null,
  town = null,
  allCities = {},
  cityTerrain = null,
  neighborTerrains = [],
  hasEstuary = false,
  isCultureMode = false,
  isDiseaseMode = false,
} = {}) {
  if (!item || !city) return []
  const reasons = []
  const built = Array.isArray(city.buildings) ? city.buildings : []
  const culture = Number(town?.culture ?? city.culture ?? 0)
  const hasWaterAccess = cityTerrain === 'Meer' || cityTerrain === 'Fluss' ||
    neighborTerrains.some(t => t === 'Meer' || t === 'Fluss')

  if (item === 'Hafen' && !hasEstuary && cityTerrain !== 'Meer' && !neighborTerrains.includes('Meer')) {
    reasons.push('Küste oder Flussmündung erforderlich')
  }
  if (WATER_UNITS.has(item) && !hasWaterAccess) {
    reasons.push('Benötigt Fluss oder Küste')
  }
  if (isCultureMode && CULTURE_REQUIRES[item] && !built.includes(CULTURE_REQUIRES[item])) {
    reasons.push('Benötigt ' + CULTURE_REQUIRES[item])
  }
  if (isDiseaseMode && DISEASE_REQUIRES[item] && !built.includes(DISEASE_REQUIRES[item])) {
    const req = DISEASE_REQUIRES[item]
    if (!reasons.includes('Benötigt ' + req)) reasons.push('Benötigt ' + req)
  }
  if (isCultureMode && item === 'Hafenlager') {
    if (!hasWaterAccess) reasons.push('Benötigt Fluss oder Küste')
  }
  if (isCultureMode && item === 'Palast') {
    if (culture < 30) reasons.push('Benötigt 30 Kultur')
    const existsInRealm = Object.values(allCities || {}).some(other =>
      other && other.c === city.c && (
        other.buildings?.includes('Palast') ||
        other.build === 'Palast' ||
        other.queue?.includes('Palast')
      )
    )
    if (existsInRealm && city.build !== 'Palast') {
      reasons.push('Einmal pro Reich')
    }
  }
  if (isCultureMode && CULTURE_MONUMENTS.has(item) && culture < 25) {
    reasons.push('Benötigt 25 Kultur')
  }
  if (kind === 'Weltwunder') {
    const otherCity = Object.values(allCities || {}).find(other =>
      other && other.c === city.c && other !== city &&
      (other.build === item || other.queue?.includes(item))
    )
    if (otherCity) {
      reasons.push('Im Bau in ' + (otherCity.name || 'anderer Stadt'))
    }
  }
  return reasons
}

export function resolveQuickBuildPlan({
  cityId,
  city,
  item,
  options = [],
  planLength = 0,
  isCultureMode = false,
}) {
  if (!city || !item) return {kind: 'blocked', actions: [], queueOnlyAction: null}
  if (city.build === item) return {kind: 'active', actions: [], queueOnlyAction: null}

  if (!city.build) {
    const produce = options.find(a => a.type === 'PRODUCE' && a.city === cityId && a.item === item)
    return produce
      ? {kind: 'produce', actions: [produce], queueOnlyAction: null}
      : {kind: 'blocked', actions: [], queueOnlyAction: null}
  }

  const queueIdx = (city.queue || []).indexOf(item)
  if (queueIdx >= 0) {
    const promote = options.find(a => a.type === 'PRIORITY' && a.city === cityId && a.index === queueIdx + 1)
    return promote
      ? {kind: 'promote', actions: [promote], queueOnlyAction: null}
      : {kind: 'blocked', actions: [], queueOnlyAction: null}
  }

  if (isCultureMode) {
    const queueAction = options.find(a => a.type === 'QUEUE' && a.city === cityId && a.item === item)
    if (queueAction) {
      if (planLength <= 6) {
        const newIndex = 1 + (city.queue?.length || 0)
        return {
          kind: 'switch',
          actions: [queueAction, {type: 'PRIORITY', city: cityId, index: newIndex}],
          queueOnlyAction: queueAction,
        }
      }
      if (planLength <= 7) {
        return {kind: 'queue', actions: [queueAction], queueOnlyAction: queueAction}
      }
    }
  }
  const directSwitch = options.find(a => a.type === 'PRODUCE' && a.city === cityId && a.item === item)
  if (directSwitch) {
    return {kind: 'switch', actions: [directSwitch], queueOnlyAction: null}
  }
  return {kind: 'blocked', actions: [], queueOnlyAction: null}
}
