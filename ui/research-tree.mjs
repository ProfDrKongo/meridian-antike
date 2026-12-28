export function requiresFirstResearch(round, live, faction, options) {
  return live && round === 1 && !faction?.goal && !faction?.tech?.length &&
    options.some(action => action.type === 'RESEARCH')
}

// The realm-specific advance occupies the top branch above riding.
const slots = {
  Bogen: [0,1], Archiv: [0,2], Gilde: [0,3], Maurer: [0,4],
  Reiterei: [1,1], Optik: [1,2], Belagerung: [1,4], Signal: [2,3],
}

export function researchLayout(catalog) {
  const nodes = Object.keys(catalog).map(name => {
    const [col, row] = slots[name] ?? [1,0]
    return {name, col, row}
  }).sort((a,b) => a.col - b.col || a.row - b.row)
  const edges = []
  for (const {name, col, row} of nodes) {
    for (const from of catalog[name][1]) {
      const source = nodes.find(n => n.name === from)
      const x = source.col * 370 + 260, y = source.row * 100 + 50
      const end = col * 370, target = row * 100 + 50
      const path = 'M' + x + ' ' + y + ' H' + (x+50) + ' V' + target +
        ' H' + (end-4) + ' m-10 -6 l10 6 -10 6'
      edges.push({from, to: name, path})
    }
  }
  return {nodes, edges}
}

// Original line drawings in a 40-unit seal.
const glyphs = {
  Bogen: 'M6 6Q36 4 34 34ZM8 32L32 8M23 8H32V17M6 28L12 34',
  Archiv: 'M9 10Q9 5 14 5H31Q36 5 36 11H28M28 34H8Q4 34 4 28H23Q23 34 28 34V11Q28 5 31 5M9 10V28M14 14H23M14 20H23',
  Gilde: 'M20 5V34M11 34H29M5 10H35M10 10L4 23H16ZM30 10L24 23H36ZM4 23Q10 32 16 23M24 23Q30 32 36 23',
  Maurer: 'M4 35V9H10V15H17V9H23V15H30V9H36V35ZM15 35V27A5 5 0 0 1 25 27V35M4 23H10M30 23H36',
  Optik: 'M4 20Q20 0 36 20Q20 40 4 20ZM27 20A7 7 0 1 1 13 20A7 7 0 1 1 27 20M20 19V21',
  Signal: 'M12 35L16 21H24L28 35ZM12 21H28M20 17Q9 16 16 7L19 11L23 3Q31 16 20 17M6 7L10 11M34 7L30 11',
  Reiterei: 'M10 35Q10 26 21 21L11 24L6 19L16 10L15 5L22 9Q34 10 32 35ZM16 15H17M24 14Q33 22 17 30',
  Belagerung: 'M5 27H35M12 27L20 14L30 27M8 6L30 27M4 6H14M14 32A4 4 0 1 1 6 32A4 4 0 1 1 14 32M34 32A4 4 0 1 1 26 32A4 4 0 1 1 34 32',
  Reichsstraße: 'M6 35L17 6H23L34 35M20 9V14M20 19V24M20 29V35',
  Schriftrollen: 'M6 10H34V32H6ZM6 6V36M34 6V36M12 16H28M12 21H28M12 26H21',
}
export function techIcon(name) {
  const wheel = 'M35 20A15 15 0 1 1 5 20A15 15 0 1 1 35 20M20 5V35M5 20H35M10 10L30 30M10 30L30 10'
  return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="' + (glyphs[name] || wheel) + '"/></svg>'
}
