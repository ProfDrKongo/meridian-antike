/** Screen-space unit effects. Only the animation controller owns time and state. */
import {isNavalUnitKind} from './unit-stack.mjs?v=stack3'
import {impactPhase, releasePhase} from './world-unit-anim.mjs?v=5'
const TAU = 2 * Math.PI
const clamp = t => Math.max(0, Math.min(1, t))
function ramp(t, a, b) {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

const earth = ['#dcb783', '#a47447', '#f0d7b3']
const sparks = ['#fff8c4', '#ffbc47', '#f28033']
const chips = ['#f5cb88', '#c9884d', '#a76735']
const water = ['#d7f6ff', '#85d0ea', '#64b1d1']
function debris(kind) {
  switch (kind) {
    case 'MINE': case 'QUARRY': case 'REPAIR': return sparks
    case 'LUMBER_CAMP': case 'CLEAR_FOREST': case 'TRADING_POST': return chips
    case 'IRRIGATION': case 'DRAIN_MARSH': return water
    default: return earth
  }
}

// Analytic paths keep particles independent of frame rate. No timers or emitters
// survive a skipped pose, rewind or a change of game.
function burst(ctx, x, y, age, size, palette, drift = 0) {
  if (age <= 0 || age >= 1) return
  const alpha = ctx.globalAlpha
  const dust = palette === earth
  ctx.globalAlpha = alpha * (dust ? .66 : .96) * (1 - age * age)
  for (let i = 0; i < (dust ? 4 : 7); i++) {
    const vx = ((i * 5 % 7) - 3) * .11 + drift
    const vy = .36 + ((i * 3) % 5) * .18
    const px = x + vx * age * size
    const py = y - vy * age * (1 - age) * size
    ctx.fillStyle = palette[i % palette.length]
    if (dust || palette === water) {
      ctx.beginPath()
      ctx.arc(px, py, Math.max(.7, size * (dust ? .025 + .028 * age : .022)), 0, TAU)
      ctx.fill()
    } else {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(palette === sparks ? Math.atan2(-vy * (1 - 2 * age), vx) : age * 8 + i)
      ctx.fillRect(0, 0, Math.max(2, size * .085), Math.max(1, size * .023))
      ctx.restore()
    }
  }
  ctx.globalAlpha = alpha
}

function projectile(ctx, x, y, tx, ty, t, size, stone) {
  if (t <= 0 || t >= 1) return
  const dx = tx - x, dy = ty - y
  const height = Math.min(Math.hypot(dx, dy) * .25, size * (stone ? 1.6 : .85))
  ctx.save()
  ctx.translate(x + dx * t, y + dy * t - 4 * height * t * (1 - t))
  ctx.rotate(Math.atan2(dy - 4 * height * (1 - 2 * t), dx))
  const length = Math.max(8, size * .35)
  ctx.strokeStyle = '#ffdda379'
  ctx.lineWidth = stone ? 3 : 1.5
  ctx.beginPath()
  ctx.moveTo(-2 * length, 0)
  ctx.lineTo(0, 0)
  ctx.stroke()
  ctx.fillStyle = stone ? '#7a97a9' : '#fff3cd'
  ctx.strokeStyle = '#39281d'
  ctx.lineWidth = 1
  ctx.beginPath()
  if (stone) {
    ctx.arc(0, 0, length * .27, 0, TAU)
  } else {
    ctx.moveTo(-length, -1)
    ctx.lineTo(-length * .26, -1)
    ctx.lineTo(-length * .32, -length * .19)
    ctx.lineTo(0, 0)
    ctx.lineTo(-length * .32, length * .19)
    ctx.lineTo(-length * .26, 1)
    ctx.lineTo(-length, 1)
    ctx.closePath()
  }
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/**
 * sx/sy anchor the feet after field interpolation. The optional target is also
 * a projected ground point. A sheet supplies its own stride and body motion.
 * Passing no image paints only effects for a WebGL miniature.
 */
export function paintUnit(ctx, {sx, sy, rect, img, p, slot}, pose = {}, scale = 46) {
  const state = pose.reduced ? 'still' : pose.state
  const f = pose.facing === -1 ? -1 : 1
  const t = clamp(pose.progress ?? 0)
  const size = Math.max(14, scale * (slot?.unitScale ?? 1))
  const target = pose.target
  const ranged = pose.ranged
  const boat = isNavalUnitKind(p.k)
  let dx = 0, dy = 0, tilt = 0, stretch = 1, alpha = 1, flash = 0
  ctx.save()
  if (state === 'idle') {
    const phase = (p.id?.charCodeAt(p.id.length - 1) || 0) * 2.4
    stretch += .007 * Math.sin((pose.time ?? 0) * 1.9 + phase)
  } else if (state === 'move') {
    const step = Math.abs(Math.sin(t * TAU))
    const speed = Math.sin(t * Math.PI)
    dy = -size * step * (boat ? .018 : .073)
    tilt = speed * (boat ? .027 : .095)
    stretch -= .032 * speed * (1 - step)
    burst(ctx, sx - f * size * .11, sy, (t * 2) % 1, size * .72, boat ? water : earth, -f * .35)
  } else if (state === 'work') {
    const cycle = (2 * t) % 1
    const swing = ramp(cycle, 0, .35) - ramp(cycle, .35, .57)
    const strike = ramp(cycle, .35, .57) - ramp(cycle, .58, 1)
    tilt = .32 * strike - .18 * swing
    stretch += .04 * swing - .13 * strike
  } else if (state === 'attack') {
    const draw = ramp(t, 0, .28) - ramp(t, .28, ranged ? .36 : .48)
    const thrust = ramp(t, .28, .48) - ramp(t, .49, .9)
    tilt = -.16 * draw + (ranged ? .07 : .24) * thrust
    stretch -= .065 * draw
    if (ranged) {
      dx = -f * size * .09 * (ramp(t, .30, .36) - ramp(t, .36, .65))
    } else if (target) {
      const vx = target[0] - sx, vy = target[1] - sy
      const amount = Math.min(.60, size / Math.max(1, Math.hypot(vx, vy))) * (thrust - .16 * draw)
      dx = vx * amount
      dy = vy * amount - size * .08 * Math.sin(Math.PI * ramp(t, .28, .48))
    }
  } else if (state === 'hit' || state === 'death') {
    const recoil = ramp(t, 0, .16) - ramp(t, .16, .82)
    flash = 1 - ramp(t, .05, .5)
    dx = -f * size * .16 * recoil
    tilt = -.23 * recoil
    if (state === 'death') {
      const fall = ramp(t, .1, .83)
      tilt -= fall * 1.23
      stretch -= .42 * fall
      alpha = 1 - ramp(t, .42, 1)
    }
  }
  if (img && rect) {
    ctx.save()
    ctx.translate(sx + dx, sy + dy)
    ctx.scale(f, 1)
    if (!pose.frame) {
      ctx.rotate(tilt)
      ctx.scale(1, stretch)
    }
    ctx.globalAlpha *= alpha
    if (flash > 0) {
      // Tint the rendered sprite only, leaving the terrain behind it untouched.
      ctx.filter = 'brightness(' + (1 + flash * .5) + ') sepia(' + flash +
        ') saturate(' + (1 + 8 * flash) + ') hue-rotate(' + (-42 * flash) + 'deg) drop-shadow(0 0 3px rgba(255,45,22,' + flash + '))'
    }
    // Mirror only the artwork. Wake, tilt and recoil use the travel direction.
    if (pose.nativeFacing === -1) ctx.scale(-1, 1)
    const x = rect.dx - sx, y = rect.dy - sy
    if (pose.frame) ctx.drawImage(img, ...pose.frame, x, y, rect.dw, rect.dh)
    else ctx.drawImage(img, x, y, rect.dw, rect.dh)
    ctx.restore()
  }
  ctx.filter = 'none'
  if (state === 'work') {
    burst(ctx, sx + f * size * .27, sy, ((2 * t) % 1 - .54) / .46, size, debris(pose.kind))
  } else if (state === 'attack' && target) {
    const tx = target[0], ty = target[1] - size * .37
    const impact = impactPhase(ranged)
    if (ranged) projectile(ctx, sx + f * size * .16, sy - size * .55, tx, ty,
      (t - releasePhase) / (impact - releasePhase), size, p.k === 'Katapult' || p.k === 'Kriegsgaleone')
    burst(ctx, tx, ty, (t - impact) / .25, size, sparks)
  } else if (state === 'death') {
    burst(ctx, sx, sy, (t - .51) / .49, size, boat ? water : earth)
  }
  ctx.restore()
}
