import {isNavalUnitKind} from './unit-stack.mjs?v=stack3'
import {impactDelay} from './world-unit-anim.mjs?v=5'

// Never infer a hidden fleet, target or capture from a disappearing map piece.
function visible(view, ref) {
  const [group, id] = ref.split(':')
  const own = view?.[group]?.[id]
  if (own) return own
  const row = view?.visibleEnemies?.find(([key]) => key === ref)
  if (row) return {c: row[1], p: row[2], k: row[3]}
}

export function battleCues(action, before, after) {
  if (action?.type !== 'ATTACK' || !action.target) return null
  const attacker = visible(before, 'units:' + action.unit) || visible(after, 'units:' + action.unit)
  const target = visible(before, action.target)
  if (!attacker || !target) return null
  const city = action.target.startsWith('cities:')
  const result = city && visible(after, action.target)
  const captured = result && result.c !== target.c
  const kind = attacker.k
  const ranged = /schütze|schleuderer|katapult|kriegsgaleone/i.test(kind)
  const naval = isNavalUnitKind(kind)
  const opening = naval ? 'naval' : kind === 'Katapult' ? 'siege' : ranged ? 'ranged' : 'melee'
  const impact = city ? 'masonry' : naval ? 'splash' : 'impact'
  return {cell: target.p, opening, impact, delay: impactDelay(ranged), captured: Boolean(captured)}
}

// Short non-musical transients. Each layer has a start, decay, low-pass amount,
// noise gain, resonance frequency and resonance gain. No optional audio URLs.
const layers = {
  melee: [[0, .13, .32, .6, 780, .07], [.09, .18, .9, .45, 2370, .34]],
  ranged: [[0, .07, .85, .45, 570, .35], [.045, .28, .34, .55, 1240, .08], [.1, .2, .54, .4, 1610, .05]],
  siege: [[0, .34, .05, .96, 93, .6], [.07, .28, .26, .67, 310, .2]],
  naval: [[0, .24, .12, .85, 156, .37], [.06, .16, .6, .7, 321, .23], [.12, .29, .22, .78, 91, .2]],
  impact: [[0, .15, .95, .7, 198, .45], [.012, .22, .46, .22, 1850, .25]],
  masonry: [[0, .34, .19, .94, 72, .6], [.062, .23, .6, .57, 245, .3], [.15, .3, .31, .75, 120, .25]],
  splash: [[0, .18, .34, .71, 108, .5], [.04, .4, .61, .65, 430, .05]],
  capture: [[0, .52, .03, .8, 102, .52], [.12, .48, .16, .82, 189, .28], [.25, .48, .54, .5, 1940, .19]],
}

function transient(ctx, name) {
  const parts = layers[name]
  const rate = ctx.sampleRate
  const length = Math.ceil(Math.max(...parts.map(([start, duration]) => start + duration)) * rate)
  const buffer = ctx.createBuffer(1, length, rate)
  const pcm = buffer.getChannelData(0)
  let seed = 1931
  for (const [start, duration, filter, noise, hz, tone] of parts) {
    let low = 0
    const offset = Math.floor(start * rate)
    for (let i = 0; i < duration * rate; i++) {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0
      low += filter * (seed / 2147483648 - 1 - low)
      const t = i / rate
      const env = Math.min(1, t * 850) * (1 - t / duration) ** 2
      pcm[offset+i] += env * (noise * low + tone * Math.sin(2 * Math.PI * hz * t * (1 - .2 * t / duration)))
    }
  }
  let peak = .001
  for (const v of pcm) peak = Math.max(peak, Math.abs(v))
  for (let i=0; i<pcm.length; i++) pcm[i] /= peak
  return buffer
}

export function createBattleMixer(ctx) {
  const samples = new Map()
  const voices = new Set()
  const recent = new Map()
  function play(cue, volume, distance = 0) {
    if (!cue || ctx.state !== 'running' || !(volume > 0)) return false
    const time = ctx.currentTime
    const key = cue.captured ? 'capture' : cue.opening
    if (time - (recent.get(key) ?? -Infinity) < (cue.captured ? .45 : .16)) return false
    // Each voice includes its scheduled impact. Reserve the third for captures.
    if (voices.size >= (cue.captured ? 3 : 2)) return false
    recent.set(key, time)
    const voice = new Set()
    voices.add(voice)
    const gain = ctx.createGain()
    const d = Number.isFinite(distance) ? Math.max(0, distance) : 0
    gain.gain.value = Math.min(1, volume) * .18 / (1 + .68 * d * d)
    gain.connect(ctx.destination)
    function emit(name, delay) {
      if (!samples.has(name)) samples.set(name, transient(ctx, name))
      const source = ctx.createBufferSource()
      source.buffer = samples.get(name)
      source.connect(gain)
      voice.add(source)
      source.onended = () => {
        source.disconnect()
        voice.delete(source)
        if (!voice.size) {
          gain.disconnect()
          voices.delete(voice)
        }
      }
      source.start(time + delay)
    }
    emit(cue.opening, 0)
    emit(cue.impact, cue.delay)
    if (cue.captured) emit('capture', cue.delay + .25)
    return true
  }
  function stop() {
    for (const voice of voices) for (const source of voice) source.stop()
    voices.clear()
    recent.clear()
  }
  return {play, stop}
}
