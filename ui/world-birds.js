// A flock shares three instanced meshes. Birds face +Z in local space.
// Shoulder and wrist pivot separately, so the tips trail the upstroke.
export function birds(T, group, cells, height) {
  const tau = 2 * Math.PI
  const wet = c => c.kind === 'Fluss' || c.kind === 'Meer'
  const known = cells.filter(c => !c.explored && wet(c))
  if (!known.length) return () => {}
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
  const river = known.filter(c => c.kind === 'Fluss')
  const coast = known.filter(c => c.kind === 'Meer' &&
    cells.some(n => n.kind && !n.explored && !wet(n) && distance(n,c)<1.8))
  const centers = []
  for (const list of [river,coast,known]) {
    // Start near the middle of the river, then space colonies along the coast.
    for (let i=0; i<list.length && centers.length<3; i++) {
      const c=list[(Math.floor(list.length/2)+i)%list.length]
      if (centers.every(o=>distance(o,c)>8)) centers.push(c)
    }
  }

  const white=0xfffae7, shadow=0xd6dce1, black=0x18202d, amber=0xe69953
  // Build each part once, using per-vertex colours to avoid material switches.
  function part(build, count) {
    const pos=[], colors=[], idx=[]
    function v(x,y,z,tint) {
      pos.push(x,y,z)
      new T.Color(tint).toArray(colors,colors.length)
      return pos.length/3-1
    }
    function strip(a,b,c,d) { idx.push(a,b,c,c,b,d) }
    build(v,strip)
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geom.setIndex(idx)
    geom.computeVertexNormals()
    const mesh=new T.InstancedMesh(geom,new T.MeshLambertMaterial({
      vertexColors:true,side:T.DoubleSide
    }),count)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=true
    mesh.frustumCulled=false
    group.add(mesh)
    return mesh
  }
  const count=centers.length*5
  const body=part((v,strip)=>{
    // Ring profiles [noseward position, height, half-width, half-height].
    function tube(profile, tint, x=0, sides=8) {
      let last
      for(const [z,y,w,h] of profile){
        const ring=[]
        for(let i=0;i<sides;i++){
          const a=tau*i/sides
          ring.push(v(x+w*Math.cos(a),y+h*Math.sin(a),z,tint))
        }
        if(last) for(let i=0;i<sides;i++){
          const j=(i+1)%sides
          strip(last[i],last[j],ring[i],ring[j])
        }
        last=ring
      }
    }
    tube([[-.165,.008,.01,.004],[-.10,.004,.03,.021],[-.038,0,.048,.041],
      [.03,.003,.046,.039],[.074,.013,.028,.023],[.098,.023,.016,.016]],white)
    tube([[.075,.013,.019,.018],[.114,.033,.014,.014],[.15,.037,.011,.012],
      [.182,.031,.013,.013]],white)
    tube([[.167,.032,.011,.012],[.183,.033,.021,.022],[.20,.032,.019,.016],
      [.215,.026,.008,.009]],black)
    tube([[.203,.031,.009,.009],[.232,.026,.007,.006],[.255,.016,.005,.005],
      [.276,.002,.003,.003],[.286,-.011,.001,.001]],black,0,6)
    for (const side of [-1,1]) {
      tube([[.188,.036,.001,.001],[.192,.036,.004,.004],[.196,.036,.001,.001]],amber,side*.019,5)
      tube([[-.249,-.023,.001,.001],[-.217,-.024,.005,.004],[-.076,-.012,.004,.004]],black,side*.012,5)
      strip(v(0,.01,-.107,white),v(side*.024,.01,-.102,white),
        v(0,.007,-.186,shadow),v(side*.039,0,-.17,shadow))
    }
  },count)
  const wrist=.167
  function airfoil(v,strip,sections) {
    let last
    for (const [x,y,front,rear,tint] of sections) {
      const row=[v(x,y,front,tint),v(x,y+.012,(front+rear)*.5,tint),v(x,y-.006,rear,tint)]
      if(last) for(let i=0;i<2;i++) strip(last[i],row[i],last[i+1],row[i+1])
      last=row
    }
  }
  const arms=part((v,strip)=>{
    airfoil(v,strip,[[0,0,.047,-.076,white],[.088,.019,.061,-.099,white],
      [wrist,0,.074,-.057,white]])
    for (let i=0;i<6;i++) {
      const x=.034+i*.021, y=.016*Math.sin(x/wrist*Math.PI)
      const z=-.119+.042*(i/6)**2
      strip(v(x,y,-.04,white),v(x+.028,y,-.04,white),
        v(x+.009,y-.011,z,shadow),v(x+.026,y-.009,z+.004,white))
    }
  },count*2)
  const tips=part((v,strip)=>{
    airfoil(v,strip,[[0,0,.074,-.057,white],[.071,.003,.051,-.063,white],
      [.113,.001,.025,-.054,black],[.144,-.005,-.004,-.043,black]])
    for(let i=0;i<7;i++){
      const u=i/6, x=.06+.036*u, z=-.042+.089*u
      const endX=.103+.087*Math.sin(u*2.15), endZ=-.112+.118*u
      strip(v(x,0,z,black),v(x+.005,0,z+.022,black),
        v(endX,-.014,endZ,black),v(endX+.002,-.009,endZ+.009,black))
    }
  },count*2)

  const paths=centers.map((c,i)=>{
    const angle=c.kind==='Fluss'?Math.PI/2:i*1.72
    const points=Array.from({length:12},(_,k)=>{
      const a=tau*k/12, dx=3.45*Math.cos(a), dz=1.95*Math.sin(a)+.43*Math.sin(2*a)
      return new T.Vector3(c.x+dx*Math.cos(angle)-dz*Math.sin(angle),
        1.64+.26*Math.cos(a*2+i),c.z+dz*Math.cos(angle)+dx*Math.sin(angle))
    })
    return new T.CatmullRomCurve3(points,true)
  })
  const frame=new T.Object3D(), joint=new T.Object3D(), hand=new T.Object3D()
  frame.add(joint)
  joint.add(hand)
  hand.position.x=wrist
  const forward=new T.Vector3(), position=new T.Vector3(), turn=new T.Vector3()
  return time=>{
    let n=0
    paths.forEach((path,i)=>{
      const lead=(time*(.044+i*.003)+i*.31+.14)%1
      for(let j=0;j<5;j++){
        const rank=Math.ceil(j/2), side=j%2 ? 1 : -1
        const u=(lead+1-.032*rank)%1
        path.getPointAt(u,position)
        path.getTangentAt(u,forward)
        path.getTangentAt((u+.014)%1,turn)
        const offset=side*rank*(.54+.044*Math.sin(time*.7+i))
        position.x+=offset*forward.z
        position.z-=offset*forward.x
        // Fade at the boundary of known airspace, never following hidden features.
        let range=Infinity
        for(const c of cells){
          if(!c.kind || c.explored) continue
          const d=(c.x-position.x)**2+(c.z-position.z)**2
          if(d<range) range=d
        }
        if(range>1.32) continue
        const phase=time*(8.1+.13*j)+j*2.41+i
        const beat=T.MathUtils.smoothstep(Math.sin(time*1.28+j*.44+i),-.42,.48)
        const bank=T.MathUtils.clamp((turn.x*forward.z-turn.z*forward.x)*2.1,-.49,.49)
        const flap=.135+beat*.55*Math.sin(phase)
        const size=(.82+.04*(j%3))*(1-T.MathUtils.smoothstep(range,.92,1.32))
        position.y=Math.max(position.y,height(position.x,position.z)+.68)+.06*rank-.027*beat*Math.sin(phase)
        frame.position.copy(position)
        frame.rotation.set(-forward.y,Math.atan2(forward.x,forward.z),-bank,'YXZ')
        frame.scale.setScalar(size)
        frame.updateMatrixWorld()
        body.setMatrixAt(n,frame.matrixWorld)
        for(let k=0;k<2;k++){
          joint.scale.x=k?1:-1
          joint.rotation.z=k?flap:-flap
          hand.rotation.z=-.135-.39*beat*Math.cos(phase)
          hand.rotation.x=.14*beat*Math.cos(phase)
          joint.updateMatrixWorld(true)
          arms.setMatrixAt(2*n+k,joint.matrixWorld)
          tips.setMatrixAt(2*n+k,hand.matrixWorld)
        }
        n++
      }
    })
    body.count=n
    arms.count=tips.count=n*2
    for(const mesh of [body,arms,tips]) mesh.instanceMatrix.needsUpdate=true
  }
}
