export function requiresFirstResearch(round, live, faction, options) {
  return live && round === 1 && !faction?.goal && !faction?.tech?.length &&
    options.some(action => action.type === 'RESEARCH')
}

// The realm-specific advance occupies the top branch above riding.
const slots = {
  Bogen: [0, 1], Archiv: [0, 2], Gilde: [0, 3], Maurer: [0, 4],
  Reiterei: [1, 1], Optik: [1, 2], Belagerung: [1, 4], Signal: [2, 3],
}

const ancientSlots = {
  ...slots, Reiterei:[1,4], rad:[0,4], Maurer:[0,3], Belagerung:[1,3], Gilde:[0,0], Signal:[2,2],
  bronzeverarbeitung:[0,5], eisenverarbeitung:[1,5], bauwesen:[2,5],
  steinmetzkunst:[0,6], mathematik:[1,6], waehrung:[2,6],
  alphabet:[0,7], schrift:[1,7], philosophie:[2,7], republik:[3,7],
  gesetzgebung:[2,8], literatur:[2,9], keramik:[0,10], kartenanfertigung:[2,10],
  feierliche_bestattung:[0,11], mystik:[1,11], polytheismus:[2,11],
  ehrenkodex:[0,12], monarchie:[3,12],
}

export function researchLayout(catalog) {
  const positions = catalog.rad ? ancientSlots : slots
  const nodes = Object.keys(catalog).map(name => {
    const [col, row] = positions[name] ?? [1, 0]
    return {name, col, row}
  }).sort((a, b) => a.col - b.col || a.row - b.row)
  const edges = []
  for (const {name, col, row} of nodes) {
    for (const from of catalog[name][1]) {
      const source = nodes.find(n => n.name === from)
      const x = source.col * 370 + 260, y = source.row * 100 + 50
      const end = col * 370, target = row * 100 + 50
      // Cross intervening columns in the gutter between card rows.
      const offset = catalog[name][1].length > 1 ? (from === catalog[name][1][0] ? -8 : 8) : 0
      const lane = x + 24 + (row % 4) * 17
      const bypass = col-source.col > 1 ? ' V' + (y+50) + ' H' + (end-24) : ''
      const path = 'M' + x + ' ' + y + ' H' + lane + bypass + ' V' + (target+offset) +
        ' H' + (end - 4) + ' m-10 -6 l10 6 -10 6'
      edges.push({from, to: name, path})
    }
  }
  return {nodes, edges}
}

// Original line drawings in a 40-unit seal (kept for backwards compatibility & SVG emblems).
const glyphs = {
  Bogen: 'M6 6Q36 4 34 34ZM8 32L32 8M23 8H32V17M6 28L12 34',
  Archiv: 'M9 10Q9 5 14 5H31Q36 5 36 11H28M28 34H8Q4 34 4 28H23Q23 34 28 34V11Q28 5 31 5M9 10V28M14 14H23M14 20H23',
  Gilde: 'M20 5V34M11 34H29M5 10H35M10 10L4 23H16ZM30 10L24 23H36ZM4 23Q10 32 16 23M24 23Q30 32 36 23',
  Maurer: 'M4 35V9H10V15H17V9H23V15H30V9H36V35ZM15 35V27A5 5 0 0 1 25 27V35M4 23H10M30 23H36',
  Optik: 'M4 20Q20 0 36 20Q20 40 4 20ZM27 20A7 7 0 1 1 13 20A7 7 0 1 1 27 20M20 19V21',
  Signal: 'M12 35L16 21H24L28 35ZM12 21H28M20 17Q9 16 16 7L19 11L23 3Q31 16 20 17M6 7L10 11M34 7L30 11',
  Reiterei: 'M10 35Q10 26 21 21L11 24L6 19L16 10L15 5L22 9Q34 10 32 35ZM16 15H17M24 14Q33 22 17 30',
  Belagerung: 'M5 27H35M12 27L20 14L30 27M8 6L30 27M4 6H14M14 32A4 4 0 1 1 6 32A4 4 0 1 1 14 32M34 32A4 4 0 1 1 26 32A4 4 0 1 1 34 32',
  Wagenbau: 'M20 7A13 13 0 1 1 7 20A13 13 0 1 1 20 7M20 7V33M7 20H33M11 11L29 29M29 11L11 29M20 16A4 4 0 1 1 16 20A4 4 0 1 1 20 16',
  Reichsstraße: 'M6 35L17 6H23L34 35M20 9V14M20 19V24M20 29V35',
  Mechanik: 'M35 20A15 15 0 1 1 5 20A15 15 0 1 1 35 20M20 5V35M5 20H35M10 10L30 30M10 30L30 10',
  Schriftrollen: 'M6 10H34V32H6ZM6 6V36M34 6V36M12 16H28M12 21H28M12 26H21',
}

const wheelGlyph = 'M35 20A15 15 0 1 1 5 20A15 15 0 1 1 35 20M20 5V35M5 20H35M10 10L30 30M10 30L30 10'

export function techIcon(name) {
  return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="' + (glyphs[name] || wheelGlyph) + '"/></svg>'
}

// Painted technology illustrations in /assets/images/ with rich multi-tone SVG fallback.
const ancient = {
  bronzeverarbeitung: ['Bronzeverarbeitung', 'belagerung', 'Grundlage der Eisenverarbeitung'],
  steinmetzkunst: ['Steinmetzkunst', 'belagerung', 'Grundlage der Mathematik'],
  alphabet: ['Alphabet', 'schriftrollen', 'Grundlage der Schrift'],
  keramik: ['Keramik', 'gilde', '+1 Nahrung im Kornspeicher'],
  rad: ['Rad', 'wagenbau', 'Pferde sichtbar · +1 Arbeit für Streitwagen'],
  ehrenkodex: ['Ehrenkodex', 'bogen', '+1 Arbeit für Wachen'],
  feierliche_bestattung: ['Feierliche Bestattung', 'archiv', '+1 Kultur im Heiligtum'],
  eisenverarbeitung: ['Eisenverarbeitung', 'belagerung', 'Eisen sichtbar · +1 Arbeit für Wachen und Katapulte'],
  mathematik: ['Mathematik', 'optik', '+1 Wissen im Observatorium · +1 Arbeit für Katapulte'],
  bauwesen: ['Bauwesen', 'belagerung', '+2 Arbeit für Stadtmauern'],
  waehrung: ['Währung', 'gilde', '+1 Gold im Markt'],
  schrift: ['Schrift', 'schriftrollen', 'Grundlage von Recht und Literatur'],
  philosophie: ['Philosophie', 'archiv', 'Grundlage der Republik'],
  gesetzgebung: ['Gesetzgebung', 'archiv', '−1 Gebäudeunterhalt ab 6 Feldern Entfernung zur Hauptstadt'],
  literatur: ['Literatur', 'archiv', '+1 Wissen in Bibliotheken'],
  kartenanfertigung: ['Kartenanfertigung', 'optik', '+1 Hafengold · mit Optik Schutz vor Stürmen'],
  mystik: ['Mystik', 'schriftrollen', 'Grundlage des Polytheismus'],
  polytheismus: ['Polytheismus', 'archiv', '+1 Kultur im Tempel'],
  republik: ['Republik', 'gilde', 'Staatslehre · kein Regierungswechsel'],
  monarchie: ['Monarchie', 'wagenbau', 'Staatslehre · kein Regierungswechsel'],
}

export const techLabel = id => ancient[id]?.[0] ?? id

export const TECH_IMAGES = Object.freeze({
  ...Object.fromEntries(Object.keys(ancient).map(id =>
    [id, '/assets/images/tech-' + id + '.webp'])),
  Bogen: '/assets/images/tech-bogen.webp',
  Archiv: '/assets/images/tech-archiv.webp',
  Gilde: '/assets/images/tech-gilde.webp',
  Maurer: '/assets/images/israel-bauarbeiter.webp',
  Wagenbau: '/assets/images/tech-wagenbau.webp',
  Reichsstraße: '/assets/images/tech-reichsstrasse.webp',
  Mechanik: '/assets/images/china-han-pionier.webp',
  Schriftrollen: '/assets/images/tech-schriftrollen.webp',
  Kalenderkunde: '/assets/images/maya/kalenderkunde.webp',
  Reiterei: '/assets/images/tech-reiterei.webp',
  Optik: '/assets/images/tech-optik.webp',
  Belagerung: '/assets/images/tech-belagerung.webp',
  Signal: '/assets/images/tech-signal.webp',
})

const TECH_THEMES = Object.freeze({
  Bogen: ['#3a2614', '#8f5928', '#ffd98a', 'Kompositbogen & Pfeilköcher für frühe Fernkämpfer.'],
  Archiv: ['#1b2d3b', '#3f6a82', '#f7e4b2', 'Schriftarchive bündeln Verwaltung, Recht, Heilkunst und Gelehrsamkeit.'],
  Gilde: ['#3b2a10', '#966c22', '#ffe799', 'Kaufmannsgilden stärken Münzwesen, Märkte und Fernhandel.'],
  Maurer: ['#362d26', '#7a6855', '#efe1c6', 'Steinmetzkunst für Mauern, Wasserbauten und monumentale Weltwunder.'],
  Wagenbau: ['#3d2912', '#b07a2e', '#ffea9f', 'Ägyptische Streitwagen- und Nil-Ingenieurskunst.'],
  Reichsstraße: ['#3c1b22', '#8f3042', '#ffd59e', 'Achämenidische Königsstraßen, Satrapien und Elitegarde.'],
  Mechanik: ['#163332', '#2f7570', '#c8f5e8', 'Han-Feinmechanik für Repetierarmbrüste und Akademien.'],
  Kalenderkunde: ['#12363b', '#347463', '#ffe4a0', 'In Palenque verbinden die Maya die Beobachtung der Sterne mit dem Rhythmus von Aussaat und Ernte.'],
  Schriftrollen: ['#24224a', '#524b9e', '#efe6ff', 'Judäische Schriftgelehrsamkeit, Lehrhäuser und Schleuderkunst.'],
  Reiterei: ['#382015', '#87492a', '#ffd4a6', 'Ausgebildete Schlachtrösser für schnelle Vorstöße und Kuriere.'],
  Optik: ['#133346', '#2b7799', '#bfefff', 'Linsen, Leuchtfeuer und Küstennavigation für Seehandel und Aufklärung.'],
  Belagerung: ['#2e211b', '#6e4733', '#f2caa0', 'Torsionsgeschütze und Rammböcke gegen befestigte Städte.'],
  Signal: ['#2e160c', '#b84b18', '#fff0a6', 'Reichsweite Feuer-Signalkette — der Triumph der antiken Wissenschaft.'],
})

export function techIllustrationSvg(name) {
  const [bgDark, bgMid, accent] = TECH_THEMES[name] || ['#2a2318', '#6e5839', '#ffe099']
  const glyph = glyphs[name] || wheelGlyph
  const safe = String(name || 'Technologie').replace(/[<>&"']/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="${safe}">`
    + `<defs>`
    + `<radialGradient id="rg" cx="46%" cy="36%" r="66%">`
    + `<stop offset="0%" stop-color="${bgMid}"/><stop offset="100%" stop-color="${bgDark}"/>`
    + `</radialGradient>`
    + `<linearGradient id="rim" x1="0%" y1="0%" x2="100%" y2="100%">`
    + `<stop offset="0%" stop-color="#f6dc9c"/><stop offset="50%" stop-color="#b58942"/><stop offset="100%" stop-color="#6e4f20"/>`
    + `</linearGradient>`
    + `</defs>`
    + `<rect x="3" y="3" width="114" height="114" rx="14" fill="url(#rg)" stroke="url(#rim)" stroke-width="5"/>`
    + `<circle cx="60" cy="60" r="44" fill="none" stroke="${accent}" stroke-opacity="0.32" stroke-width="1.8" stroke-dasharray="5 3"/>`
    + `<g transform="translate(22 22) scale(1.9)" fill="none" stroke="${accent}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="${glyph}"/>`
    + `</g>`
    + `</svg>`
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
}

export function setTechArtwork(img, artwork) {
  const sources = [...new Set([artwork.src, artwork.alternate, artwork.fallback].filter(Boolean))]
  function next() {
    const src = sources.shift()
    img.onerror = sources.length ? next : null
    img.src = src
  }
  next()
}

export function techArtwork(name) {
  const fallback = techIllustrationSvg(name)
  const image = TECH_IMAGES[name] || null
  const flavor = TECH_THEMES[name]?.[3] || 'Antike Wissensstufe deines Reiches.'
  return {
    src: image || fallback,
    alternate: ancient[name] ? '/assets/images/tech-' + ancient[name][1] + '.webp' : null,
    image,
    fallback,
    flavor,
  }
}

/**
 * Deterministic topological path of unresearched prerequisites ending at `target`.
 * Mirrors `engine.game.plan_research_path` bit-for-bit.
 */
export function planResearchPath(catalog, researched = [], currentGoal = null, target = null) {
  if (!catalog || !target || !catalog[target]) return []
  const known = new Set(researched || [])
  if (known.has(target)) return []
  const visited = new Set(known)
  const order = []

  function visit(node) {
    if (visited.has(node) || !catalog[node]) return
    visited.add(node)
    for (const dep of catalog[node][1] || []) {
      visit(dep)
    }
    order.push(node)
  }

  visit(target)
  if (currentGoal && order.includes(currentGoal)) {
    const goalDeps = catalog[currentGoal]?.[1] || []
    if (goalDeps.every(d => known.has(d))) {
      return [currentGoal, ...order.filter(t => t !== currentGoal)]
    }
  }
  return order
}

export function activeResearchChain(faction, catalog = {}) {
  const researched = new Set(faction?.tech || [])
  const raw = [
    ...(faction?.goal ? [faction.goal] : []),
    ...(Array.isArray(faction?.research_queue) ? faction.research_queue : []),
  ]
  const seen = new Set()
  const chain = []
  for (const tech of raw) {
    if (tech && catalog[tech] && !researched.has(tech) && !seen.has(tech)) {
      seen.add(tech)
      chain.push(tech)
    }
  }
  const target = (faction?.research_target && chain.includes(faction.research_target))
    ? faction.research_target
    : (chain.length > 1 ? chain[chain.length - 1] : chain[0] || null)
  return {
    goal: chain[0] || null,
    queue: chain.slice(1),
    chain,
    target,
  }
}

/**
 * Builds the deterministic `RESEARCH_TARGET` action when removing a step from the queue
 * (also dropping any later queued techs that transitively depend on `removeTech`).
 */
export function removeQueuedTechAction(chain, removeTech, catalog = {}) {
  if (!Array.isArray(chain) || chain.length <= 1 || !removeTech) {
    return {type: 'RESEARCH_TARGET', tech: null}
  }
  const dependsOn = (node, target, memo = new Set()) => {
    if (node === target) return true
    if (memo.has(node) || !catalog[node]) return false
    memo.add(node)
    return (catalog[node][1] || []).some(dep => dependsOn(dep, target, memo))
  }
  const surviving = chain.filter((t, idx) => idx === 0 || !dependsOn(t, removeTech))
  if (surviving.length <= 1) {
    return {type: 'RESEARCH_TARGET', tech: null}
  }
  return {type: 'RESEARCH_TARGET', tech: surviving[surviving.length - 1]}
}

export function techStatus(name, catalog, researched = [], goal = null, queue = []) {
  if ((researched || []).includes(name)) return 'Erforscht'
  if (goal === name) return 'In Forschung'
  if ((queue || []).includes(name)) return 'In Warteschlange'
  const needs = catalog?.[name]?.[1] || []
  const missing = needs.filter(n => !(researched || []).includes(n))
  return missing.length ? 'Gesperrt' : 'Verfügbar'
}

const PASSIVE_TECH_BONUSES = Object.freeze({
  Archiv: [{category: 'Wirtschaft & Wissen', label: '+2 Wissen je Stadt', detail: 'Erhöht den Grund-Wissensertrag jeder eigenen Stadt dauerhaft um +2/Runde.'}],
  Gilde: [{category: 'Wirtschaft & Handel', label: '+2 Gold je Stadt', detail: 'Erhöht den Grund-Goldertrag jeder eigenen Stadt dauerhaft um +2/Runde.'}],
  Optik: [{category: 'Seehandel & Küste', label: '+2 Gold an Küsten', detail: 'Jede eigene Stadt mit Meer im Stadtgebiet erwirtschaftet zusätzlich +2 Gold/Runde.'}],
  Signal: [{category: 'Siegbedingung', label: 'Forschungssieg', detail: 'Bei aktivem Forschungssieg gewinnt die erste vollendete Signalkette sofort.'}],
})

const REALM_HEALTH_NOTES = Object.freeze({
  Nilometer: 'Seuchen-Variante (Ägypten): Nilometer-Nothilfe kostet 4 Nahrung statt des Bauzugs.',
  Satrapenpalast: 'Seuchen-Variante (Persien): Nachbarschaftshilfe kostet nur 1 Gold statt 3 Gold.',
  Akademie: 'Seuchen-Variante (China): Vorsorge kostet nur 2 Gold statt 4 Gold (−1 Wissen im Zug).',
  Lehrhaus: 'Seuchen-Variante (Israel): Nothilfe kostet 1 Gold statt des Bauzugs.',
})

export function describeTechDetails(name, {
  catalog = {},
  researched = [],
  goal = null,
  queue = [],
  units = {},
  buildings = {},
  wonders = {},
  unitEffects = {},
  buildingEffects = {},
  wonderEffects = {},
  scienceStock = 0,
  sciencePerTurn = 0,
} = {}) {
  if (!name || !catalog[name]) return null
  const [cost, needs] = catalog[name]
  const status = techStatus(name, catalog, researched, goal, queue)
  const artwork = techArtwork(name)
  const chain = [goal, ...(queue || [])].filter(Boolean)
  const stepIndex = chain.indexOf(name)

  const prerequisites = (needs || []).map(dep => ({
    name: dep,
    met: researched.includes(dep),
  }))
  const followUps = Object.keys(catalog).filter(other =>
    (catalog[other]?.[1] || []).includes(name)
  )

  const effects = [...(PASSIVE_TECH_BONUSES[name] || [])]
  if (ancient[name]) effects.push({category: 'Antike', label: ancient[name][2], detail: ancient[name][2]})

  for (const [uName, uDef] of Object.entries(units || {})) {
    if (uDef?.[4] !== name) continue
    const stats = `${uDef[0]} Arbeit · ${uDef[2]} Schaden · RW ${uDef[3]}`
    const desc = unitEffects?.[uName] ? `${unitEffects[uName]} (${stats})` : stats
    effects.push({category: 'Einheit', label: uName, detail: desc})
  }

  for (const [bName, bDef] of Object.entries(buildings || {})) {
    if (bDef?.[2] !== name) continue
    const baseEffect = buildingEffects?.[bName] || `${bDef[0]} Arbeit`
    const healthNote = REALM_HEALTH_NOTES[bName] ? ` · ${REALM_HEALTH_NOTES[bName]}` : ''
    effects.push({category: 'Gebäude', label: bName, detail: `${bDef[0]} Arbeit — ${baseEffect}${healthNote}`})
  }

  for (const [wName, wDef] of Object.entries(wonders || {})) {
    if (wDef?.[2] !== name) continue
    const wEffect = wonderEffects?.[wName] || `${wDef[0]} Arbeit`
    effects.push({category: 'Weltwunder', label: wName, detail: `${wDef[0]} Arbeit — ${wEffect}`})
  }

  const path = planResearchPath(catalog, researched, goal, name)
  const pathTotalCost = path.reduce((sum, t) => sum + (catalog[t]?.[0] || 0), 0)
  const remainingForSingle = goal === name ? Math.max(0, cost - scienceStock) : cost
  const estimatedTurns = sciencePerTurn > 0
    ? Math.max(1, Math.ceil(remainingForSingle / sciencePerTurn))
    : null
  const pathEstimatedTurns = (path.length > 0 && sciencePerTurn > 0)
    ? Math.max(1, Math.ceil(Math.max(0, pathTotalCost - (path[0] === goal ? scienceStock : 0)) / sciencePerTurn))
    : null

  return {
    name,
    cost,
    status,
    artwork,
    prerequisites,
    followUps,
    effects,
    queuePosition: stepIndex >= 0 ? stepIndex + 1 : null,
    queueLength: chain.length,
    isFinalTarget: chain.length > 1 && chain[chain.length - 1] === name,
    path,
    pathTotalCost,
    estimatedTurns,
    pathEstimatedTurns,
  }
}
