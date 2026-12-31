import {visibleRoads} from './resources.mjs?v=marine1'
import {isPavedRoad,roadSurface} from './world-roads.mjs?v=roads3'

// Cosmetic traffic uses only cells, cities, and real built roads in the current visible frame.
export function routes(T, group, data, cells, height) {
  const towns=data.pieces.filter(p=>p.k==='Stadt' && cells[p.p]?.kind && !cells[p.p].explored)
  if (!towns.length) return ()=>{}
  const visible=c=>c.kind && !c.explored
  const neighbors=cells.map(c=>cells.flatMap((q,i)=>
    q!==c && visible(q) && Math.hypot(q.x-c.x,q.z-c.z)<1.76 ? [i] : []))
  const wood='#80401b', cedar='#bb7540', linen='#fff2c2', gold='#ffbd40'
  const shapes=new Map(), transforms=[]
  const local=new T.Object3D()
  let rig=null
  function vehicle(move) {
    rig=new T.Object3D()
    transforms.push([rig,move])
  }
  function part(shape,color,x,y,z,w,h,d,yaw=0,roll=0) {
    local.position.set(x,y,z)
    local.scale.set(w,h,d)
    local.rotation.set(0,yaw,roll,'YXZ')
    local.updateMatrix()
    if(!shapes.has(shape)) shapes.set(shape,[])
    shapes.get(shape).push({color,matrix:local.matrix.clone(),rig})
  }
  const box=(...args)=>part('box',...args)
  const oval=(...args)=>part('oval',...args)
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})
  const yaw=(a,b)=>Math.atan2(a.z-b.z,b.x-a.x)
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
  const level=p=>height(p.x,p.z)
  function beam(a,b,ya,yb,width,thick,color) {
    const mid=lerp(a,b,.5), len=distance(a,b)
    box(color,mid.x,(ya+yb)/2,mid.z,Math.hypot(len,yb-ya)+.012,thick,width,yaw(a,b),Math.atan2(yb-ya,len))
  }
  const harbors=new Set()
  for (const city of towns) {
    const i=neighbors[city.p].find(i=>cells[i].kind==='Meer' && !harbors.has(i))
    if(i===undefined) continue
    harbors.add(i)
    const a=cells[city.p], b=cells[i], angle=yaw(a,b)
    const color=data.colors[city.c] || gold
    rig=null
    const quay=lerp(a,b,.72)
    const deck=Math.max(.10,level(quay)+.04)
    const ramp=lerp(a,b,.31)
    beam(ramp,quay,level(ramp)+.04,deck,.19,.04,cedar)
    for(let n=0;n<6;n++) {
      const q=lerp(a,b,.60+n*.026)
      box(n%2?cedar:'#cd8d54',q.x,deck,q.z,.043,.043,.48,angle)
      if(n===0 || n===5) for(const side of [-.21,.21]) {
        box(wood,q.x+side*Math.sin(angle),deck/2,q.z+side*Math.cos(angle),.046,deck+.19,.046)
      }
    }
    const tent=lerp(a,b,.56)
    for(const side of [-.12,.12]) box(wood,tent.x+side*Math.sin(angle),deck+.1,tent.z+side*Math.cos(angle),.025,.22,.025)
    for(let n=-2;n<=2;n++) {
      const s=.066*n
      box(n%2?linen:color,tent.x+s*Math.sin(angle),deck+.21,tent.z+s*Math.cos(angle),.2,.03,.067,angle)
    }
    // A ship only sails to contiguous visible water. In a small cove it rocks at anchor.
    const dest=neighbors[i].map(j=>cells[j]).filter(c=>c.kind==='Meer' && distance(c,a)>2)
      .find(c=>[.25,.5,.75].every(t=>level(lerp(b,c,t))===0))
    vehicle((o,time)=>{
      const phase=time*.28+i
      const p=dest?lerp(b,dest,.44-.43*Math.cos(phase)):b
      o.position.set(p.x,.057+.014*Math.sin(time*2.7+i),p.z)
      o.rotation.set(.075*Math.sin(time*2+i),dest?yaw(b,dest)+Math.PI*.5*(1-Math.tanh(6*Math.sin(phase))):angle+.12*Math.sin(phase),0,'YXZ')
    })
    oval(wood,0,0,0,.62,.16,.22)
    box(cedar,0,.047,0,.48,.042,.18)
    for(const sign of [-1,1]) {
      box(wood,.25*sign,.068,0,.14,.065,.115,0,sign*.55)
      box(gold,0,.055,sign*.095,.47,.018,.018)
    }
    box(wood,0,.25,0,.022,.5,.022)
    box(wood,0,.43,0,.024,.024,.41)
    box(color,.06,.49,0,.16,.06,.025)
    for(let j=0;j<7;j++){
      const u=j/6
      box(j===1||j===5?color:linen,.07*Math.sin(u*Math.PI),.414-u*.248,0,.025,.048,.36-.08*u,0,.68*Math.cos(u*Math.PI))
    }
  }

  // Caravans follow ONLY unbroken chains of real built roads (w["roads"] / ROAD improvements).
  // No cosmetic road beams are drawn, and no path is routed over unbuilt tiles.
  const indexOf=new Map(cells.map((c,i)=>[c,i]))
  const realRoads=visibleRoads(cells,data.improvements,data.roads)
  const roadIndices=new Set()
  const roadLift=new Map()
  for(const cell of realRoads){
    const idx=indexOf.get(cell)
    if(idx==null) continue
    roadIndices.add(idx)
    const entry=(data.roads?.[idx] && !data.roads[idx].pillaged)
      ? data.roads[idx]
      : (data.roads?.[String(idx)] && !data.roads[String(idx)].pillaged)
        ? data.roads[String(idx)]
        : (data.improvements?.[idx] || data.improvements?.[String(idx)] || null)
    // Match the crown lifts defined in ui/world-roads.mjs (dirt: 0.040, roman: 0.062).
    roadLift.set(idx,isPavedRoad(entry,data)?0.062:0.040)
  }
  function liftAt(aIdx,bIdx,t){
    const la=roadLift.get(aIdx)
    const lb=roadLift.get(bIdx)
    if(la!=null && lb!=null) return la+(lb-la)*t
    return la??lb??0.040
  }

  const paths=[]
  if(roadIndices.size){
    for(let n=0;n<towns.length;n++) for(const end of towns.slice(n+1)){
      const start=towns[n], key=[start.c,end.c].sort().join('')
      const inWar=data.wars?.some(pair=>pair.includes(start.c)&&pair.includes(end.c))
      if(inWar) continue
      const hasContract=Boolean(data.tradeLinks?.[key])
      const hasTrade=Boolean(data.tradeCooldowns?.[key] || hasContract)
      if(start.c!==end.c && !hasTrade) continue
      // Only traverse tiles with an unbroken real road (city tile itself may touch an adjacent road).
      const queue=[start.p], prev=new Map([[start.p,null]])
      for(const i of queue){
        if(prev.has(end.p)) break
        for(const j of neighbors[i]){
          if(prev.has(j)) continue
          const isEndpoint=j===end.p
          if(!isEndpoint && !roadIndices.has(j)) continue
          if(isEndpoint && !roadIndices.has(i) && !roadIndices.has(j)) continue
          prev.set(j,i)
          queue.push(j)
        }
      }
      if(!prev.has(end.p)) continue
      const path=[]
      for(let i=end.p;i!==null;i=prev.get(i)) path.unshift(i)
      paths.push({path,start,end,contract:hasContract,trade:hasTrade})
    }
  }
  const roots=new Map()
  function root(i){while(roots.has(i)) i=roots.get(i);return i}
  for(const {path,start,end} of paths.sort((a,b)=>Number(b.contract)-Number(a.contract)||Number(b.trade)-Number(a.trade)||a.path.length-b.path.length)){
    if(root(start.p)===root(end.p)) continue
    roots.set(root(start.p),root(end.p))
    for(let j=0;j<3;j++){
      vehicle((o,time)=>{
        const length=path.length-1, phase=(time*.24+start.p+j*.19)%(2*length)
        const d=Math.min(phase,length*2-phase), i=Math.min(Math.floor(d),length-1)
        const t=d-i
        const aIdx=path[i], bIdx=path[i+1]
        const a=cells[aIdx], b=cells[bIdx], p=lerp(a,b,t)
        o.position.set(p.x,roadSurface(level(p))+liftAt(aIdx,bIdx,t)+.008*Math.sin(time*10+j),p.z)
        o.rotation.y=yaw(a,b)+(phase>length?Math.PI:0)
      })
      const hide=j===1?'#824821':'#b87639'
      oval(hide,0,.132,0,.225,.124,.103)
      oval(hide,.097,.192,0,.073,.152,.069,0,-.39)
      oval(hide,.142,.25,0,.093,.058,.056)
      for(const x of [-.068,.068]) for(const z of [-.034,.034])
        box(hide,x,.063,z,.022,.12,.021,0,x*z>0?.19:-.19)
      box(data.colors[start.c]||gold,-.016,.185,0,.115,.076,.157)
      box(linen,-.015,.227,0,.058,.018,.16)
    }
  }
  const batches=[]
  for(const [name,parts] of shapes){
    const geometry=name==='box'?new T.BoxGeometry():new T.IcosahedronGeometry(.5,1)
    const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({flatShading:true}),parts.length)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.frustumCulled=false
    const moving=[]
    parts.forEach(({color,matrix,rig},i)=>{
      mesh.setColorAt(i,new T.Color(color))
      if(rig) moving.push({i,matrix,rig})
      else mesh.setMatrixAt(i,matrix)
    })
    group.add(mesh)
    if(moving.length) batches.push([mesh,moving])
  }
  const m=new T.Matrix4()
  function animate(time){
    for(const [o,move] of transforms){move(o,time);o.updateMatrix()}
    for(const [mesh,moving] of batches){
      for(const {i,matrix,rig} of moving) mesh.setMatrixAt(i,m.multiplyMatrices(rig.matrix,matrix))
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  animate(0)
  return animate
}
