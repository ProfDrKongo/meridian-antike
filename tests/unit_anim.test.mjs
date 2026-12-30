import test from 'node:test'
import assert from 'node:assert/strict'
import {unitAnimator, sheetFrame} from '../ui/world-unit-anim.mjs'

const cells = [0,1.73,3.46].map(x => ({x,z:0}))
const a = {id:'units:A1',p:1,k:'Wache',hp:6}
const b = {id:'units:B1',p:0,k:'Wache',hp:6}
const attack = {type:'ATTACK',unit:'A1',target:b.id}
const frame = (pieces,turn=0,actions=[]) => ({game:'g',tiles:[[0],[1],[2]],pieces,turn,actions})
function setup(before) {
  const anim = unitAnimator()
  anim.sync(null,before,cells)
  return anim
}

test('move interpolates from displayed position, same snapshot does not replay, then work',()=>{
  const worker={...a,k:'Bauarbeiter'}
  const start=frame([worker]), anim=setup(start)
  const end=frame([{...worker,p:0}],1,[{type:'BUILD',unit:'A1',improvement:'MINE'}])
  anim.sync(start,end,cells)
  assert.equal(anim.poses.get(a.id).facing,-1)
  assert.equal(anim.advance(0).get(a.id).offset.x,1.73)
  const x=anim.advance(.23).get(a.id).offset.x
  anim.sync(end,end,cells)
  assert.equal(anim.advance(0).get(a.id).offset.x,x)
  assert.equal(x,.865)
  anim.advance(.24)
  assert.equal(anim.poses.get(a.id).state,'work')
  assert.equal(anim.poses.get(a.id).kind,'MINE')
  anim.advance(1)
  assert.equal(anim.poses.get(a.id).state,'idle')
})

test('melee hit waits for impact, ranged kill fades and is discarded',()=>{
  for (const ranged of [false,true]) {
    const actor=ranged ? {...a,k:'Katapult',p:2} : a
    const start=frame([actor,b]), anim=setup(start)
    anim.sync(start,frame(ranged ? [actor] : [actor,{...b,hp:3}],1,[attack]),cells)
    const source=anim.poses.get(a.id), target=anim.poses.get(b.id)
    assert.equal(source.state,'attack')
    assert.equal(source.ranged,ranged)
    assert.equal(source.facing,-1)
    assert.equal(target.state,ranged?'death':'hit')
    anim.advance(.35)
    assert.equal(target.elapsed<0,ranged)
    anim.advance(1)
    assert.equal(anim.poses.has(b.id),!ranged)
    assert.equal(source.state,'idle')
  }
})

test('fog, rewind, reduced motion and skipped AI turns drop stale poses',()=>{
  const start=frame([a,b]), anim=setup(start)
  const fog={...frame([a],1,[attack]),tiles:[[1]]}
  anim.sync(start,fog,cells)
  assert.equal(anim.poses.has(b.id),false)
  const move=frame([{...a,p:2}],2)
  anim.sync(fog,move,cells)
  assert.equal(anim.poses.get(a.id).facing,1)
  assert.equal(anim.advance(.01,true),null)
  for(const next of [start,frame([a,b],10,[attack])]) {
    anim.sync(move,next,cells)
    assert.equal(anim.poses.get(a.id).state,'idle')
  }
})

test('preview attack runs once and is not replayed on commit',()=>{
  const start=frame([a,b]), anim=setup(start)
  const preview={...start,plan:[attack]}
  anim.sync(start,preview,cells)
  anim.advance(1)
  anim.sync(preview,frame([a,b],1,[attack]),cells)
  assert.equal(anim.poses.get(a.id).state,'idle')
})

test('sheet frames clamp the final index and invalid sheets fall back',()=>{
  const sheet={frames:4,rows:2,row:1}
  const image={naturalWidth:80,naturalHeight:64}
  assert.deepEqual(sheetFrame(sheet,image,1),[60,32,20,32])
  assert.equal(sheetFrame({...sheet,frames:3},image,.3),null)
  assert.equal(sheetFrame(sheet,null,0),null)
})

test('sheet frames honor optional fps and loop flags while staying backward-compatible',()=>{
  const image={naturalWidth:80,naturalHeight:32}
  const looping={frames:4,fps:10,loop:true}
  assert.deepEqual(sheetFrame(looping,image,0,0.5),[20,0,20,32])
  const once={frames:4,fps:10,loop:false}
  assert.deepEqual(sheetFrame(once,image,0,0.5),[60,0,20,32])
  assert.deepEqual(sheetFrame(looping,image,0.5,null),[40,0,20,32])
})
