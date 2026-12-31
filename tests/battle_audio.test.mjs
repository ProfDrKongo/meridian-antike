import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {battleCues, createBattleMixer} from '../ui/battle-audio.mjs'
import {impactDelay} from '../ui/world-unit-anim.mjs'

const attack = {type:'ATTACK', unit:'E1', target:'cities:17'}
const before = k => ({units:{E1:{c:'E', k}}, visibleEnemies:[['cities:17','B',17,'Susa',6]]})
const after = {cities:{17:{c:'E',p:17,hp:6}}}

function context() {
  const sources = []
  return {
    sampleRate: 24000, state:'running', currentTime:0, sources,
    createBuffer: (_, count) => {
      const samples = new Float32Array(count)
      return {getChannelData: () => samples}
    },
    createGain: () => ({gain:{}, connect(){}, disconnect(){}}),
    createBufferSource() {
      const source = {
        connect(out) { this.level = out.gain.value },
        disconnect() {},
        start(at) { this.at = at },
        stop() { this.stopped = true },
      }
      sources.push(source)
      return source
    },
  }
}

test('combat cues distinguish naval, siege, ranged and melee with animation-aligned impacts', () => {
  for (const [kind, opening, ranged] of [['Holkan','melee',false],['Schleuderer','ranged',true],
    ['Katapult','siege',true],['Kriegsgaleone','naval',true],['Galeere','naval',false]]) {
    const cue = battleCues(attack, before(kind), after)
    assert.deepEqual(cue, {opening, cell:17, impact:'masonry', delay:impactDelay(ranged), captured:true})
    assert.equal(battleCues(attack, before(kind), {}).captured, false)
  }
  const sea = {units:{E1:{k:'Galeere'}, A1:{p:19,k:'Trireme'}}}
  assert.equal(battleCues({...attack,target:'units:A1'},sea).impact, 'splash')
  assert.equal(battleCues(attack, {}, after), null)
})

test('camera attenuation, cooldown, voice reservation, deterministic PCM and cancellation', () => {
  const ctx = context()
  const mixer = createBattleMixer(ctx)
  const cue = battleCues(attack, before('Katapult'))
  ctx.state = 'suspended'
  assert.equal(mixer.play(cue, 1, 0), false)
  ctx.state = 'running'
  assert.equal(mixer.play(cue, 1, 0), true)
  assert.equal(mixer.play(cue, 1, 0), false)
  ctx.currentTime += .3
  assert.equal(mixer.play(cue, 1, 2), true)
  assert.ok(ctx.sources[2].level < ctx.sources[0].level)
  assert.equal(ctx.sources[1].at, impactDelay(true))
  ctx.currentTime += .3
  assert.equal(mixer.play(cue, 1, 0), false)
  assert.equal(mixer.play({...cue,captured:true}, 1, 0), true)
  assert.equal(ctx.sources.length, 7)
  const repeat = context()
  createBattleMixer(repeat).play(cue, 1)
  assert.deepEqual(repeat.sources[0].buffer.getChannelData(0), ctx.sources[0].buffer.getChannelData(0))
  assert.ok(ctx.sources.every(source => source.buffer.getChannelData(0).every(v => Math.abs(v)<=1)))
  mixer.stop()
  assert.ok(ctx.sources.every(source => source.stopped))
  assert.equal(mixer.play(cue, 1, 0), true)
})

test('browser integration ignores locked audio, duplicate human commits, mute and hidden attacks', async t => {
  const ctx = context()
  const listeners = {}
  const music = {volume:1, addEventListener(type, cb) {listeners[type]=cb}}
  const mock = {
    window:{AudioContext:class {constructor() {return ctx}}},
    localStorage:{getItem() {return null},setItem() {}},
    document:{
      querySelector() {return null},
      getElementById(id) {return id === 'music' ? music : null},
      addEventListener(type, cb) {listeners[type]=cb},
    }
  }
  for (const [key,value] of Object.entries(mock)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key])
  }
  await import('../ui/sfx.js')
  const sfx = window.sfx
  sfx.playForAction(attack,before('Holkan'),after)
  assert.equal(ctx.sources.length,0)
  listeners.pointerdown({isTrusted:true})
  const prev = {game:'demo',mode:'human',player:'E',active:'E',v:before('Holkan'),n:1}
  const next = {...prev, v:after, n:2,event:{actions:[attack]}}
  sfx.notifyTransition(prev,next)
  assert.equal(ctx.sources.length,0)
  sfx.playForAction(attack,prev.v,next.v)
  assert.equal(ctx.sources.length,3)
  sfx.setMasterMuted(true)
  assert.ok(ctx.sources.every(source => source.stopped))
  sfx.playForAction(attack,prev.v,next.v)
  assert.equal(ctx.sources.length,3)
  sfx.setMasterMuted(false)
  const ai = {...prev,active:'B',v:{cities:{17:{c:'E',p:17}},visibleEnemies:[['units:E1','B',18,'Schütze',6]]}}
  const result = {...next,active:'B',v:{...after,animationActions:[attack]}}
  sfx.notifyTransition(ai,result)
  assert.equal(ctx.sources.length,5)
  music.muted = true
  listeners.volumechange()
  assert.ok(ctx.sources.every(source => source.stopped))
  sfx.notifyTransition(ai,result)
  assert.equal(ctx.sources.length,5)
  const html = readFileSync(new URL('../ui/index.html',import.meta.url),'utf8')
  assert.match(html,/type="module" src="sfx\.js\?v=battle1"/)
})
