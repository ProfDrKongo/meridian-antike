// One continuous height field. Only visible and remembered terrain enters the sampler.
const clamp = t => Math.max(0, Math.min(1, t))
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const lattice = new Float32Array(65536)
let seed = 5391
for (let i = 0; i < lattice.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  lattice[i] = seed / 4294967296 - .5
}
function noise(x, z) {
  const u = Math.floor(x), v = Math.floor(z)
  const tx = smooth(0, 1, x - u), tz = smooth(0, 1, z - v)
  const i = u + v * 256
  return (lattice[i & 65535] * (1 - tx) + lattice[(i + 1) & 65535] * tx) * (1 - tz)
    + (lattice[(i + 256) & 65535] * (1 - tx) + lattice[(i + 257) & 65535] * tx) * tz
}

export function terrain(T, group, cells, resolution=10) {
  const colors = {
    Hügel: 0xb69a55, Aue: 0x9cad50, Forst: 0x486736, Gebirge: 0x83684f, Ruinen: 0xaf9e58,
    'Wüste': 0xe9ac59, Salzpfanne: 0xe6d7b5, Fluss: 0x71a348, Meer: 0x176d8e, Sumpf: 0x6f7b4a,
  }
  const mist = new T.Color(0x637b93), stone = new T.Color(0x625e61), marsh = new T.Color(0x51603a)
  const snow = new T.Color(0xf6f7f0), beach = new T.Color(0xf7d48e)
  const c = new T.Color()
  const nodes = cells.map(p => ({...p, tint: p.kind ? new T.Color(colors[p.kind] ?? 0x8eaa55) : mist}))
  // Spatial lookup keeps terrain generation linear in the area of the board.
  const bins = new Map()
  for (const p of nodes) {
    for (let j = Math.floor(p.z - 2); j <= p.z + 2; j++) {
      for (let i = Math.floor(p.x - 2); i <= p.x + 2; i++) {
        const key = i + 1024 * j
        if (!bins.has(key)) bins.set(key, [])
        bins.get(key).push(p)
      }
    }
  }

  // The river follows the visible chain of cells. Bend smoothly through
  // shared endpoints, ending in a spring if the next segment is unknown.
  const streams = nodes.filter(p => p.kind === 'Fluss').map(p => {
    const next = nodes.find(q => q.kind === 'Fluss' && q.z > p.z && Math.hypot(p.x-q.x, p.z-q.z) < 1.8)
    const mouth = nodes.find(q => q.kind === 'Meer' && q.z < p.z && Math.hypot(p.x-q.x, p.z-q.z) < 1.8)
    return {p, next, mouth}
  })
  function river(x, z) {
    let d = 9
    for (const {p, next, mouth} of streams) {
      if (Math.abs(z - p.z) > 2.2 || Math.abs(x - p.x) > 2.2) continue
      const end = z < p.z ? mouth : next
      const length = end ? end.z - p.z : z < p.z ? -.31 : .31
      const t = clamp((z - p.z) / length)
      const bend = .17 * Math.sin(Math.PI * t) * Math.sin(p.z * 1.7)
      const sx = p.x + ((end?.x ?? p.x) - p.x) * smooth(0, 1, t) + bend
      d = Math.min(d, Math.hypot(x - sx, z - p.z - t * length))
    }
    return d
  }
  const pad = 5
  const left = Math.min(...nodes.map(p => p.x)) - pad
  const top = Math.min(...nodes.map(p => p.z)) - pad
  const width = Math.max(...nodes.map(p => p.x)) - left + pad
  const depth = Math.max(...nodes.map(p => p.z)) - top + pad
  const nx = Math.ceil(width * resolution), nz = Math.ceil(depth * resolution)
  const geom = new T.PlaneGeometry(width, depth, nx, nz)
  geom.rotateX(-Math.PI / 2)
  geom.translate(left + width / 2, 0, top + depth / 2)
  const pos = geom.attributes.position
  const rgb = new Float32Array(pos.count * 3)
  const waterData = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const a = noise(x * .79, z * .79), b = noise(x * 2.3, z * 2.3), grain = noise(x * 7, z * 7)
    const u = x + a * .48 + b * .23 + grain * .06
    const v = z + noise(x * .91 + 50, z) * .49 + noise(z * 3, x * 3) * .18
    let weight = 0, sea = 0, peaks = 0, hills = 0, desert = 0, swamp = 0, fog = 0, memory = 0, summit = 0, plain = 0
    c.setRGB(0, 0, 0)
    const nearby = bins.get(Math.floor(u) + Math.floor(v) * 1024)
    if (nearby) for (const p of nearby) {
      const r2 = (p.x - u) ** 2 + (p.z - v) ** 2
      if (r2 > 3.2) continue
      const w = (1 - r2 / 3.2) ** 3
      weight += w
      c.r += p.tint.r * w
      c.g += p.tint.g * w
      c.b += p.tint.b * w
      if (p.explored) memory += w
      if (!p.kind) fog += w
      else if (p.kind === 'Meer') sea += w
      else if (p.kind === 'Hügel') hills += w * (1 - .24*r2)
      else if (p.kind === 'Gebirge') {
        peaks += w
        summit += Math.max(0, 1 - Math.sqrt(r2) * .83) * (1.22 + noise(p.x, p.z))
      } else if (p.kind === 'Wüste') desert += w
      else if (p.kind === 'Sumpf') swamp += w
      if (p.city) plain = Math.max(plain, 1 - smooth(.2, .82, r2))
    }
    const inv = 1 / Math.max(weight, .00001)
    c.multiplyScalar(inv)
    peaks *= inv
    hills *= inv
    desert *= inv
    swamp *= inv
    fog *= inv
    memory *= inv
    sea = 1 - (1 - sea * inv) * smooth(.06, .48, weight)
    const coarse = noise(u * 1.7, v * 1.7)
    const ridge = 1 - Math.abs(coarse * 2 + b * .53 + grain * .21)
    const dune = Math.sin(z * 9 + x * 2.2 + a * 6 + b * 1.2)
    const riverDist = river(x, z)
    const banks = smooth(.08, .39, riverDist)
    const shore = smooth(.16, .69, sea)
    let y = .18 + (.18 * a + .055 * b + .02 * grain + desert * dune * .069) * (1 - plain)
    y += hills * (.58 + .17*coarse + .06*b) * (1 - plain)
    y += (peaks * (.31 + ridge * .6 + grain * .24) + summit) * (1 - plain)
    // Sümpfe bilden flache, nasse Senken knapp über dem Wasserspiegel.
    if (swamp > 0) {
      const wetland = swamp * (1 - plain)
      y = y * (1 - wetland) + wetland * (.112 + a * .05 + b * .03 + grain * .012)
    }
    y = y * (1 - fog) + fog * (.22 + a * .34 + coarse * .11)
    y = (y + .14) * banks - .14
    y = y * (1 - shore) - sea * .27
    pos.setY(i, y)
    if (hills>0) {
      c.lerp(stone, hills*smooth(.22,.7,coarse+b*.5+.32)*.75)
      c.multiplyScalar(1+hills*(grain*.22+coarse*.33))
    }
    if (swamp > 0) {
      // Tümpel und Schilfflecken: unregelmäßige dunkle Flecken im Sumpfgras.
      c.lerp(marsh, swamp * (.42 + .3 * Math.sin(x * 3.7 + z * 2.9 + b * 4)))
      c.multiplyScalar(1 - swamp * .12)
    }
    c.lerp(stone, smooth(.25, .92, peaks) * (.76 - b * .37))
    c.lerp(snow, smooth(1.22, 1.82, y + b * .64 + grain * .64))
    c.lerp(beach, smooth(.18, .37, sea))
    c.multiplyScalar((1 + a * .35 + b * .22 + grain * .22 + desert * dune * .075) * (1 - memory * .65))
    c.toArray(rgb, 3 * i)
    waterData.set([y, 1 - banks, memory], i * 3)
  }
  geom.setAttribute('color', new T.BufferAttribute(rgb, 3))
  geom.computeVertexNormals()
  const time = {value: 0}
  const land = new T.MeshLambertMaterial({vertexColors: true})
  land.onBeforeCompile = shader => {
    shader.uniforms.uTime = time
    shader.vertexShader = 'varying vec2 worldXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nworldXZ = position.xz;')
    shader.fragmentShader = 'varying vec2 worldXZ; uniform float uTime;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = worldXZ + uTime * vec2(.15, .043);
      float cloud = sin(p.x*.62+sin(p.y)) + sin(p.y*.85+p.x*.47) + sin(p.y*1.52-p.x*.75)*.37;
      float fleck = sin(17.*worldXZ.y+sin(11.*worldXZ.x)*3.)*sin(worldXZ.x*38.+worldXZ.y*23.);
      diffuseColor.rgb *= 1. + .05*fleck;
      float grit = fract(sin(dot(floor(worldXZ*87.),vec2(12.9898,78.233)))*43758.5453);
      diffuseColor.rgb *= 1.03 - .25 * smoothstep(.44,1.67,cloud) + .09 * (grit-.5);
    `)
  }
  const ground = new T.Mesh(geom, land)
  ground.name = 'ground'
  ground.receiveShadow = true
  ground.castShadow = true
  group.add(ground)
  const waterGeometry = new T.PlaneGeometry(width, depth, nx, nz)
  waterGeometry.rotateX(-Math.PI / 2)
  waterGeometry.translate(left + width/2, 0, top + depth/2)
  // Stretch the outermost deep-water strip beyond the camera at any rotation.
  const ocean = waterGeometry.attributes.position
  for (let i=0; i<ocean.count; i++) {
    if (i%(nx+1)===0) ocean.setX(i,left-150)
    if (i%(nx+1)===nx) ocean.setX(i,left+width+150)
    if (i<=nx) ocean.setZ(i,top-150)
    if (i>=nz*(nx+1)) ocean.setZ(i,top+depth+150)
  }
  waterGeometry.setAttribute('basin', new T.BufferAttribute(waterData, 3))
  // Land and water share the same triangulation. Keep both faces only
  // where a triangle actually crosses the shoreline, reducing overdraw.
  const landIndex = geom.index.array, seaIndex = waterGeometry.index.array
  let inland = 0, offshore = 0
  for (let i = 0; i < landIndex.length; i += 3) {
    const a = landIndex[i], b = landIndex[i+1], c = landIndex[i+2]
    const ya = pos.getY(a), yb = pos.getY(b), yc = pos.getY(c)
    if (Math.max(ya, yb, yc) > 0) {
      landIndex[inland++] = a
      landIndex[inland++] = b
      landIndex[inland++] = c
    }
    if (Math.min(ya, yb, yc) <= 0) {
      seaIndex[offshore++] = a
      seaIndex[offshore++] = b
      seaIndex[offshore++] = c
    }
  }
  geom.setDrawRange(0, inland)
  waterGeometry.setDrawRange(0, offshore)
  const water = new T.Mesh(waterGeometry, new T.ShaderMaterial({
    uniforms: {uTime: time},
    vertexShader: `
      attribute vec3 basin;
      varying vec3 vBasin;
      varying vec2 uvWorld;
      void main() {
        vBasin = basin;
        uvWorld = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vBasin;
      varying vec2 uvWorld;
      void main() {
        vec2 p = uvWorld;
        float t = uTime;
        p += .16 * vec2(sin(p.y*2.7 + p.x*.8), sin(p.x*1.8+p.y*.41));
        p += .035 * vec2(sin(p.x*8.+p.y*6.), cos(p.y*7.-p.x*5.));
        float ripples = sin(p.y*33.+sin(p.x*11.+t)*1.6+t*2.) * sin(p.x*12.-p.y*23.+t*1.7);
        float swell = sin(p.y*9.+sin(p.x*3.+t*.4)+t);
        float d = -vBasin.x + ripples*.008 + swell*.012;
        vec3 sea = mix(vec3(.026,.65,.59),vec3(.008,.113,.23),smoothstep(.0,.28,d));
        sea = mix(sea, vec3(.012,.245,.35), vBasin.y*.85);
        float surf = (1.-smoothstep(.0,.032,d))*(1.-vBasin.y*.8);
        vec3 eye = normalize(cameraPosition-vec3(uvWorld.x,0.,uvWorld.y));
        float glitter = sin(dot(p,vec2(57.,81.))+t*1.6+sin(p.x*23.+t))*sin(p.y*47.-t);
        float shine = smoothstep(.74,1.24,ripples*.8+swell*.12+glitter*.56);
        float sky = pow(1.-clamp(eye.y,0.,1.),3.);
        vec3 halfVector = normalize(eye + normalize(vec3(-.44, .54, -.67)));
        vec3 wave = normalize(vec3(.13*ripples,.95,.08*glitter+.05*swell));
        float glint = pow(max(dot(halfVector,wave),0.),115.);
        sea += vec3(.99,.84,.59)*glint*.52;
        sea = mix(sea,vec3(.39,.66,.82),sky*.92);
        surf += (1.-smoothstep(.0,.017,abs(d-.054-.012*swell)))*(.14+.095*ripples)*(1.-vBasin.y);
        sea += vec3(.36,.86,.92) * (surf*.75 + shine*.18 + .012*swell + .017*ripples);
        gl_FragColor = vec4(sea*(1.-vBasin.z*.65),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  water.name = 'water'
  group.add(water)
  // Sample the same two triangles as PlaneGeometry, including at the shoreline.
  function height(x, z) {
    const u = clamp((x-left)/width)*nx, v = clamp((z-top)/depth)*nz
    const ix = Math.min(Math.floor(u), nx-1), iz = Math.min(Math.floor(v), nz-1)
    const i = ix + iz*(nx+1), fx = u-ix, fz = v-iz
    const a = pos.getY(i), b = pos.getY(i+1), d = pos.getY(i+nx+1), e = pos.getY(i+nx+2)
    return Math.max(0, fx+fz <= 1 ? a+(b-a)*fx+(d-a)*fz : e+(d-e)*(1-fx)+(b-e)*(1-fz))
  }
  return {height, animate(seconds) { time.value = seconds }}
}


