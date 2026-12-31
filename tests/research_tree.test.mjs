import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {
  TECH_IMAGES, setTechArtwork,
  activeResearchChain,
  describeTechDetails,
  planResearchPath,
  removeQueuedTechAction,
  requiresFirstResearch,
  researchLayout,
  techArtwork,
  techStatus,
} from '../ui/research-tree.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function makeCatalog(unique = 'Wagenbau') {
  return {
    Bogen: [12, []],
    Archiv: [16, []],
    Maurer: [30, []],
    Gilde: [18, []],
    [unique]: [12, ['Bogen']],
    Reiterei: [18, ['Bogen']],
    Belagerung: [34, ['Maurer']],
    Optik: [26, ['Archiv', 'Bogen']],
    Signal: [85, ['Optik', 'Gilde']],
  }
}

test('Nur eine aktive erste Forschungswahl sperrt den menschlichen Live-Zug', () => {
  const options = [{type: 'RESEARCH', tech: 'Bogen'}]
  const start = {tech: [], goal: null}
  assert.equal(requiresFirstResearch(1, true, start, options), true)
  assert.equal(requiresFirstResearch(1, true, {...start, goal: 'Bogen'}, options), false)
  assert.equal(requiresFirstResearch(1, true, {...start, tech: ['Archiv']}, options), false)
  assert.equal(requiresFirstResearch(1, false, start, options), false)
  assert.equal(requiresFirstResearch(2, true, start, options), false)
  assert.equal(requiresFirstResearch(1, true, start, []), false)
})

test('Alle vier Reiche haben einen eigenen Zweig und vollständige Pfeile', () => {
  for (const unique of ['Wagenbau', 'Reichsstraße', 'Mechanik', 'Schriftrollen']) {
    const catalog = makeCatalog(unique)
    const {nodes, edges} = researchLayout(catalog)
    assert.equal(new Set(nodes.map(n => [n.col, n.row].join())).size, 9)
    for (const node of nodes) {
      const incoming = edges.filter(e => e.to === node.name)
      assert.deepEqual(incoming.map(e => e.from), catalog[node.name][1])
      assert.ok(incoming.every(e => nodes.find(n => n.name === e.from).col < node.col))
    }
  }
})

test('Every technology has an existing artwork file on disk and a valid SVG fallback', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'images', 'manifest.json'), 'utf8'))
  const allTechs = [
    'Bogen', 'Archiv', 'Gilde', 'Maurer', 'Wagenbau', 'Reichsstraße',
    'Mechanik', 'Schriftrollen', 'Reiterei', 'Optik', 'Belagerung', 'Signal',
  ]
  for (const name of allTechs) {
    const art = techArtwork(name)
    assert.ok(TECH_IMAGES[name], `expected image mapping for ${name}`)
    assert.ok(TECH_IMAGES[name].endsWith('.webp'), `expected .webp tech artwork for ${name}: ${TECH_IMAGES[name]}`)
    const fileName = path.basename(TECH_IMAGES[name])
    const key = fileName.replace(/\.webp$/, '')
    assert.equal(manifest.images?.[key]?.file, fileName, `manifest.images.${key} missing for ${name}`)
    const diskPath = path.join(root, TECH_IMAGES[name].slice(1))
    assert.ok(fs.existsSync(diskPath), `missing tech artwork on disk: ${diskPath}`)
    assert.ok(art.fallback.startsWith('data:image/svg+xml;utf8,'))
    assert.ok(art.flavor.length > 10)
  }
  const unknown = techArtwork('UnbekannteTech')
  assert.ok(unknown.src.startsWith('data:image/svg+xml;utf8,'))
})

test('planResearchPath computes deterministic topological chains and preserves compatible current goal', () => {
  const catalog = makeCatalog('Wagenbau')
  assert.deepEqual(planResearchPath(catalog, [], null, 'Optik'), ['Archiv', 'Bogen', 'Optik'])
  assert.deepEqual(planResearchPath(catalog, ['Bogen'], null, 'Optik'), ['Archiv', 'Optik'])
  // Preserves Bogen first when Bogen is already in progress
  assert.deepEqual(planResearchPath(catalog, [], 'Bogen', 'Optik'), ['Bogen', 'Archiv', 'Optik'])
  // Full end-game Signal path in topological order
  const signalChain = planResearchPath(catalog, [], null, 'Signal')
  assert.deepEqual(signalChain, ['Archiv', 'Bogen', 'Optik', 'Gilde', 'Signal'])

  // Removing Bogen drops dependent Optik & Signal, leaving Archiv -> Gilde
  assert.deepEqual(
    removeQueuedTechAction(signalChain, 'Bogen', catalog),
    {type: 'RESEARCH_TARGET', tech: 'Gilde'}
  )
  // Removing Optik from ['Archiv', 'Optik'] clears queue (leaving Archiv as goal)
  assert.deepEqual(
    removeQueuedTechAction(['Archiv', 'Optik'], 'Optik', catalog),
    {type: 'RESEARCH_TARGET', tech: null}
  )
})

test('describeTechDetails reports all 5 statuses, prerequisites, follow-ups, and concrete effects', () => {
  const catalog = makeCatalog('Wagenbau')
  const faction = {
    tech: ['Bogen'],
    goal: 'Archiv',
    research_queue: ['Optik'],
    research_target: 'Optik',
    science: 6,
  }
  const chainInfo = activeResearchChain(faction, catalog)
  assert.deepEqual(chainInfo.chain, ['Archiv', 'Optik'])

  assert.equal(techStatus('Bogen', catalog, faction.tech, chainInfo.goal, chainInfo.queue), 'Erforscht')
  assert.equal(techStatus('Archiv', catalog, faction.tech, chainInfo.goal, chainInfo.queue), 'In Forschung')
  assert.equal(techStatus('Optik', catalog, faction.tech, chainInfo.goal, chainInfo.queue), 'In Warteschlange')
  assert.equal(techStatus('Maurer', catalog, faction.tech, chainInfo.goal, chainInfo.queue), 'Verfügbar')
  assert.equal(techStatus('Signal', catalog, faction.tech, chainInfo.goal, chainInfo.queue), 'Gesperrt')

  const optikInfo = describeTechDetails('Optik', {
    catalog,
    researched: faction.tech,
    goal: chainInfo.goal,
    queue: chainInfo.queue,
    units: {'Nil-Bote': [8, 2, 2, 1, 'Optik']},
    buildings: {Hafenlager: [29, 0, 'Optik']},
    wonders: {'Großer Leuchtturm': [38, 10, 'Optik']},
    unitEffects: {'Nil-Bote': 'Ägyptens Späher'},
    buildingEffects: {Hafenlager: '+3 Gold, +2 Nahrung'},
    wonderEffects: {'Großer Leuchtturm': '+1 Gold global'},
    scienceStock: 6,
    sciencePerTurn: 4,
  })
  assert.equal(optikInfo.status, 'In Warteschlange')
  assert.equal(optikInfo.isFinalTarget, true)
  assert.deepEqual(optikInfo.prerequisites, [{name: 'Archiv', met: false}, {name: 'Bogen', met: true}])
  assert.deepEqual(optikInfo.followUps, ['Signal'])
  assert.ok(optikInfo.effects.some(e => e.label.includes('+2 Gold an Küsten')))
  assert.ok(optikInfo.effects.some(e => e.category === 'Einheit' && e.label === 'Nil-Bote'))
  assert.ok(optikInfo.effects.some(e => e.category === 'Gebäude' && e.label === 'Hafenlager'))
  assert.ok(optikInfo.effects.some(e => e.category === 'Weltwunder' && e.label === 'Großer Leuchtturm'))
})

test('Science menu and F6 council CSS preserve aspect ratio, queue path styling, and laptop height breakpoints', () => {
  const styleCss = fs.readFileSync(path.join(root, 'ui', 'style.css'), 'utf8')
  const councilCss = fs.readFileSync(path.join(root, 'ui', 'advisor-council.css'), 'utf8')
  assert.match(styleCss, /\.tech-art\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1[^}]*object-fit:\s*cover/)
  assert.match(styleCss, /\.science-detail-art\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1[^}]*object-fit:\s*cover/)
  assert.match(styleCss, /\.tech-tree\s+\.queued-path\s*\{[^}]*stroke-dasharray:/)
  assert.match(styleCss, /@media\s*\(max-height:\s*820px\)/)
  assert.match(councilCss, /@media\s*\(max-height:\s*820px\)/)
  assert.match(councilCss, /scrollbar-width:\s*thin/)
  assert.match(styleCss, /\.tech-card-main:focus-visible\s*\{[^}]*outline:/)
  assert.match(styleCss, /\.tech-info-btn:focus-visible\s*\{[^}]*outline:/)
  assert.match(styleCss, /\.science-detail-flavor\s*\{[^}]*overflow-wrap:\s*anywhere/)
  assert.match(styleCss, /\.science-detail-effects\s+li\s*\{[^}]*overflow-wrap:\s*anywhere/)
  assert.match(councilCss, /\.council\s+\.science-shell\s*\{[^}]*overflow-y:\s*auto/)
})

test('Antike – alle Reiche haben freie Kartenplätze, gerichtete Pfeile und lokale Bilder', () => {
  const branch = {
    bronzeverarbeitung: [1, []],
    steinmetzkunst: [1, []],
    alphabet: [1, []],
    keramik: [1, []],
    rad: [1, []],
    ehrenkodex: [1, []],
    feierliche_bestattung: [1, []],
    eisenverarbeitung: [1, ["bronzeverarbeitung"]],
    mathematik: [1, ["steinmetzkunst"]],
    bauwesen: [1, ["eisenverarbeitung","mathematik"]],
    waehrung: [1, ["mathematik"]],
    schrift: [1, ["alphabet"]],
    philosophie: [1, ["schrift"]],
    gesetzgebung: [1, ["schrift"]],
    literatur: [1, ["schrift"]],
    kartenanfertigung: [1, ["schrift","keramik"]],
    mystik: [1, ["feierliche_bestattung"]],
    polytheismus: [1, ["mystik"]],
    republik: [1, ["philosophie","gesetzgebung"]],
    monarchie: [1, ["ehrenkodex","polytheismus"]],
    Reiterei: [18, ['rad']],
  }
  const {images} = JSON.parse(fs.readFileSync(path.join(root, 'assets/images/manifest.json'), 'utf8'))
  for (const id of Object.keys(branch).filter(key => key !== 'Reiterei')) {
    const art = techArtwork(id)
    const entry = images['tech-' + id]
    assert.equal(entry.file, 'tech-' + id + '.webp')
    const img = {}
    setTechArtwork(img, art)
    assert.equal(img.src, '/assets/images/' + entry.file)
    img.onerror()
    assert.equal(img.src, entry.fallback)
    assert.ok(fs.existsSync(path.join(root, img.src)))
    img.onerror()
    assert.match(img.src, /^data:image\/svg/)
    assert.equal(img.onerror, null)
  }
  for (const unique of ['Wagenbau', 'Reichsstraße', 'Mechanik', 'Schriftrollen', 'Kalenderkunde']) {
    const catalog = {...makeCatalog(unique), ...branch}
    const {nodes, edges} = researchLayout(catalog)
    assert.equal(nodes.length, 29)
    assert.equal(new Set(nodes.map(n => [n.col,n.row].join())).size, nodes.length)
    for (const {name, col} of nodes) {
      const incoming = edges.filter(e => e.to === name)
      assert.deepEqual(incoming.map(e => e.from), catalog[name][1])
      assert.ok(incoming.every(e => nodes.find(n => n.name === e.from).col < col))
      const src = techArtwork(name).src
      assert.ok(src.endsWith('.webp') && fs.existsSync(path.join(root, src)), name)
    }
  }
})
