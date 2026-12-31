import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../ui/vendor/three.module.js'
import {models} from '../ui/world-models.js'
import {workerEffect, resources, visibleResources, visibleRoads, partnerDeals, tradeLinks, terms} from '../ui/resources.mjs'

test('worker panel separates masonry from ore and salt yields', () => {
  for (const stone of ['Stein', 'Marmor']) {
    assert.match(workerEffect('QUARRY', stone), /[+]2 Arbeit.*Stadtmauer/)
  }
  assert.match(workerEffect('MINE', 'Kupfer'), /[+]1 Arbeit, [+]1 Gold.*Wachen/)
  assert.equal(workerEffect('QUARRY', 'Salz'), '+1 Arbeit, +1 Gold')
  assert.equal(workerEffect('MINE', 'Gold'), '+1 Arbeit, +1 Gold')
})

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
  for (const name of ['Fischschwarm','Perlenbänke','Korallenriffe','Thunfisch','Meersalz']) assert.ok(resources[name])
  assert.equal(values.length,24)
  assert.equal(new Set(values).size,values.length)
  const kinds = ['FARM','MINE','IRRIGATION','QUARRY','LUMBER_CAMP','TRADING_POST','PASTURE','FISHERY','PEARL_DIVER','SALT_WORKS','ORCHARD','WORKS']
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

test('Desert mine roads place a visible NE node and skirt the mine model', async () => {
  const {buildRoadMeshes} = await import('../ui/world-roads.mjs')
  const cells = [
    {x: 0, z: 0, kind: 'Wüste'},
    {x: 1.73, z: 0, kind: 'Aue'},
    {x: -1.73, z: 0, kind: 'Wüste'},
  ]
  // 1. Isolated road tile with MINE on desert
  const isoGroup = new T.Group()
  buildRoadMeshes(T, isoGroup, {
    me: 'A', pieces: [], economy: {tech: []},
    improvements: {0: {kind: 'MINE'}},
    roads: {0: {civ: 'A'}},
  }, cells, () => 0, [cells[0]])
  const isoMesh = isoGroup.children.find(m => m.userData?.roadType === 'dirt')
  assert.ok(isoMesh)
  const isoPos = isoMesh.geometry.attributes.position.array
  assert.ok(isoPos.every(Number.isFinite))
  let hasRaisedNeNode = false
  let minY = Infinity
  for (let i = 0; i < isoPos.length; i += 3) {
    const x = isoPos[i], y = isoPos[i + 1], z = isoPos[i + 2]
    if (y < minY) minY = y
    if (x > 0.18 && z < -0.18 && y >= 0.05) hasRaisedNeNode = true
  }
  assert.ok(minY > 0.01, `expected road lift > 0.01, got ${minY}`)
  assert.ok(hasRaisedNeNode, 'expected isolated mine road node at free NE rim')
  assert.equal(isoMesh.material.polygonOffsetFactor, -2)
  assert.equal(isoMesh.material.polygonOffsetUnits, -4)

  // 2. Connected road passing through desert MINE tile reaches both hex edges
  const connGroup = new T.Group()
  buildRoadMeshes(T, connGroup, {
    me: 'A', pieces: [], economy: {tech: []},
    improvements: {0: {kind: 'MINE'}},
    roads: {0: {civ: 'A'}, 1: {civ: 'A'}, 2: {civ: 'A'}},
  }, cells, () => 0, [cells[0], cells[1], cells[2]])
  const connMesh = connGroup.children.find(m => m.userData?.roadType === 'dirt')
  assert.ok(connMesh)
  const connPos = connMesh.geometry.attributes.position.array
  assert.ok(connPos.every(Number.isFinite))
  let maxAbsX = 0
  for (let i = 0; i < connPos.length; i += 3) {
    maxAbsX = Math.max(maxAbsX, Math.abs(connPos[i]))
  }
  assert.ok(maxAbsX >= 1.73, `expected road spokes reaching neighbor tiles, got ${maxAbsX}`)
})

test('road ribbons face the camera above the map and share the full mine-side seam', async () => {
  const {buildRoadMeshes} = await import('../ui/world-roads.mjs')
  const neighbor = k => ({
    x: Math.cos(k*Math.PI/3)*Math.sqrt(3),
    z: Math.sin(k*Math.PI/3)*Math.sqrt(3),
    kind: 'W\u00fcste',
  })
  for (let i=0; i<6; i++) for (let j=i+1; j<6; j++) {
    const cells = [neighbor(i), {x:0, z:0, kind:'W\u00fcste'}, neighbor(j)]
    const group = new T.Group()
    buildRoadMeshes(T, group, {
      improvements: {1:{kind:'MINE'}},
      roads: {0:{}, 1:{paved:true}, 2:{}},
    }, cells, (x,z) => 0.1*x + 0.06*z, cells)
    assert.equal(group.children.length, 2)
    const seams = group.children.map(({geometry}) => {
      const pos = geometry.attributes.position
      const idx = geometry.index.array
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i], b = idx[i+1], c = idx[i+2]
        const up = (pos.getZ(b)-pos.getZ(a)) * (pos.getX(c)-pos.getX(a))
                 - (pos.getX(b)-pos.getX(a)) * (pos.getZ(c)-pos.getZ(a))
        assert.ok(up > 0, 'road surface must not be culled from above')
      }
      const edge = []
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i)
        if ([cells[0],cells[2]].some(q => Math.abs(x*q.x + z*q.z - 1.5) < 1e-6 && Math.hypot(x - q.x/2, z - q.z/2) < 0.35)) {
          edge.push([x, pos.getY(i), pos.getZ(i)])
        }
      }
      return edge.sort((a,b) => a[0]-b[0] || a[2]-b[2])
    })
    assert.ok(seams[0].length >= 10)
    assert.deepEqual(seams[0], seams[1])
  }
})
