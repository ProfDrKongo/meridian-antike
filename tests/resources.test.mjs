import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {resources, visibleResources, visibleRoads, partnerDeals, tradeLinks, terms} from '../ui/resources.mjs'

test('Resource overlay and roads never include hidden or remembered cells', () => {
  const cells = [{kind:'Forst'},{kind:'Aue',explored:true},{},{kind:'Hügel'}]
  assert.deepEqual(visibleResources(cells,{0:'Holz',1:'Schafe',2:'Gold',9:'Eisen'}),[['0','Holz']])
  assert.deepEqual(visibleRoads(cells,{0:{kind:'ROAD'},3:{kind:'MINE'}},{0:{},1:{},2:{},3:{}}),
    [cells[0],cells[3]])
  assert.deepEqual(visibleRoads(cells,{}, {3:{pillaged:true}}),[])
})

test('Contract display respects payment direction, active links and both partners', () => {
  const offer = {seller:'A',buyer:'B',give:'Salz',take:'Gold',active:false}
  const contract = {seller:'D',buyer:'A',give:'Gold',take:'Pferde',active:true}
  const records = [offer,contract]
  assert.deepEqual(tradeLinks(records), {AD:true})
  assert.deepEqual(partnerDeals(records,'A','D'),[contract])
  assert.deepEqual(partnerDeals(records,'B','A'),[offer])
  assert.match(terms(offer),/Salz → 3 Gold einmalig/)
  assert.match(terms(offer,true),/^3 Gold einmalig → .*Salz/)
  assert.match(terms(contract),/Gold → .*Pferde/)
})

test('Instanced resource models coexist with improvements and independent roads', () => {
  const values = Object.values(resources)
  assert.equal(values.length,19)
  assert.equal(new Set(values).size,19)
  const kinds = ['FARM','MINE','IRRIGATION','QUARRY','LUMBER_CAMP','TRADING_POST','PASTURE','FISHERY','ORCHARD','WORKS']
  const deposits = Object.fromEntries(Object.keys(resources).map((name,i)=>[i,name]))
  const cells = Array.from({length:values.length+kinds.length},(_,i)=>({x:i*1.73,z:0,kind:'Aue'}))
  function scene(data){
    const group = new T.Group()
    const animate = models(T,group,{pieces:[],...data},cells,()=>0)
    animate(1)
    assert.ok(group.children.length<=9)
    for(const mesh of group.children) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    return group.children.reduce((sum,m)=>sum+m.count,0)
  }
  for(const kind of kinds) assert.ok(scene({improvements:{0:{kind}}})>0,kind)
  const improvements=Object.fromEntries(kinds.map((kind,i)=>[i+values.length,{kind}]))
  const data = {resources:deposits,improvements}
  const total=scene(data)
  assert.ok(total>scene({improvements}))
  assert.ok(scene({...data,roads:{19:{},20:{}}})>total)
})
