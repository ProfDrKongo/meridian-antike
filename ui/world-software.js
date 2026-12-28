// CPU rendering for browsers without WebGL2. Use the same camera, scene and
// depth-tested triangles as the accelerated map. No separate board or picking.
export function softwareRenderer(T, canvas) {
  const ctx=canvas.getContext('2d',{alpha:false})
  let frame, depth, width, height, ratio=1
  const projection=new T.Matrix4(), clip=new T.Matrix4(), model=new T.Matrix4()
  const normalMatrix=new T.Matrix3(), frustum=new T.Frustum(), sphere=new T.Sphere()
  const base=new T.Color(), lightDir=new T.Vector3(), sun=new T.Color(), sky=new T.Color()
  const tint=new T.Color()
  // Packed x,y,z and sRGB, reused across meshes and turns.
  const stride=6
  let vertices=new Float32Array(0)
  const gamma=new Uint8ClampedArray(4096)
  for(let i=0;i<gamma.length;i++){
    const v=i/(gamma.length-1)
    gamma[i]=255*(v<.0031308 ? 12.92*v : 1.055*v**(1/2.4)-.055)
  }
  const srgb=v=>gamma[Math.min(4095,Math.max(0,Math.round(v*4095)))]

  function setSize(w,h) {
    width=canvas.width=Math.max(1,Math.round(w*ratio))
    height=canvas.height=Math.max(1,Math.round(h*ratio))
    frame=ctx.createImageData(width,height)
    depth=new Float32Array(width*height)
  }

  function triangle(a,b,c,alpha) {
    const v=vertices
    // Reject faces behind the perspective camera before screen-space rasterization.
    if(v[a+2]>1 || v[b+2]>1 || v[c+2]>1) return
    const ax=v[a], ay=v[a+1], bx=v[b], by=v[b+1], cx=v[c], cy=v[c+1]
    const x0=Math.max(0, Math.ceil(Math.min(ax,bx,cx)))
    const x1=Math.min(width-1, Math.floor(Math.max(ax,bx,cx)))
    const y0=Math.max(0, Math.ceil(Math.min(ay,by,cy)))
    const y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)))
    if(x1<x0 || y1<y0) return
    const area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
    if(Math.abs(area)<1e-6) return
    // Barycentric increments along a scan line.
    const ux=(cy-ay)/area, uy=(ax-cx)/area, vx=(ay-by)/area, vy=(bx-ax)/area
    const za=v[a+2], zb=v[b+2]-za, zc=v[c+2]-za
    const pixels=frame.data
    for(let y=y0;y<=y1;y++){
      let u=ux*(x0-ax)+uy*(y-ay), t=vx*(x0-ax)+vy*(y-ay)
      for(let x=x0,i=y*width+x0;x<=x1;x++,i++,u+=ux,t+=vx){
        const s=1-u-t
        if(u<-.00001 || t<-.00001 || s<-.00001) continue
        const z=za+u*zb+t*zc
        if(z>=depth[i] || z < -1 || z>1) continue
        if(alpha===1) depth[i]=z
        const j=4*i
        for(let k=0;k<3;k++){
          const color=s*v[a+3+k]+u*v[b+3+k]+t*v[c+3+k]
          pixels[j+k]=alpha*color+(1-alpha)*pixels[j+k]
        }
      }
    }
  }

  function draw(mesh) {
    const geom=mesh.geometry, mat=mesh.material
    const {position, normal, color, basin}=geom.attributes
    if(!position || mat.visible===false || (mat.isShaderMaterial && !basin)) return
    const index=geom.index?.array, from=geom.drawRange.start
    const end=Math.min(from+geom.drawRange.count,index?.length??position.count)
    if(vertices.length<position.count*stride) vertices=new Float32Array(position.count*stride)
    if(!geom.boundingSphere) geom.computeBoundingSphere()
    if(basin) tint.copy(mat.uniforms.seaTint?.value??base.set(0xffffff))
    for(let instance=0;instance<(mesh.isInstancedMesh ? mesh.count : 1);instance++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(instance,model)
        model.premultiply(mesh.matrixWorld)
      } else model.copy(mesh.matrixWorld)
      if(!frustum.intersectsSphere(sphere.copy(geom.boundingSphere).applyMatrix4(model))) continue
      clip.multiplyMatrices(projection,model)
      const m=clip.elements, n=normalMatrix.getNormalMatrix(model).elements
      if(mesh.instanceColor) mesh.getColorAt(instance,base)
      else base.set(0xffffff)
      if(mat.color) base.multiply(mat.color)

      for(let i=0,j=0;i<position.count;i++,j+=stride){
        const x=position.getX(i), y=position.getY(i), z=position.getZ(i)
        const w=m[3]*x+m[7]*y+m[11]*z+m[15]
        vertices[j]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/w)*width*.5-.5
        vertices[j+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w)*height*.5-.5
        vertices[j+2]=(m[2]*x+m[6]*y+m[10]*z+m[14])/w
        if(basin){
          const shallows=Math.max(0,1+basin.getX(i)*3.9)
          const light=(1-basin.getZ(i)*.65)*(.98+.07*Math.sin(z*12+x*5))
          const foam=Math.max(0,shallows-.82)*(1-basin.getY(i))
          vertices[j+3]=srgb((.008+.025*shallows+foam)*light*tint.r)
          vertices[j+4]=srgb((.113+.45*shallows+foam)*light*tint.g)
          vertices[j+5]=srgb((.23+.36*shallows+foam)*light*tint.b)
          continue
        }
        let r=base.r,g=base.g,b=base.b
        if(color){
          r*=color.getX(i);g*=color.getY(i);b*=color.getZ(i)
        }
        if(normal && !mat.isMeshBasicMaterial){
          const a=normal.getX(i), d=normal.getY(i), f=normal.getZ(i)
          const nx=a*n[0]+d*n[3]+f*n[6], ny=a*n[1]+d*n[4]+f*n[7], nz=a*n[2]+d*n[5]+f*n[8]
          const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-12)
          const direct=Math.max(0,(nx*lightDir.x+ny*lightDir.y+nz*lightDir.z)*inv)
          const ambient=.79+.21*ny*inv
          r*=sky.r*ambient+sun.r*direct
          g*=sky.g*ambient+sun.g*direct
          b*=sky.b*ambient+sun.b*direct
        }
        vertices[j+3]=srgb(r)
        vertices[j+4]=srgb(g)
        vertices[j+5]=srgb(b)
      }
      for(let i=from;i<end;i+=3){
        if(index) triangle(index[i]*stride,index[i+1]*stride,index[i+2]*stride,mat.opacity)
        else triangle(i*stride,(i+1)*stride,(i+2)*stride,mat.opacity)
      }
    }
  }

  function render(scene,camera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projection)
    // Clear to deep water beyond the outer edge of the terrain mesh.
    const bytes=frame.data
    bytes[0]=18; bytes[1]=80; bytes[2]=108; bytes[3]=255
    const pixels=new Uint32Array(bytes.buffer)
    pixels.fill(pixels[0])
    depth.fill(Infinity)
    sky.setRGB(.6,.6,.6)
    sun.setRGB(0,0,0)
    const solid=[], blended=[]
    let weather
    scene.traverseVisible(o=>{
      if(o.isDirectionalLight){
        sun.copy(o.color).multiplyScalar(o.intensity/Math.PI)
        lightDir.subVectors(o.position,o.target.position).normalize()
      } else if(o.isHemisphereLight) sky.copy(o.color).multiplyScalar(o.intensity/Math.PI)
      else if(o.isMesh){
        if(o.material.uniforms?.snow) weather=o.material.uniforms
        else (o.material.transparent?blended:solid).push(o)
      }
    })
    for(const mesh of solid) draw(mesh)
    for(const mesh of blended) draw(mesh)
    ctx.putImageData(frame,0,0)
    if(weather){
      ctx.fillStyle='rgba(232,246,255,.62)'
      const snow=weather.snow.value, clock=weather.clock.value
      for(let i=0;i<450;i++){
        const age=clock*(snow ? .075 : .68)*(.65+.13*(i%6))
        const x=((i*.618034+age*.16)%1)*width,y=((i*.39767+age)%1)*height
        ctx.fillRect(x,y,snow?2:1,snow?2:7)
      }
    }
  }
  return {
    render,setSize,shadowMap:{},
    setPixelRatio(d){ratio=Math.min(d,1.25)},
    dispose(){frame=depth=null;vertices=new Float32Array(0)}
  }
}
