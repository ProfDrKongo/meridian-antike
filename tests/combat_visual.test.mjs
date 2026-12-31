import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {impactDelay, impactDuration, poseTexture, unitAnimator} from '../ui/world-unit-anim.mjs'
import {readySpriteKinds, resolveMapSprite} from '../ui/world-sprites.mjs'

const cells = [{x:0,z:0},{x:0,z:1.73},{x:0,z:3.46}]
const city = {id:'cities:1', c:'B', k:'Stadt', p:1, hp:9}
const melee = {id:'units:E1', c:'E', k:'Holkan', p:0, hp:9}
const ranged = {id:'units:E2', c:'E', k:'Kriegsgaleone', p:2, hp:12}
const frame = (pieces,plan=[]) => ({turn:7, game:'g', tiles:[[0],[1],[2]], pieces, plan})

test('coordinated siege uses the last visible impact and clears city rings on undo, fog or expiry', () => {
  const anim = unitAnimator()
  const before = frame([melee,ranged,city])
  const plan = ['E2','E1'].map(unit => ({type:'ATTACK',unit,target:city.id}))
  const after = frame([melee,ranged,{...city, c:'E',hp:6}],plan)
  anim.sync(null,before,cells)
  anim.sync(before,after,cells)
  assert.equal(anim.strikes.size,1)
  const hit = anim.strikes.get(city.id)
  assert.equal(hit.captured,true)
  assert.equal(hit.elapsed,-impactDelay(true))
  anim.advance(impactDelay(false))
  assert.ok(hit.elapsed<0)
  anim.advance(impactDelay(true)-impactDelay(false)+.01)
  assert.ok(hit.elapsed>0)
  anim.advance(impactDuration)
  assert.equal(anim.strikes.size,0)
  anim.sync(after,before,cells)
  anim.sync(before,after,cells)
  anim.sync(after,before,cells)
  assert.equal(anim.strikes.size,0)
  anim.sync(before,after,cells)
  anim.sync(after,{...after,tiles:[[0],[2]]},cells)
  assert.equal(anim.strikes.size,0)
})

test('rotated camera keeps attacker and struck ship facing each other through death', () => {
  const anim = unitAnimator()
  const ship = {...city,id:'units:B2',k:'Galeere'}
  const before = frame([ship,ranged])
  const after = frame([ranged],[{type:'ATTACK',unit:'E2',target:ship.id}])
  anim.sync(null,before,cells)
  anim.sync(before,after,cells)
  for(const sign of [-1,1]){
    anim.advance(.05,false,sign*Math.PI/2)
    assert.equal(anim.poses.get(ranged.id).facing,sign)
    assert.equal(anim.poses.get(ship.id).facing,-sign)
  }
  anim.advance(2)
  assert.equal(anim.poses.has(ship.id),false)
})

test('Maya ships and land units keep their own sprite clones in every pose', () => {
  const states=['idle','move','work','attack','hit','death']
  const nodes=new Set()
  const a={}, b={}
  for(const k of ['Holkan','Wache','Bote','Siedler','Bauarbeiter','Flussbarke','Galeere','Großtransporter']){
    const entry=resolveMapSprite(k,'E')
    assert.match(entry.src,/^\/assets\/images\/maya[-/]/)
    const source={cloneNode:()=>({src:entry.src,complete:true,naturalWidth:300})}
    for(const state of states){
      for(const actor of [a,b]){
        const sprite=poseTexture(actor,source,state)
        assert.equal(sprite.src,entry.src)
        assert.equal(sprite,poseTexture(actor,source,state))
        assert.ok(!nodes.has(sprite))
        nodes.add(sprite)
      }
    }
  }
  const fleet=['B','E'].map(c=>({k:'Galeere',c}))
  assert.deepEqual([...readySpriteKinds(fleet,entry=>entry.src.endsWith('/trireme.webp'))],['B:Galeere'])
  assert.deepEqual([...readySpriteKinds(fleet,()=>true)],['B:Galeere','E:Galeere'])
})

test('cached map painter and animation controller use the same revised impact clock', () => {
  const read=file=>readFileSync(new URL('../ui/'+file,import.meta.url),'utf8')
  const world=read('world.js')
  const version=source=>source.match(/world-unit-anim\.mjs\?v=(\d+)/)?.[1]
  assert.ok(Number(version(world))>=5)
  assert.equal(version(world),version(read('world-unit-paint.mjs')))
  assert.match(world,/world-unit-paint\.mjs\?v=\d+/)
  assert.match(world,/world-sprites\.mjs\?v=sprites\d+/)
})
