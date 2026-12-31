// Civ-3-inspired compact 2D city banner rendered on the overlay canvas
// on top of all units so garrisons and neighbors never obscure city info.

import {DISEASE_NAMES, diseaseState} from './seuchen.mjs?v=seuchen3'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

function roundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rad)
    return
  }
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.arcTo(x + w, y, x + w, y + rad, rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad)
  ctx.lineTo(x + rad, y + h)
  ctx.arcTo(x, y + h, x, y + h - rad, rad)
  ctx.lineTo(x, y + rad)
  ctx.arcTo(x, y, x + rad, y, rad)
  ctx.closePath()
}

function roundedLeftRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.arcTo(x, y + h, x, y + h - rad, rad)
  ctx.lineTo(x, y + rad)
  ctx.arcTo(x, y, x + rad, y, rad)
  ctx.closePath()
}

function roundedRightRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w - rad, y)
  ctx.arcTo(x + w, y, x + w, y + rad, rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad)
  ctx.lineTo(x, y + h)
  ctx.closePath()
}

// Only public map attributes, never foreign production or food stockpiles.
export function visibleCityFields(view, ref) {
  const stats = view.visibleCityStats?.[ref]
  return {pop: stats?.pop, stage: stats?.stage}
}

export function formatCityBanner(piece, {showCulture = false, town = null} = {}) {
  const population = Number(piece?.pop)
  const popText = Number.isSafeInteger(population) && population > 0 ? String(population) : '?'
  const isCapital = Boolean(piece?.capital)
  const prefix = piece?.golden ? '☀ ' : piece?.festival ? '✦ ' : ''
  const nameText = prefix + (piece?.name || 'Stadt')

  let rightTop = ''
  const culture = town?.culture ?? piece?.culture
  if (showCulture && culture != null) {
    rightTop = '♜ ' + culture + (town ? ' (+' + town.rate + ')' : '')
  } else if (piece?.growthTurns != null && Number.isFinite(piece.growthTurns)) {
    rightTop = piece.growthTurns > 0 ? String(piece.growthTurns) + 'R' : '—'
  }

  const isOwn = piece?.isOwn !== false && 'build' in (piece || {})
  const health = isOwn && diseaseState(piece)
  let alert = null
  if (health && DISEASE_NAMES[health.focus]) {
    const name = DISEASE_NAMES[health.focus]
    const risk = health.risk?.[health.focus] ?? 0
    if (health.phase === 'crisis') alert = {label: '⚠ ' + name + ' · Ausbruch', crisis: true}
    else if (health.phase === 'warning') alert = {label: '⚠ ' + name + ' ' + risk + '/100', crisis: false}
  }
  let prodText = '–'
  let prodIdle = true
  if (isOwn) {
    if (piece.build) {
      prodIdle = false
      const suffix = piece.buildTurns != null && Number.isFinite(piece.buildTurns)
        ? ' · ' + piece.buildTurns
        : ''
      prodText = piece.build + suffix
    } else {
      prodText = 'Produktion offen'
      prodIdle = true
    }
  }

  return {
    alert,
    popText,
    isCapital,
    nameText,
    rightTop,
    prodText,
    prodIdle,
    isGolden: Boolean(piece?.golden),
    isCultureMode: Boolean(showCulture && culture != null),
  }
}

export function drawCityBanner(ctx, {
  x,
  y,
  scale = 46,
  color = '#d9b56c',
  piece,
  showCulture = false,
  town = null,
  ready = false,
  canvasWidth = 0,
  canvasHeight = 0,
}) {
  const info = formatCityBanner(piece, {showCulture, town})
  const s = clamp(scale / 46, 0.82, 1.12)
  const namePx = Math.round(12 * s)
  const subPx = Math.round(10 * s)
  const popPx = Math.round(13 * s)
  const h = Math.round(33 * s)
  const halfH = Math.round(16 * s)
  const hpH = 3
  const rad = 4
  const padX = Math.round(7 * s)
  const badgeW = Math.round(24 * s)

  ctx.save()
  ctx.font = `bold ${namePx}px Georgia, serif`
  const nameW = ctx.measureText(info.nameText).width
  ctx.font = `bold ${subPx}px system-ui, -apple-system, sans-serif`
  const rightTopW = info.rightTop ? ctx.measureText(info.rightTop).width + Math.round(8 * s) : 0
  const prodW = ctx.measureText(info.prodText).width
  const plateW = Math.ceil(Math.max(74 * s, nameW + rightTopW + padX * 2, prodW + padX * 2))
  const totalW = badgeW + plateW

  let left = Math.round(x - totalW / 2)
  let top = Math.round(y - h / 2)
  if (canvasWidth > 0) left = clamp(left, 6, Math.max(6, canvasWidth - totalW - 6))
  if (canvasHeight > 0) top = clamp(top, 6, Math.max(6, canvasHeight - h - 6))

  // Soft drop shadow for clean separation against any terrain or neighboring unit.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)'
  roundedRect(ctx, left + 1, top + 2, totalW, h, rad)
  ctx.fill()

  // Left population badge in civilization color.
  ctx.fillStyle = color
  roundedLeftRect(ctx, left, top, badgeW, h, rad)
  ctx.fill()
  // Subtle top bevel highlight on badge.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
  roundedLeftRect(ctx, left, top, badgeW, Math.round(h * 0.42), rad)
  ctx.fill()

  // Right two-line semi-transparent dark brown / anthracite plate.
  ctx.fillStyle = 'rgba(29, 22, 17, 0.90)'
  roundedRightRect(ctx, left + badgeW, top, plateW, h, rad)
  ctx.fill()

  // Subtle horizontal divider between name row and production row.
  ctx.fillStyle = 'rgba(222, 198, 152, 0.20)'
  ctx.fillRect(left + badgeW + 4, top + halfH, plateW - 8, 1)

  // Integrated HP bar along the bottom edge of the right plate.
  const hpRatio = clamp((Number(piece?.hp) || 0) / Math.max(1, Number(piece?.maxHp) || 1), 0, 1)
  const barW = plateW - 2
  ctx.fillStyle = 'rgba(10, 8, 6, 0.85)'
  ctx.fillRect(left + badgeW + 1, top + h - hpH - 1, barW, hpH)
  ctx.fillStyle = hpRatio < 0.4 ? '#ff7d52' : color
  ctx.fillRect(left + badgeW + 1, top + h - hpH - 1, Math.round(barW * hpRatio), hpH)

  // Outer light frame & vertical divider separating badge from plate.
  ctx.strokeStyle = info.isGolden ? '#ffcd56' : 'rgba(226, 204, 162, 0.80)'
  ctx.lineWidth = info.isGolden ? 2 : 1.15
  roundedRect(ctx, left, top, totalW, h, rad)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(left + badgeW, top + 0.5)
  ctx.lineTo(left + badgeW, top + h - 0.5)
  ctx.strokeStyle = 'rgba(20, 14, 10, 0.72)'
  ctx.lineWidth = 1
  ctx.stroke()

  // Population number centered inside the left badge.
  ctx.font = `bold ${popPx}px system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const popCx = left + badgeW / 2
  const popCy = top + h / 2 + (info.isCapital ? Math.round(2 * s) : 0)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)'
  ctx.fillText(info.popText, popCx + 0.8, popCy + 0.8)
  ctx.fillStyle = '#fff9ec'
  ctx.fillText(info.popText, popCx, popCy)

  // Small gold star on capital badge.
  if (info.isCapital) {
    ctx.font = `bold ${Math.round(9 * s)}px system-ui, sans-serif`
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)'
    ctx.fillText('★', popCx + 0.5, top + Math.round(6.5 * s) + 0.5)
    ctx.fillStyle = '#ffd966'
    ctx.fillText('★', popCx, top + Math.round(6.5 * s))
  }

  // Row 1: City name (left) + growth turns / culture (right).
  const row1Y = top + Math.round(halfH * 0.53)
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${namePx}px Georgia, serif`
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f8ecd4'
  ctx.fillText(info.nameText, left + badgeW + padX, row1Y)

  if (info.rightTop) {
    ctx.font = `bold ${subPx}px system-ui, -apple-system, sans-serif`
    ctx.textAlign = 'right'
    ctx.fillStyle = info.isCultureMode ? '#ffd884' : '#a8e296'
    ctx.fillText(info.rightTop, left + totalW - padX, row1Y)
  }

  // Row 2: Active production + remaining turns (or Produktion offen / –).
  const row2Y = top + halfH + Math.round((h - halfH - hpH) * 0.52)
  ctx.font = `${info.prodIdle ? 'italic ' : ''}${subPx}px system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'left'
  ctx.fillStyle = info.prodIdle ? '#a49681' : '#e8d5b3'
  ctx.fillText(info.prodText, left + badgeW + padX, row2Y)

  // Attach a high-contrast tab without covering the city name, HP or production.
  if (info.alert) {
    ctx.font = 'bold ' + Math.max(10, subPx) + 'px system-ui, sans-serif'
    const tabH = Math.max(16, halfH)
    const tabW = Math.ceil(ctx.measureText(info.alert.label).width) + 10
    const tabX = Math.max(2, left + totalW - tabW)
    const tabY = top >= tabH + 2 ? top - tabH : top + h
    roundedRect(ctx, tabX, tabY, tabW, tabH, rad)
    ctx.fillStyle = info.alert.crisis ? '#a42e31' : '#ffc34c'
    ctx.strokeStyle = '#172535'
    ctx.lineWidth = 1.5
    ctx.fill()
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.fillStyle = info.alert.crisis ? '#fff9ec' : '#172535'
    ctx.fillText(info.alert.label, tabX + tabW / 2, tabY + tabH / 2)
  }

  // Optional green ready indicator dot when city/tile has an open action.
  if (ready) {
    ctx.beginPath()
    ctx.arc(left - 3, top + h - hpH - 1, 3.5, 0, Math.PI * 2)
    ctx.fillStyle = '#95ffaf'
    ctx.fill()
    ctx.strokeStyle = '#14222b'
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  ctx.restore()
  return {left, top, width: totalW, height: h, info}
}
