// Visual-only, reproducible scenery. Sample only the terrain supplied by the viewer.
import {birds} from './world-birds.js'
import {grove} from './world-grove.js?v=flight'

export function nature(T, group, cells, height, library) {
  const {plant,finish} = grove(T,library,group)
  const tau = Math.PI * 2
  const transform = new T.Object3D()
  const color = new T.Color()
  const batches = new Map()
  const details = []
  const material = new T.MeshStandardMaterial({flatShading: true, roughness: .92, side: T.DoubleSide})
  const box = new T.BoxGeometry()
  const crown = new T.IcosahedronGeometry(1, 0)
  const stone = new T.DodecahedronGeometry(1, 0)
  const trunk = new T.CylinderGeometry(.7, 1, 1, 6)
  const column = new T.CylinderGeometry(.86, 1, 1, 10)
  const shard = new T.OctahedronGeometry()
  const seed = new T.OctahedronGeometry()
  function facets(vertices, indices) {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geom.setIndex(indices)
    geom.computeVertexNormals()
    return geom
  }
  // Folded, arched leaf with its stem at the local origin.
  const frond = facets([
    0,0,0, .35,.12,-.13, .35,.18,0, .35,.12,.13,
    .72,.08,-.09, .72,.12,0, .72,.08,.09, 1,-.16,0
  ], [0,1,2, 0,2,3, 1,4,2, 4,5,2, 2,5,3, 3,5,6, 4,7,5, 5,7,6])
  let state, memory
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const pick = items => items[Math.floor(random() * items.length)]
  function place(geometry, tint, x,y,z, sx,sy,sz, yaw=0, tilt=0, roll=0) {
    if (!batches.has(geometry)) batches.set(geometry, [])
    transform.position.set(x,y,z)
    transform.scale.set(sx,sy,sz)
    transform.rotation.set(tilt,yaw,roll,'YXZ')
    transform.updateMatrix()
    color.set(tint).multiplyScalar((memory ? .4 : 1) * (.86 + random() * .24))
    if (memory) color.lerp(new T.Color(0x485763), .45)
    batches.get(geometry).push([transform.matrix.clone(), color.clone()])
  }

  function tree(x,y,z,s,cypress) {
    place(trunk,0x684627,x,y+.13*s,z,.029*s,.36*s,.03*s)
    if (cypress) {
      place(crown,pick([0x31582c,0x315e3d,0x426320]),x,y+.32*s,z,.1*s,.3*s,.11*s,random()*tau)
      place(crown,0x618035,x,y+.49*s,z,.063*s,.19*s,.064*s)
    } else {
      place(stone,pick([0x426823,0x235932,0x597922]),x,y+.24*s,z,.188*s,.167*s,.19*s,random()*tau,.3)
      const a = random()*tau
      for (let j=0;j<3;j++) {
        const angle = a+j*tau/3
        place(crown,pick([0x709b2a,0x60892d,0x9cad34,0x4f8135]),
          x+.084*s*Math.cos(angle),y+(.31+random()*.075)*s,z+.084*s*Math.sin(angle),
          .132*s,.125*s,.14*s,angle)
      }
    }
  }

  function palm(x,y,z,s) {
    const angle = random()*tau
    place(trunk,0x855627,x,y+.19*s,z,.025*s,.48*s,.025*s,angle,0,-.14)
    x += .061*s*Math.cos(angle)
    z -= .061*s*Math.sin(angle)
    for (let i=0;i<10;i++) {
      const length = (.23+random()*.11)*s
      place(frond,i%2 ? 0x92ac31 : 0x447626,x,y+.42*s,z,
        length,length,length,angle+i*2.4,0,i%2 ? .27 : -.31)
    }
  }

  function ruins(cell) {
    const a = random()*1.5-.75
    const c = Math.cos(a), s = Math.sin(a)
    const x = cell.x, z = cell.z-(cell.occupied ? .48 : .12)
    const base = height(x,z)
    if (base < .01) return
    const tone = pick([0xfbe0b6,0xe6c398,0xffedc4])
    place(box,0xb98d61,x,base-.035,z,.99,.14,.4,a)
    place(box,tone,x,base+.048,z,.93,.055,.34,a)
    const gap = .255
    const h = .32+random()*.15
    for (let i=0;i<4;i++) {
      const dx = (i-1.5)*gap
      const px=x+c*dx, pz=z-s*dx
      const tall = i<2
      const size = tall ? h : .065+random()*.17
      place(box,0xe4c499,px,base+.09,pz,.16,.045,.16,a)
      place(column,tone,px,base+.11+size/2,pz,.068,size,.068,a)
      if (tall) place(box,tone,px,base+.13+h,pz,.16,.045,.16,a)
    }
    place(box,tone,x-c*gap,base+.19+h,z+s*gap,.49,.08,.17,a)
    place(box,0xf2daac,x-c*gap,base+.24+h,z+s*gap,.52,.025,.19,a)
  }

  function crops(cell) {
    const a = random()*1.4-.7
    const c = Math.cos(a), s = Math.sin(a)
    const x = cell.x + (random()-.5)*.51
    const z = cell.z + (cell.occupied ? -.52 : .12)
    const tint = pick([0xe2a02a,0xf4cb57,0xd9901e])
    for (let row=0;row<6;row++) {
      for (let i=0;i<8;i++) {
        const dx = (i-3.5)*.08, dz=(row-2.5)*.09
        const px=x+c*dx+s*dz, pz=z-s*dx+c*dz
        const y = height(px,pz)
        if (y<.025) continue
        place(box,tint,px,y+.018,pz,.081,.075,.066,a)
        place(seed,0xffdc6d,px,y+.078,pz,.024,.052,.019,a,0,.2)
      }
    }
  }

  cells.forEach((cell,index)=>{
    const kind = cell.kind
    if (!kind || kind === 'Meer') return
    state = Math.imul(index+1, 0x9e3779b1)
    memory = cell.explored
    if (cell.ruin) ruins(cell)
    const field = !cell.ruin && kind === 'Aue' && random()<.48
    if (field) crops(cell)
    if (kind==='Hügel') {
      // Broken outcrop with a thin, warm vein on the downhill face.
      const a=random()*tau
      for(let j=0;j<8;j++){
        const d=(cell.occupied ? .62 : .23)+random()*.14
        const along=(j-3.5)*.11+.13*(random()-.5)
        const x=cell.x+d*Math.cos(a)-along*Math.sin(a)
        const z=cell.z+d*Math.sin(a)+along*Math.cos(a)
        const y=height(x,z)
        if(y<.08) continue
        const s=.055+.16*random(), tilt=random()*.48
        place(stone,pick([0x694e42,0x887261,0x906749]),x,y-.025,z,s*.86,s*.81,s,-a,tilt,.25)
        if(j%3!==0) place(shard,pick([0xe5a63c,0xffcf65]),x,y+s*.56,z,s*.44,.027,s*.73,-a,tilt,.23)
      }
    }
    const woodland = library?.has('CommonTree_5') && kind==='Forst'
    const count = woodland ? 12 : cell.delta ? 13 : {Forst:23,Hügel:5,Aue:6,Fluss:7,Wüste:4,Gebirge:12,Salzpfanne:4,Sumpf:9}[kind] || 0
    for (let i=0;i<count;i++) {
      // Golden-angle distribution with jitter avoids rectangular rows and repeated silhouettes.
      const a = i*2.4+random()*.85
      const r = .86*Math.sqrt((i+random())/count)
      if ((cell.occupied && r<.52) || ((kind==='Fluss'||field||cell.ruin) && r<.55)) continue
      const x = cell.x+r*Math.cos(a), z = cell.z+r*Math.sin(a)
      const y = height(x,z)
      if (y<.016) continue
      const scale = .65+random()*.62
      if (woodland) {
        const pine = (index%5===0 || i%5===2)
        const model = pine ? 'Pine_5' : i%2 ? 'CommonTree_5' : 'CommonTree_3'
        const shade = pine ? 0x96dabb : pick([0xbfe37d,0xc0e6a3,0xffed91,0x93d68f])
        if(!plant(model,x,y,z,(pine ? .82 : .76)*scale,a,memory,shade)) tree(x,y,z,scale,pine)
      }
      else if (kind==='Forst') tree(x,y,z,scale,random()<.22)
      else if ((kind==='Fluss' && (!cell.delta || i%3===0)) || (kind==='Wüste' && i===3 && random()<.23)) palm(x,y,z,scale)
      else if (kind==='Aue' && i%3===0) tree(x,y,z,scale*.86,true)
      else if (kind==='Salzpfanne') {
        for (let j=0;j<5;j++) {
          const angle = j*tau/5
          place(shard,pick([0xfef5e7,0xa6e3ec,0xffefda]),x+.054*Math.cos(angle),y+.025,z-.054*Math.sin(angle),
            .049,.07+random()*.115,.045,angle,0,-.48)
        }
      } else if (kind==='Sumpf' || cell.delta) {
        // Schilfbüschel: dünne Halme mit schmalen Blättern, tief im feuchten Grund.
        const tuft = 4+Math.floor(random()*3)
        for (let j=0;j<tuft;j++) {
          const angle = j*tau/tuft+random()*.6
          const stalk = .14+random()*.13
          const px = x+.045*Math.cos(angle), pz = z-.045*Math.sin(angle)
          place(trunk,pick([0x6c7c44,0x8a914d,0x59683b]),px,y+stalk/2,pz,.013,stalk,.013,angle,0,(random()-.5)*.34)
          place(shard,pick([0x8e9b52,0xa6ab63]),px,y+stalk+.008,pz,.017,.048,.013,angle,0,.26)
        }
      } else {
        const size = (kind==='Gebirge' ? .086 : .067)*scale
        const tint = kind==='Gebirge' ? (y>1.3 ? 0xc3bdb3 : 0x867869) : kind==='Aue' ? 0x8eaa32 : 0xc89255
        if (!(kind==='Gebirge' && i%3===0 && y<1.28 &&
            plant('Rock_Medium_2',x,y-.025,z,scale*.21,a,memory))) {
          place(stone,tint,x,y,z,size,size*(.4+random()),size*.78,a,.32)
        }
      }
    }
    if (!library || !['Forst','Aue','Fluss','Sumpf'].includes(kind)) return
    // Edge plantings leave space for cities, ruins, crops and selectable figures.
    const n = kind==='Forst' ? 13 : 10
    for(let i=0;i<n;i++) {
      const angle=i*2.4+random()*.5
      const r=.55+random()*.3
      const x=cell.x+r*Math.cos(angle), z=cell.z+r*Math.sin(angle)
      const y=height(x,z)
      if(y<.055 || (cell.city && r<.75) || (field && r<.68)) continue
      const s=.8+random()*.4
      if(i<2) plant('Bush_Common_Flowers',x,y,z,.22*s,angle,memory,0xc3eb85,1.25)
      else if(i%3===0) plant('Fern_1',x,y,z,.14*s,angle,memory,0x98d89d,2)
      else if(i%3===1) plant('Flower_3_Group',x,y,z,.15*s,angle,memory,0xcbeb85,2)
      else plant('Grass_Common_Short',x,y,z,.12*s,angle,memory,0xc5de89,2)
    }
  })
  const updateGrove=finish()
  for (const [geometry, items] of batches) {
    const mesh = new T.InstancedMesh(geometry,material,items.length)
    items.forEach(([matrix,col],i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,col)
    })
    mesh.castShadow = geometry!==seed
    mesh.receiveShadow = true
    if (geometry===seed) details.push(mesh)
    group.add(mesh)
  }

  const fly=birds(T,group,cells,height)
  return (time,zoom=1,camera,season)=>{
    if(camera) updateGrove(camera,zoom,season,time)
    for (const item of details) item.visible=zoom>1.3
    fly(time,zoom)
  }
}
