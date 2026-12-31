// These palettes and particles only affect the local renderer.
const skies = {
  day:   [0xfff1dc, 2.32, 0xdcedff, 0x87979e, 1.46, -19,26,11, 0xffffff],
  dawn:  [0xffc096, 2.20, 0xc3ceff, 0x956577, 1.45, -19,13,11, 0xffd5ec],
  dusk:  [0xffaa64, 2.55, 0xb9a8eb, 0xa05148, 1.35, -19,11,11, 0xffb3a5],
  night: [0x9ac4ff, 1.21, 0x96aaff, 0x6a72a3,  .73, -19,24,11, 0x5886bc]
}
const seasons = {spring:0xf0ffdb, summer:0xffffff, autumn:0xffd097, winter:0xc2dcff}

// One reusable layer of GPU-driven, soft-edged flakes or streaks.
// Projection scaling keeps the drops circular on wide and narrow displays.
function precipitation(T) {
  const count = 1152
  const mesh = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const seeds = new Float32Array(count*4)
  let seed = 4127
  for (let i=0; i<seeds.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0
    seeds[i] = seed/4294967296
  }
  mesh.instanceCount = count
  mesh.setAttribute('particle',new T.InstancedBufferAttribute(seeds,4))
  const material = new T.ShaderMaterial({
    uniforms:{clock:{value:0}, snow:{value:0}, size:{value:1}},
    transparent:true, depthTest:false, depthWrite:false,
    vertexShader:`
      attribute vec4 particle;
      uniform float clock, snow, size;
      varying vec2 local;
      varying float strength;
      void main(){
        float layer = .5 + particle.z*.9;
        float age = clock*layer*mix(.83,.108,snow);
        float drift = snow*.027*sin(age*12.+particle.w*31.);
        vec2 center = fract(particle.xy+vec2(age*.15+drift,-age))*2.1-1.05;
        vec2 extent = mix(vec2(.0016,.024),vec2(.0046),snow);
        vec2 offset = position.xy*extent*layer*size;
        offset.x -= offset.y*.22*(1.-snow);
        offset.x *= projectionMatrix[0][0]/projectionMatrix[1][1];
        gl_Position = vec4(center+offset,0.,1.);
        local = position.xy;
        strength = (.3+particle.w*.45)*mix(.65,1.,snow);
      }`,
    fragmentShader:`
      varying vec2 local;
      varying float strength;
      void main(){
        float mask = 1.-smoothstep(.08,1.,dot(local,local));
        gl_FragColor = vec4(.79,.91,1.,strength*mask);
        #include <colorspace_fragment>
      }`
  })
  const layer = new T.Mesh(mesh,material)
  layer.frustumCulled = false
  layer.renderOrder = 100
  layer.visible = false
  return layer
}

export function climate(T,scene,sun,hemi) {
  const layer = precipitation(T)
  scene.add(layer)
  const tint = new T.Color(), sea = new T.Color(), white = new T.Color(0xffffff)
  // Keep the summer source for palette changes, allowing replaced worlds to be collected.
  const palettes = new WeakMap()
  function recolor(attr, season) {
    if (!attr) return
    let record = palettes.get(attr)
    if (!record && season==='summer') return
    if (!record) {
      record = {base:attr.array.slice()}
      palettes.set(attr,record)
    }
    if (record.season===season) return
    record.season = season
    const a=attr.array
    a.set(record.base)
    for (let i=0; i<a.length; i+=3) {
      const r=a[i], g=a[i+1], b=a[i+2]
      // Leave sea, fog, snow caps, stone and sand alone.
      if (g<=r || g<b*1.35) continue
      if (season==='spring') {
        a[i]=r*.83
        a[i+1]=g*1.19
        a[i+2]=b+g*.055
      } else if (season==='autumn') {
        a[i]=r*.46+g*1.21
        a[i+1]=g*.71
      } else if (season==='winter') {
        a[i]=g*1.33
        a[i+1]=g*1.62
        a[i+2]=g*1.87
      }
    }
    attr.needsUpdate=true
  }

  return function update(time, season, weather, daylight, cx, cz, zoom) {
    const [light,intensity,sky,ground,ambient,x,y,z,water] = skies[daylight] || skies.day
    const cloudy = weather==='rain' || weather==='snow'
    tint.set(seasons[season] ?? 0xffffff)
    // A direction relative to the board, independent of pan and map dimensions.
    sun.position.set(x,y,z).normalize().multiplyScalar(44).add(sun.target.position)
    sun.color.set(light).multiply(tint)
    sun.intensity = intensity * (cloudy ? .53 : 1)
    hemi.color.set(sky).multiply(tint.lerp(white,.68))
    hemi.groundColor.set(ground)
    hemi.intensity = ambient * (weather==='rain' ? .85 : 1)
    sea.set(water).multiplyScalar(cloudy ? .76 : 1)
    scene.traverse(o=>{
      if (o.name==='ground') recolor(o.geometry.attributes.color,season)
      if (o.isInstancedMesh && o.geometry.type==='IcosahedronGeometry') recolor(o.instanceColor,season)
      // Water is unlit. Apply the same day/night cycle as the land.
      if (o.name==='water' && o.material.uniforms.sunDir) {
        o.material.uniforms.sunDir.value.subVectors(sun.position,sun.target.position).normalize()
      }
      if (o.name==='water' && !o.material.uniforms.seaTint) {
        const mat = o.material
        mat.uniforms.seaTint = {value:sea}
        mat.fragmentShader = 'uniform vec3 seaTint;\n'+mat.fragmentShader.replace(
          '#include <tonemapping_fragment>', 'gl_FragColor.rgb *= seaTint;\n#include <tonemapping_fragment>')
        mat.needsUpdate=true
      }
    })
    layer.visible=cloudy
    const uniforms = layer.material.uniforms
    uniforms.clock.value=time
    uniforms.snow.value=weather==='snow'?1:0
    uniforms.size.value=Math.min(1.7,Math.sqrt(zoom))
  }
}

