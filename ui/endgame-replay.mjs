const METRIC_LABELS = {
  power: 'Macht',
  pop: 'Bevölkerung',
  culture: 'Kultur',
  science: 'Wissenschaft',
}

const TERRAIN_FILL = {
  Wasser: '#1d4d6e',
  Küste: '#2c6c8e',
  Aue: '#4e7c4d',
  Steppe: '#8b8853',
  Forst: '#2f5e3e',
  Hügel: '#7b6c55',
  Berg: '#5f6770',
  Gebirge: '#5f6770',
  Wüste: '#b29b6a',
  Sumpf: '#48604f',
  Salzpfanne: '#7e8682',
  Tundra: '#6f7e80',
}

const DEFAULT_COLORS = {
  A: '#ffe099',
  B: '#ff9284',
  C: '#79e0ff',
  D: '#a79eff',
  E: '#86c9bd',
  X: '#c8a878',
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function rulerTitleForScore(score, won, isDraw) {
  if (isDraw) return 'Archivar des Gleichgewichts'
  if (!won) {
    if (score >= 900) return 'Standhafter Feldherr'
    if (score >= 500) return 'Bedrängter Chronist'
    return 'Gefallener Regent'
  }
  if (score >= 2200) return 'Unsterblicher Gesetzgeber'
  if (score >= 1600) return 'Großer Erbauer der Antike'
  if (score >= 1100) return 'Weiser Herrscher'
  if (score >= 700) return 'Aufstrebender Souverän'
  return 'Hüter der Krone'
}

export function computeEndgameScore(timeline = [], civId = 'A', winner = null, victoryReason = null) {
  const frames = Array.isArray(timeline) ? timeline : []
  const last = frames[frames.length - 1]
  const stats = last?.civs?.[civId] || {
    pop: 0,
    cities: 0,
    territory: 0,
    power: 0,
    culture: 0,
    science: 0,
    gold: 0,
    wonders: 0,
  }
  const rounds = Math.max(1, Number(last?.round ?? 1))
  const isDraw = winner === 'Remis'
  const won = Boolean(winner && !isDraw && winner === civId)
  const base =
    (Number(stats.pop) || 0) * 30 +
    (Number(stats.cities) || 0) * 60 +
    (Number(stats.territory) || 0) * 8 +
    (Number(stats.culture) || 0) * 2 +
    (Number(stats.science) || 0) * 4 +
    (Number(stats.wonders) || 0) * 180 +
    Math.max(0, Number(stats.gold) || 0) * 1
  const winBonus = won ? Math.max(250, 900 - rounds * 5) : 0
  const score = Math.max(0, Math.round(base + winBonus))
  const title = rulerTitleForScore(score, won, isDraw)
  return {
    score,
    title,
    won,
    isDraw,
    rounds,
    victoryReason: victoryReason || (won ? 'Vorherrschaft' : isDraw ? 'Remis' : null),
    stats: {
      pop: Number(stats.pop) || 0,
      cities: Number(stats.cities) || 0,
      territory: Number(stats.territory) || 0,
      power: Number(stats.power) || 0,
      culture: Number(stats.culture) || 0,
      science: Number(stats.science) || 0,
      gold: Number(stats.gold) || 0,
      wonders: Number(stats.wonders) || 0,
    },
  }
}

export function buildSeriesFromTimeline(timeline = [], metric = 'power') {
  const frames = Array.isArray(timeline) ? timeline : []
  const key = Object.prototype.hasOwnProperty.call(METRIC_LABELS, metric) ? metric : 'power'
  const civIds = [...new Set(frames.flatMap(frame => Object.keys(frame?.civs || {})))].sort()
  return civIds.map(cid => ({
    civId: cid,
    points: frames.map(frame => ({
      round: Number(frame?.round ?? 1),
      value: Number(frame?.civs?.[cid]?.[key] ?? 0),
    })),
  }))
}

export function renderEndgameGraphSvg(timeline = [], metric = 'power', profiles = {}, colors = DEFAULT_COLORS) {
  const width = 520
  const height = 190
  const padL = 42
  const padR = 16
  const padT = 18
  const padB = 28
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const series = buildSeriesFromTimeline(timeline, metric)
  const label = METRIC_LABELS[metric] || METRIC_LABELS.power

  if (!timeline.length || !series.length) {
    return `<svg viewBox="0 0 ${width} ${height}" class="endgame-graph-svg" role="img" aria-label="${escapeXml(label)}">` +
      `<rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="#0d1824"/>` +
      `<text x="${width / 2}" y="${height / 2}" fill="#9eb2c6" font-size="13" text-anchor="middle">Keine Verlaufsdaten verfügbar</text>` +
      `</svg>`
  }

  const allRounds = timeline.map(f => Number(f.round ?? 1))
  const minR = Math.min(...allRounds)
  const maxR = Math.max(...allRounds, minR + 1)
  const maxVal = Math.max(1, ...series.flatMap(s => s.points.map(p => p.value)))

  const xOf = r => padL + ((r - minR) / (maxR - minR)) * plotW
  const yOf = v => padT + plotH - (Math.max(0, v) / maxVal) * plotH

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(frac => {
    const val = Math.round(maxVal * frac)
    const y = yOf(val).toFixed(1)
    return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#294058" stroke-width="1"/>` +
      `<text x="${padL - 6}" y="${Number(y) + 4}" fill="#9eb4c9" font-size="10" text-anchor="end">${val}</text>`
  }).join('')

  const polylines = series.map(item => {
    const stroke = colors?.[item.civId] || DEFAULT_COLORS[item.civId] || '#d9e3ee'
    const pts = item.points.map(p => `${xOf(p.round).toFixed(1)},${yOf(p.value).toFixed(1)}`).join(' ')
    const name = profiles?.[item.civId]?.name || item.civId
    const last = item.points[item.points.length - 1]
    return `<polyline fill="none" stroke="${escapeXml(stroke)}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${pts}">` +
      `<title>${escapeXml(name)}: ${last?.value ?? 0}</title></polyline>` +
      `<circle cx="${xOf(last.round).toFixed(1)}" cy="${yOf(last.value).toFixed(1)}" r="3.2" fill="${escapeXml(stroke)}"/>`
  }).join('')

  const legend = series.map((item, idx) => {
    const stroke = colors?.[item.civId] || DEFAULT_COLORS[item.civId] || '#d9e3ee'
    const name = profiles?.[item.civId]?.name || item.civId
    const lx = padL + idx * 110
    return `<rect x="${lx}" y="4" width="10" height="4" rx="2" fill="${escapeXml(stroke)}"/>` +
      `<text x="${lx + 14}" y="10" fill="#e6edf4" font-size="10">${escapeXml(name)}</text>`
  }).join('')

  return `<svg viewBox="0 0 ${width} ${height}" class="endgame-graph-svg" role="img" aria-label="Verlauf: ${escapeXml(label)}">` +
    `<rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="#0d1824"/>` +
    gridLines +
    polylines +
    legend +
    `<text x="${padL}" y="${height - 8}" fill="#9eb4c9" font-size="10">Runde ${minR}</text>` +
    `<text x="${width - padR}" y="${height - 8}" fill="#9eb4c9" font-size="10" text-anchor="end">Runde ${maxR}</text>` +
    `</svg>`
}

export function renderReplayMiniMap(canvas, historyData, frameIndex = 0, colors = DEFAULT_COLORS) {
  if (!canvas || typeof canvas.getContext !== 'function') return false
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  const width = canvas.width || 360
  const height = canvas.height || 210
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#0b1622'
  ctx.fillRect(0, 0, width, height)

  const timeline = historyData?.timeline || []
  const frame = timeline[Math.max(0, Math.min(timeline.length - 1, frameIndex))]
  const grid = historyData?.grid || {width: 9, height: 9}
  const cols = Math.max(1, Number(grid.width) || 9)
  const rows = Math.max(1, Number(grid.height) || 9)
  const tiles = historyData?.tiles || []
  if (!frame || !tiles.length) return false

  const pad = 10
  const cellW = (width - pad * 2) / (cols + 0.5)
  const cellH = (height - pad * 2) / rows
  const isHex = grid.layout === 'hex'

  for (let p = 0; p < tiles.length; p++) {
    const col = p % cols
    const row = Math.floor(p / cols)
    const ox = isHex && (row % 2 === 1) ? cellW * 0.5 : 0
    const x = pad + col * cellW + ox
    const y = pad + row * cellH
    const kind = tiles[p]
    ctx.fillStyle = TERRAIN_FILL[kind] || '#394f5f'
    ctx.fillRect(x, y, Math.ceil(cellW), Math.ceil(cellH))

    const owner = frame.owners?.[p]
    if (owner && (colors?.[owner] || DEFAULT_COLORS[owner])) {
      ctx.globalAlpha = 0.42
      ctx.fillStyle = colors?.[owner] || DEFAULT_COLORS[owner]
      ctx.fillRect(x, y, Math.ceil(cellW), Math.ceil(cellH))
      ctx.globalAlpha = 1
      ctx.strokeStyle = colors?.[owner] || DEFAULT_COLORS[owner]
      ctx.lineWidth = 0.8
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, cellW - 1), Math.max(1, cellH - 1))
    }
  }

  for (const city of (frame.cities || [])) {
    const col = city.p % cols
    const row = Math.floor(city.p / cols)
    const ox = isHex && (row % 2 === 1) ? cellW * 0.5 : 0
    const cx = pad + col * cellW + ox + cellW * 0.5
    const cy = pad + row * cellH + cellH * 0.5
    ctx.beginPath()
    ctx.arc(cx, cy, Math.max(2.6, Math.min(cellW, cellH) * 0.28), 0, Math.PI * 2)
    ctx.fillStyle = colors?.[city.c] || DEFAULT_COLORS[city.c] || '#ffffff'
    ctx.fill()
    ctx.strokeStyle = '#09131e'
    ctx.lineWidth = 1.1
    ctx.stroke()
  }
  return true
}
