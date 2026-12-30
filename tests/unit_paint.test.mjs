import test from 'node:test'
import assert from 'node:assert/strict'
import {poseTexture} from '../ui/world-unit-anim.mjs'
import {paintUnit} from '../ui/world-unit-paint.mjs'

const unit = {
  p: {id: 'units:A1', k: 'Wache'},
  sx: 80, sy: 100, rect: {dx: 60, dy: 60, dw: 40, dh: 46},
  img: {}, slot: {unitScale: 1},
}

function paint(pose, item = unit) {
  const calls = [], stack = []
  const ctx = {
    globalAlpha: .72, filter: 'grayscale(45%)', fillStyle: 'black',
    save() { stack.push({...this}) },
    restore() { assert.ok(stack.length); Object.assign(this, stack.pop()) },
  }
  for (const key of ['translate', 'rotate', 'scale', 'drawImage', 'beginPath', 'arc', 'fill',
    'fillRect', 'stroke', 'moveTo', 'lineTo', 'closePath']) {
    ctx[key] = (...args) => {
      for (const value of args) if (typeof value === 'number') assert.ok(Number.isFinite(value))
      calls.push({key, args, alpha: ctx.globalAlpha, filter: ctx.filter, color: ctx.fillStyle})
    }
  }
  paintUnit(ctx, item, pose, 46)
  assert.equal(stack.length, 0)
  assert.equal(ctx.globalAlpha, .72)
  assert.equal(ctx.filter, 'grayscale(45%)')
  return calls
}

const of = (calls, key) => calls.filter(c => c.key === key)

test('idle breath anchors feet, move flips, hops and sheds deterministic dust', () => {
  const idle = paint({state: 'idle', time: 1.4})
  assert.deepEqual(of(idle, 'translate')[0].args, [80, 100])
  assert.ok(Math.abs(of(idle, 'scale')[1].args[1] - 1) <= .0071)
  const pose = {state: 'move', progress: .25, facing: -1}
  const move = paint(pose)
  assert.deepEqual(move, paint(pose))
  assert.deepEqual(of(move, 'scale')[0].args, [-1, 1])
  assert.ok(of(move, 'translate')[0].args[1] < unit.sy)
  assert.ok(of(move, 'arc').length > 0)
  const still = paint({...pose, reduced: true})
  assert.equal(of(still, 'arc').length, 0)
  assert.deepEqual(of(still, 'translate')[0].args, [80, 100])
})

test('work strikes change debris by task and can also accompany a WebGL-only unit', () => {
  const paints = kind => paint({state: 'work', kind, progress: .35}, {...unit, img: null, rect: null})
  assert.equal(of(paints('MINE'), 'drawImage').length, 0)
  assert.notEqual(of(paints('MINE'), 'fillRect')[0].color, of(paints('LUMBER_CAMP'), 'fillRect')[0].color)
  assert.notEqual(of(paints('ROAD'), 'arc')[0].color, of(paints('IRRIGATION'), 'arc')[0].color)
  assert.equal(of(paint({state: 'work', progress: .1}), 'arc').length, 0)
})

test('melee rushes toward its target and ranged attacks follow a high arc then burst', () => {
  const attack = {state: 'attack', target: [170, 100]}
  const rush = paint({...attack, progress: .48})
  assert.ok(of(rush, 'translate')[0].args[0] > unit.sx)
  const ranged = {...attack, ranged: true}
  const draw = paint({...ranged, progress: .15})
  assert.equal(of(draw, 'stroke').length, 0)
  const shot = paint({...ranged, progress: .52})
  const [x, y] = of(shot, 'translate')[1].args
  assert.ok(x > 80 && x < 170 && y < 100 - .55 * 46)
  assert.equal(of(shot, 'closePath').length, 1)
  const stone = paint({...ranged, progress: .52}, {...unit, p: {k: 'Katapult'}})
  assert.equal(of(stone, 'arc').length, 1)
  assert.ok(of(paint({...ranged, progress: .81}), 'fillRect').length > 0)
})

test('hit filter and death opacity apply only to the affected sprite, including sheet frames', () => {
  const frame = [64, 32, 32, 32]
  const hit = paint({state: 'hit', progress: .05, frame})
  const draw = of(hit, 'drawImage')[0]
  assert.deepEqual(draw.args.slice(1, 5), frame)
  assert.match(draw.filter, /drop-shadow/)
  assert.equal(of(hit, 'rotate').length, 0)
  assert.equal(of(paint({state: 'death', progress: 1}), 'drawImage')[0].alpha, 0)
})

test('Maya vessels isolate pose textures and mirror artwork independently of wake direction', () => {
  const source = {cloneNode: () => ({complete: true, naturalWidth: 100})}
  const a = {}, b = {}, images = new Set()
  for (const state of ['idle', 'move', 'attack', 'death']) {
    const image = poseTexture(a, source, state)
    assert.equal(poseTexture(a, source, state), image)
    images.add(image)
    images.add(poseTexture(b, source, state))
  }
  assert.equal(images.size, 8)
  for (const facing of [-1, 1]) {
    const calls = paint({state: 'move', nativeFacing: -1, facing, progress: .4, time: .2},
      {...unit, p: {id: 'units:E1', k: 'Galeere'}})
    const scales = of(calls.slice(0, calls.findIndex(c => c.key === 'drawImage')), 'scale')
    assert.equal(scales.reduce((x, c) => x * c.args[0], 1), -facing)
  }
})
