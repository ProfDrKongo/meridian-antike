// Transitions use the visible snapshots only. No extra engine queries.
export function motion(T, group, before, after, cells, height) {
  const prior = new Map(before.pieces.map(p => [p.id, p]))
  const shifts = new Map()
  const strikes = []
  const visible = new Set(after.tiles.map(t => t[0]))
  const attacks = after.plan.length ? after.plan.slice(before.plan.length)
    : before.plan.length ? [] : after.actions
  for (const piece of after.pieces) {
    const old = prior.get(piece.id)
    if (!old || old.p === piece.p || !visible.has(old.p) || !visible.has(piece.p)) continue
    const a = cells[old.p], b = cells[piece.p]
    if (Math.hypot(a.x-b.x,a.z-b.z)>1.8) continue
    shifts.set(piece.id, {a,b,offset:new T.Vector3()})
  }
  for (const action of attacks) {
    if (action.type !== 'ATTACK') continue
    const source = prior.get('units:'+action.unit), target = prior.get(action.target)
    if (!source || !target || !visible.has(source.p) || !visible.has(target.p)) continue
    const a = cells[source.p], b = cells[target.p]
    const ranged = Math.hypot(a.x-b.x,a.z-b.z)>1.8 || /Schütze|schütze|Schleuderer|Katapult/.test(source.k)
    const bolt = new T.Mesh(new T.ConeGeometry(.05,.46,6),new T.MeshBasicMaterial({color:0xffe6a1}))
    const sparks = new T.InstancedMesh(new T.IcosahedronGeometry(.056),new T.MeshBasicMaterial({color:0xffbb46}),14)
    sparks.frustumCulled = false
    group.add(bolt,sparks)
    strikes.push({a,b,bolt,sparks,ranged,id:source.id})
    if (!ranged && !shifts.has(source.id)) shifts.set(source.id,{a,b,attack:true,offset:new T.Vector3()})
  }
  if (!shifts.size && !strikes.length) return
  const transform = new T.Object3D()
  let start
  return (time) => {
    start ??= time
    const u = Math.min(1,(time-start)/.72)
    const f = u*u*(3-2*u)
    for (const {a,b,attack,offset} of shifts.values()) {
      const t = attack ? .63*Math.sin(Math.PI*f) : f
      const x = a.x+(b.x-a.x)*t, z = a.z+(b.z-a.z)*t
      const base = attack?a:b
      const bounce = .085*Math.abs(Math.sin(u*Math.PI*4))
      offset.set(x-base.x,height(x,z)-height(base.x,base.z)+bounce,z-base.z)
    }
    for (const {a,b,bolt,sparks,ranged} of strikes) {
      const t = Math.min(1,u*2)
      bolt.visible = ranged && t<1
      if (bolt.visible) {
        const y0=height(a.x,a.z)+.48, y1=height(b.x,b.z)+.33
        bolt.position.set(a.x+(b.x-a.x)*t,y0+(y1-y0)*t+3*t*(1-t),a.z+(b.z-a.z)*t)
        bolt.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(b.x-a.x,y1-y0+3-6*t,b.z-a.z).normalize())
      }
      sparks.visible = u>.46 && u<1
      if (!sparks.visible) continue
      const v = (u-.46)/.54
      for(let i=0;i<sparks.count;i++){
        const d=(.35+.14*(i%4))*v
        transform.position.set(b.x+Math.cos(i*2.4)*d,height(b.x,b.z)+.28+v*(1-v)*(1+i%3),b.z+Math.sin(i*2.4)*d)
        transform.scale.setScalar(1-v)
        transform.updateMatrix()
        sparks.setMatrixAt(i,transform.matrix)
      }
      sparks.instanceMatrix.needsUpdate=true
    }
    return u<1 ? shifts : null
  }
}
