// Coordinates are map coordinates until the overlay projects them through the camera.
const duration = {idle: 3.3, move: .46, work: .94, attack: .68, hit: .31, death: .62}
export const impactPhase = ranged => ranged ? .74 : .48
export const impactDelay = ranged => duration.attack * impactPhase(ranged)
export const releasePhase = .30
export const impactDuration = .55
const direction = (x, z, angle, fallback) => {
  const horizontal = x*Math.cos(angle) - z*Math.sin(angle)
  return Math.abs(horizontal) > 1e-6 ? Math.sign(horizontal) : fallback
}
const unit = p => p.k !== 'Stadt'
const idle = (piece, facing = 1) => ({piece, state:'idle', facing, elapsed:0, progress:0})
const ease = t => t * t * (3 - 2 * t)

// Optional horizontal strips, keyed by "realm:kind" or kind and then state.
// Example: Wache: {move: {src:'/assets/...webp', frames:8, fps:10, loop:true, row:0, rows:1}}
export const UNIT_SHEETS = {}
export function sheetFrame(spec, image, progress, elapsed = null) {
  if (!spec || !image?.naturalWidth || !image.naturalHeight) return null
  const {frames, rows=1, row=0, fps, loop=true} = spec
  if (![frames, rows, row].every(Number.isInteger) || frames<1 || rows<1 || row<0 || row>=rows ||
      image.naturalWidth%frames || image.naturalHeight%rows) return null
  const w=image.naturalWidth/frames, h=image.naturalHeight/rows
  let index
  if (Number.isFinite(fps) && fps>0 && Number.isFinite(elapsed)) {
    const raw = Math.floor(Math.max(0, elapsed) * fps)
    index = loop ? raw % frames : Math.min(frames - 1, raw)
  } else {
    const p = Number.isFinite(progress) ? Math.max(0, progress) : 0
    index = Math.min(frames - 1, Math.floor(p * frames))
  }
  return [index*w, row*h, w, h]
}

// Canvas billboards share decoded pixels, but never mutable image nodes between
// units or animation states. Discard clones when the owning pose is retired.
const textures = new WeakMap()
export function poseTexture(pose, source, state) {
  let slot = textures.get(pose)
  if (!slot || slot.source !== source || slot.state !== state) {
    slot = {state, source, image: source.cloneNode(false)}
    textures.set(pose, slot)
  }
  return slot.image.complete && slot.image.naturalWidth ? slot.image : source
}

export function unitAnimator() {
  const poses = new Map()
  const offsets = new Map()
  // Keep the visual clock independent of frame updates and fog-of-war snapshots.
  const strikes = new Map()
  let time = 0
  function sync(before, next, cells, reduced=false) {
    const fresh = !before || next.game !== before.game
    const frames = next.turn - (before?.turn ?? next.turn)
    const previous = before?.plan || [], plan = next.plan || []
    const reset = fresh || reduced || frames<0 || frames>1 || (!frames && plan.length<previous.length)
    if (reset) { poses.clear(); offsets.clear(); strikes.clear() }
    const prior = new Map((reset ? [] : before.pieces).map(p=>[p.id,p]))
    const visible = new Set(next.tiles.map(t=>t[0]))
    const current = new Map(next.pieces.map(p=>[p.id,p]))
    const actions = reset ? [] : !frames ? plan.slice(previous.length) :
      previous.length ? [] : (next.actions || [])
    for (const [id, strike] of strikes) {
      if (!visible.has(strike.cell)) strikes.delete(id)
    }
    const impacts = new Map()
    const work = new Map()
    for (const a of actions) {
      const id='units:'+a.unit
      if (a.type==='BUILD') work.set(id,a.improvement)
      if (a.type!=='ATTACK') continue
      const from=prior.get(id), to=prior.get(a.target)
      if (!from || !to || !visible.has(to.p) || !visible.has(from.p)) continue
      const start=cells[from.p], end=cells[to.p]
      if (!start || !end) continue
      const ranged = /schütze|schleuderer|katapult|kriegsgaleone/i.test(from.k) ||
        Math.hypot(end.x-start.x,end.z-start.z)>1.8
      const facing = Math.sign(end.x-start.x) || 1
      poses.set(id,{...idle(from,facing), state:'attack', ranged, target:end, targetId:to.id, origin:start})
      const delay = impactDelay(ranged)
      // Combined damage from a volley is shown once, on the last arrival.
      if ((impacts.get(to.id)?.delay ?? -1) <= delay) {
        const hit = {delay, facing:-facing, dx:start.x-end.x, dz:start.z-end.z}
        impacts.set(to.id,hit)
        strikes.set(to.id,{cell:to.p,elapsed:-delay,hp:to.hp,city:!unit(to),
          captured:!unit(to) && current.has(to.id) && current.get(to.id).c!==to.c})
      }
    }
    for (const [id,pose] of poses) {
      if (current.has(id)) continue
      const hit=impacts.get(id)
      if (hit && unit(pose.piece)) poses.set(id,{...idle(pose.piece,hit.facing),state:'death',elapsed:-hit.delay,hit})
      else if (pose.state!=='death' || !visible.has(pose.piece.p)) poses.delete(id)
    }
    for (const p of next.pieces.filter(unit)) {
      const id=p.id, old=prior.get(id), hit=impacts.get(id)
      let pose=poses.get(id) || idle(p)
      if (old && (old.k!==p.k || old.c!==p.c)) {
        pose=idle(p)
        strikes.delete(id)
      } else if (hit || (old && p.hp<old.hp)) {
        pose={...idle(p,hit?.facing || pose.facing),state:'hit',elapsed:-(hit?.delay || 0),hit}
      } else if (old && old.p!==p.p && visible.has(old.p) && cells[p.p] && cells[old.p]) {
        const a=cells[old.p], b=cells[p.p], offset=poses.get(id)?.state==='move' && offsets.get(id)?.offset
        const dx=a.x-b.x+(offset?.x || 0), dz=a.z-b.z+(offset?.z || 0)
        pose=Math.hypot(dx,dz)>5.5 ? idle(p) :
          {...idle(p, Math.sign(-dx) || pose.facing), state:'move', dx, dz, next:work.get(id)}
      } else if (work.has(id)) {
        if (pose.state==='move') pose.next=work.get(id)
        else pose={...idle(p,pose.facing),state:'work',kind:work.get(id)}
      } else if (pose.state==='death') pose=idle(p)
      pose.piece=p
      poses.set(id,pose)
    }
    advance(0,reduced)
  }
  function advance(dt, reduced=false, angle=0) {
    dt=Number.isFinite(dt) ? Math.max(0,dt) : 0
    time+=dt
    offsets.clear()
    for (const [id, strike] of strikes) {
      strike.elapsed += dt
      if (reduced || strike.elapsed >= impactDuration) strikes.delete(id)
    }
    for (const [id,p] of poses) {
      p.elapsed+=dt
      if (reduced || p.elapsed>=duration[p.state]) {
        if (p.state==='death') { poses.delete(id); continue }
        if (p.state==='move' && p.next && !reduced && dt<.5) {
          p.state='work'; p.kind=p.next; p.elapsed=0; delete p.next
        } else {
          p.state='idle'; p.elapsed%=duration.idle
          delete p.next; delete p.target; delete p.targetId; delete p.hit
        }
      }
      p.time=time
      p.reduced=reduced
      p.progress=Math.max(0,p.elapsed/duration[p.state])
      if (p.hit) p.facing=direction(p.hit.dx,p.hit.dz,angle,p.facing)
      if (p.state==='move') {
        p.facing=direction(-p.dx,-p.dz,angle,p.facing)
        const f=1-ease(p.progress)
        offsets.set(id,{offset:{x:p.dx*f,y:.08*Math.abs(Math.sin(p.progress*2*Math.PI)),z:p.dz*f}})
      } else if (p.state==='attack') {
        const x=p.target.x-p.origin.x, z=p.target.z-p.origin.z
        p.facing=direction(x,z,angle,p.facing)
        // Model-only units use this world offset. Sprites apply their own projected lunge.
        const t=p.progress
        const reach=p.ranged ? -.06*Math.sin(Math.PI*t) :
          t<.28 ? -.08*ease(t/.28) : t<.48 ? .48*ease((t-.28)/.2)-.08 : .4*(1-ease((t-.48)/.52))
        offsets.set(id,{modelOnly:true,offset:{x:x*reach,y:0,z:z*reach}})
      } else if (p.state==='work' || (p.state==='hit' && p.elapsed>=0)) {
        const amount=p.state==='work' ? .06*Math.sin(4*Math.PI*p.progress) : -.14*Math.sin(Math.PI*p.progress)
        offsets.set(id,{modelOnly:true,offset:{x:amount*p.facing,y:Math.abs(amount)*.4,z:0}})
      }
    }
    return offsets.size ? offsets : null
  }
  return {poses, strikes, sync, advance}
}
