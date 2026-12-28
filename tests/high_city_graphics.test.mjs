import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {stages} from '../ui/world-civic.js'

const wonders=['Große Pyramiden','Tempel von Karnak','Apadana von Persepolis',
  'Königlicher Garten','Große Mauer','Kaiserliches Observatorium',
  'Tempel von Jerusalem','Monumentales Wasserwerk']
const city={k:'Stadt',p:0,c:'A',pop:1}
function scene(...pieces){
  const group=new T.Group()
  const animate=models(T,group,{pieces},pieces.map((_,i)=>({x:2*i,z:0,kind:'Aue'})),()=>0)
  return {group,animate,count:group.children.reduce((sum,m)=>sum+m.count,0)}
}
function snapshot(group){
  return group.children.map(m=>[m.geometry.type,m.count,Array.from(m.instanceMatrix.array)])
}

test('All four skylines grow with each of the six stages, including legacy cities',()=>{
  assert.equal(stages.length,6)
  assert.ok(scene(city).count>0)
  for(const c of 'ABCD'){
    let previous=0
    for(const stage of stages){
      const {count}=scene({...city,c,stage})
      assert.ok(count>previous,c+' '+stage)
      previous=count
    }
  }
})

test('All eight landmarks have distinct geometry and can share one city',()=>{
  const base={...city,stage:stages.at(-1)}
  const variants=wonders.map(w=>JSON.stringify(snapshot(scene({...base,wonders:[w]}).group)))
  assert.equal(new Set(variants).size,wonders.length)
  const {group}=scene({...base,wonders})
  assert.ok(group.children.every(m=>m.instanceMatrix.array.every(Number.isFinite)))
})

test('Festivals animate without state mutations, spare mode hides effects and instances stay batched',()=>{
  const pieces=Array.from('ABCD',(c,p)=>({...city,c,p,stage:stages.at(-1),golden:true,festival:true,
    build:'Werkstatt',work:6,buildCost:20,wonders,
    buildings:['Markt','Palast','Tempel','Festplatz','Brunnen','Stadtmauer']}))
  const state=JSON.stringify(pieces)
  const {group,animate}=scene(...pieces)
  assert.ok(group.children.length<=20)
  const first=snapshot(group)
  animate(1,null,'night')
  assert.notDeepEqual(first,snapshot(group))
  animate(1,null,'night',true)
  assert.ok(group.children.some(m=>!m.visible))
  animate(0,null,'night')
  assert.deepEqual(first,snapshot(group))
  assert.equal(JSON.stringify(pieces),state)
})
