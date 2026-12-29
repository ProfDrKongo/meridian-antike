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

test('Curved dirt and paved Roman roads detect flags and Reichsstraße fallback', async () => {
  const {isPavedRoad} = await import('../ui/world-roads.mjs')
  assert.equal(isPavedRoad({civ:'A'}, {me:'A', economy:{tech:[]}}), false)
  assert.equal(isPavedRoad({civ:'A', road_level:2}, {me:'A', economy:{tech:[]}}), true)
  assert.equal(isPavedRoad({civ:'A', paved:true}, {me:'A', economy:{tech:[]}}), true)
  assert.equal(isPavedRoad({civ:'A', roman_road:true}, {me:'A', economy:{tech:[]}}), true)
  assert.equal(isPavedRoad({civ:'A'}, {me:'A', economy:{tech:['Reichsstraße']}}), true)
  assert.equal(isPavedRoad({civ:'B'}, {me:'A', economy:{tech:['Reichsstraße']}}), false)

  const cells = [
    {x:0, z:0, kind:'Aue', city:true},
    {x:1.73, z:0, kind:'Aue'},
    {x:3.46, z:0, kind:'Aue'},
  ]
  const group = new T.Group()
  models(T, group, {
    me:'A', pieces:[], economy:{tech:[]},
    roads:{1:{civ:'A'}, 2:{civ:'A', road_level:2}},
  }, cells, ()=>0)
  const roadMeshes = group.children.filter(m => m.userData?.roadType)
  assert.equal(roadMeshes.length, 2)
  for (const mesh of roadMeshes) {
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.uv.array.every(Number.isFinite))
    assert.ok(mesh.geometry.index.count > 0)
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
  }
})

test('Caravan routes follow only unbroken real roads with no cosmetic beam strips', async () => {
  const {routes} = await import('../ui/world-routes.js')
  const cells = [
    {x:0, z:0, kind:'Aue', city:true},
    {x:1.73, z:0, kind:'Aue'},
    {x:3.46, z:0, kind:'Aue', city:true},
  ]
  const baseData = {
    me:'A', colors:{A:'#154ec0'}, economy:{tech:[]},
    pieces:[{id:'c0', k:'Stadt', p:0, c:'A'}, {id:'c2', k:'Stadt', p:2, c:'A'}],
    wars:[], tradeLinks:{}, tradeCooldowns:{},
  }
  // Without real roads: no beams, no caravans.
  const emptyGroup = new T.Group()
  routes(T, emptyGroup, {...baseData, roads:{}}, cells, ()=>0)
  assert.equal(emptyGroup.children.length, 0)

  // Broken road chain (gap on cell 1): still no caravans.
  const gapGroup = new T.Group()
  routes(T, gapGroup, {...baseData, roads:{0:{civ:'A'}}}, cells, ()=>0)
  assert.equal(gapGroup.children.length, 0)

  // Unbroken real road chain (cell 1 connects cities 0 and 2): caravans appear on the road crown.
  const roadGroup = new T.Group()
  const animate = routes(T, roadGroup, {...baseData, roads:{1:{civ:'A'}}}, cells, ()=>0)
  animate(0.5)
  assert.ok(roadGroup.children.length > 0)
  // Expect only caravan body parts (3 camels x 9 parts = 27), no road beam segments.
  const totalParts = roadGroup.children.reduce((sum, m) => sum + m.count, 0)
  assert.equal(totalParts, 27)
})
