// Procedural curved 3D roads (clay/sandstone base road & paved Roman road).
// Uses BufferGeometry ribbons following the terrain heightfield plus optional
// CanvasTexture albedo & bump maps (safely bypassed in headless Node tests).

export function isPavedRoad(entry, data) {
  if (!entry || typeof entry !== 'object') return false
  if (
    Number(entry.road_level) >= 2 ||
    Number(entry.level) >= 2 ||
    Number(entry.tier) >= 2 ||
    entry.paved === true ||
    entry.roman_road === true ||
    entry.kind === 'ROMAN_ROAD' ||
    entry.kind === 'PAVED_ROAD'
  ) {
    return true
  }
  // Fallback when backend has no per-tile road_level flag yet:
  // own (or unowned) roads upgrade visually once "Reichsstraße" is researched.
  const ownRoad = !entry.civ || !data?.me || entry.civ === data.me
  const tech = data?.economy?.tech
  return Boolean(ownRoad && Array.isArray(tech) && tech.includes('Reichsstraße'))
}

function seeded(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

function configureTexture(T, canvas, isColor = true) {
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.ClampToEdgeWrapping
  tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  if (isColor && 'SRGBColorSpace' in T) tex.colorSpace = T.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

function createDirtRoadTextures(T) {
  if (!T.CanvasTexture) return {map: null, bumpMap: null}
  const size = 256
  const colorCanvas = makeCanvas(size, size)
  const bumpCanvas = makeCanvas(size, size)
  if (!colorCanvas || !bumpCanvas) return {map: null, bumpMap: null}

  const cctx = colorCanvas.getContext('2d')
  const bctx = bumpCanvas.getContext('2d')

  // Warm clay-sandstone cross-section with darker embankment edges.
  const grad = cctx.createLinearGradient(0, 0, size, 0)
  grad.addColorStop(0.0, '#4f3822')
  grad.addColorStop(0.11, '#6b4c30')
  grad.addColorStop(0.22, '#9a7147')
  grad.addColorStop(0.33, '#7b5634') // left wagon rut
  grad.addColorStop(0.41, '#a67d50')
  grad.addColorStop(0.50, '#b38a5b') // slightly lighter central ridge
  grad.addColorStop(0.59, '#a67d50')
  grad.addColorStop(0.67, '#7b5634') // right wagon rut
  grad.addColorStop(0.78, '#9a7147')
  grad.addColorStop(0.89, '#6b4c30')
  grad.addColorStop(1.0, '#4f3822')
  cctx.fillStyle = grad
  cctx.fillRect(0, 0, size, size)

  const bgrad = bctx.createLinearGradient(0, 0, size, 0)
  bgrad.addColorStop(0.0, '#181818')
  bgrad.addColorStop(0.13, '#646464')
  bgrad.addColorStop(0.24, '#b8b8b8')
  bgrad.addColorStop(0.33, '#606060') // recessed rut
  bgrad.addColorStop(0.50, '#d2d2d2') // slight crown
  bgrad.addColorStop(0.67, '#606060') // recessed rut
  bgrad.addColorStop(0.76, '#b8b8b8')
  bgrad.addColorStop(0.87, '#646464')
  bgrad.addColorStop(1.0, '#181818')
  bctx.fillStyle = bgrad
  bctx.fillRect(0, 0, size, size)

  // Fine compacted earth streaks along the road direction.
  for (let i = 0; i < 42; i++) {
    const x = 24 + seeded(i * 3.1) * (size - 48)
    const w = 1.5 + seeded(i * 7.3) * 4.5
    cctx.fillStyle = i % 2 ? 'rgba(92,62,34,0.16)' : 'rgba(202,162,108,0.14)'
    cctx.fillRect(x, 0, w, size)
    bctx.fillStyle = i % 2 ? 'rgba(40,40,40,0.18)' : 'rgba(230,230,230,0.16)'
    bctx.fillRect(x, 0, w, size)
  }

  // Scattered small gravel and clay pebbles.
  for (let i = 0; i < 520; i++) {
    const x = 14 + seeded(i * 11.7) * (size - 28)
    const y = seeded(i * 19.3) * size
    const r = 0.8 + seeded(i * 23.1) * 2.2
    const light = seeded(i * 29.7) > 0.45
    cctx.fillStyle = light ? 'rgba(196,158,108,0.45)' : 'rgba(78,54,32,0.42)'
    cctx.beginPath()
    cctx.arc(x, y, r, 0, Math.PI * 2)
    cctx.fill()
    bctx.fillStyle = light ? 'rgba(245,245,245,0.48)' : 'rgba(45,45,45,0.38)'
    bctx.beginPath()
    bctx.arc(x, y, r, 0, Math.PI * 2)
    bctx.fill()
  }

  return {
    map: configureTexture(T, colorCanvas, true),
    bumpMap: configureTexture(T, bumpCanvas, false),
  }
}

function createRomanRoadTextures(T) {
  if (!T.CanvasTexture) return {map: null, bumpMap: null}
  const size = 256
  const colorCanvas = makeCanvas(size, size)
  const bumpCanvas = makeCanvas(size, size)
  if (!colorCanvas || !bumpCanvas) return {map: null, bumpMap: null}

  const cctx = colorCanvas.getContext('2d')
  const bctx = bumpCanvas.getContext('2d')

  // Dark mortar & outer shoulder bed.
  cctx.fillStyle = '#47433c'
  cctx.fillRect(0, 0, size, size)
  bctx.fillStyle = '#1c1c1c'
  bctx.fillRect(0, 0, size, size)

  // Left & right dressed stone curbstones (Bordsteine).
  const curbRows = 8
  const curbH = size / curbRows
  for (let r = 0; r < curbRows; r++) {
    for (const [cx0, cx1] of [[14, 42], [214, 242]]) {
      const shade = 178 + Math.floor(seeded(r * 13 + cx0) * 30)
      cctx.fillStyle = `rgb(${shade + 8},${shade + 4},${shade - 6})`
      cctx.fillRect(cx0, r * curbH + 2, cx1 - cx0, curbH - 4)
      cctx.strokeStyle = 'rgba(255,250,240,0.28)'
      cctx.lineWidth = 1.5
      cctx.strokeRect(cx0 + 1, r * curbH + 3, cx1 - cx0 - 2, curbH - 6)

      bctx.fillStyle = '#f8f8f8'
      bctx.fillRect(cx0, r * curbH + 2, cx1 - cx0, curbH - 4)
    }
  }

  // Polygonal / staggered ashlar cobblestone paving inside the curbs.
  const rows = 10
  const rowH = size / rows
  const innerLeft = 45
  const innerRight = 211
  const innerW = innerRight - innerLeft
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2)
    const offset = r % 2 ? innerW / (cols * 2) : 0
    for (let c = -1; c <= cols; c++) {
      const s = r * 31 + c * 17 + 5
      const x0 = innerLeft + c * (innerW / cols) + offset
      const x1 = x0 + innerW / cols
      const cx0 = Math.max(innerLeft, x0 + 2)
      const cx1 = Math.min(innerRight, x1 - 2)
      if (cx1 - cx0 < 8) continue
      const y0 = r * rowH + 2
      const y1 = (r + 1) * rowH - 2
      // Slight crown brightening toward center
      const mid = (cx0 + cx1) / 2
      const crown = 1 - Math.abs(mid - size / 2) / (innerW / 2)
      const base = 138 + Math.floor(seeded(s) * 28 + crown * 22)
      const warm = Math.floor((seeded(s + 2.3) - 0.5) * 10)
      cctx.fillStyle = `rgb(${base + warm + 4},${base + warm + 1},${base - 5})`
      bctx.fillStyle = `rgb(${210 + Math.floor(crown * 35)},${210 + Math.floor(crown * 35)},${210 + Math.floor(crown * 35)})`

      const j = (k) => (seeded(s * 1.7 + k * 5.1) - 0.5) * 3.5
      for (const [ctx, isColor] of [[cctx, true], [bctx, false]]) {
        ctx.beginPath()
        ctx.moveTo(Math.max(innerLeft, cx0 + j(1)), y0 + j(2))
        ctx.lineTo(Math.min(innerRight, cx1 + j(3)), y0 + j(4))
        ctx.lineTo(Math.min(innerRight, cx1 + j(5)), y1 + j(6))
        ctx.lineTo(Math.max(innerLeft, cx0 + j(7)), y1 + j(8))
        ctx.closePath()
        ctx.fill()
        if (isColor) {
          ctx.strokeStyle = 'rgba(245,242,235,0.18)'
          ctx.lineWidth = 1
          ctx.stroke()
        }
      }
    }
  }

  // Subtle stone grain speckles.
  for (let i = 0; i < 360; i++) {
    const x = 16 + seeded(i * 15.1) * (size - 32)
    const y = seeded(i * 21.7) * size
    const dark = seeded(i * 31.3) > 0.55
    cctx.fillStyle = dark ? 'rgba(60,56,50,0.18)' : 'rgba(236,232,222,0.16)'
    cctx.fillRect(x, y, 2, 2)
  }

  return {
    map: configureTexture(T, colorCanvas, true),
    bumpMap: configureTexture(T, bumpCanvas, false),
  }
}

function appendRibbon(target, samples, profile, height, uvScale) {
  const {positions, normals, uvs, indices} = target
  const cols = profile.length
  let dist = 0
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]
    const prev = samples[Math.max(0, i - 1)]
    const next = samples[Math.min(samples.length - 1, i + 1)]
    if (i > 0) dist += Math.hypot(p.x - prev.x, p.z - prev.z)
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const len = Math.hypot(tx, tz) || 1
    tx /= len
    tz /= len
    // Right perpendicular vector on XZ plane.
    const rx = -tz
    const rz = tx
    const v = dist * uvScale
    for (let j = 0; j < cols; j++) {
      const [offset, lift, u] = profile[j]
      const wx = p.x + rx * offset
      const wz = p.z + rz * offset
      const wy = height(wx, wz) + lift
      positions.push(wx, wy, wz)
      // Gentle outward normal tilt for lighting the crowned arch / curb.
      const nx = rx * (offset * 1.6)
      const nz = rz * (offset * 1.6)
      const ny = 1
      const nl = Math.hypot(nx, ny, nz) || 1
      normals.push(nx / nl, ny / nl, nz / nl)
      uvs.push(u, v)
    }
    if (i > 0) {
      const row = (i - 1) * cols
      const base = target.vertexOffset
      for (let j = 0; j < cols - 1; j++) {
        const a = base + row + j
        const b = a + 1
        const c = base + row + cols + j
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }
  target.vertexOffset += samples.length * cols
}

function appendCap(target, cx, cz, radius, lift, height, centerU = 0.5) {
  const {positions, normals, uvs, indices} = target
  const segs = 12
  const base = target.vertexOffset
  positions.push(cx, height(cx, cz) + lift, cz)
  normals.push(0, 1, 0)
  uvs.push(centerU, 0.5)
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2
    const wx = cx + Math.cos(a) * radius
    const wz = cz + Math.sin(a) * radius
    positions.push(wx, height(wx, wz) + lift * 0.45, wz)
    normals.push(Math.cos(a) * 0.25, 0.96, Math.sin(a) * 0.25)
    uvs.push(centerU + Math.cos(a) * 0.28, 0.5 + Math.sin(a) * 0.28)
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(base, base + i + 1, base + i)
  }
  target.vertexOffset += segs + 2
}

function quadSamples(p0, p1, p2, steps = 10) {
  const out = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const inv = 1 - t
    out.push({
      x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
      z: inv * inv * p0.z + 2 * inv * t * p1.z + t * t * p2.z,
    })
  }
  return out
}

function createBuffer(T, data) {
  if (!data.indices.length) return null
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(data.positions, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(data.normals, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(data.uvs, 2))
  geo.setIndex(data.indices)
  return geo
}

function emptyBucket() {
  return {positions: [], normals: [], uvs: [], indices: [], vertexOffset: 0}
}

export function buildRoadMeshes(T, group, data, cells, height, roads) {
  if (!roads?.length) return

  const indexOf = new Map(cells.map((c, i) => [c, i]))
  const roadSet = new Set(roads)
  const cityCells = cells.filter(c => c?.city && !c.explored)

  const dirt = emptyBucket()
  const roman = emptyBucket()

  // Cross-section profiles: [lateralOffset, heightLift, u]
  const dirtProfile = [
    [-0.175, 0.008, 0.0],
    [-0.120, 0.030, 0.2],
    [0.0, 0.040, 0.5],
    [0.120, 0.030, 0.8],
    [0.175, 0.008, 1.0],
  ]
  // Roman road: outer skirt -> raised stone curbs -> crowned carriageway.
  const romanProfile = [
    [-0.215, 0.008, 0.0],
    [-0.180, 0.048, 0.08],
    [-0.145, 0.048, 0.16],
    [-0.125, 0.039, 0.21],
    [0.0, 0.062, 0.5],
    [0.125, 0.039, 0.79],
    [0.145, 0.048, 0.84],
    [0.180, 0.048, 0.92],
    [0.215, 0.008, 1.0],
  ]

  function entryFor(cell) {
    const idx = indexOf.get(cell)
    if (idx == null) return null
    const r = data.roads?.[idx] || data.roads?.[String(idx)]
    if (r && !r.pillaged) return r
    const imp = data.improvements?.[idx] || data.improvements?.[String(idx)]
    if (imp?.kind === 'ROAD' && !imp.pillaged) return imp
    return null
  }

  function bucketFor(cell) {
    return isPavedRoad(entryFor(cell), data) ? roman : dirt
  }

  for (const cell of roads) {
    const isRoman = isPavedRoad(entryFor(cell), data)
    const bucket = isRoman ? roman : dirt
    const profile = isRoman ? romanProfile : dirtProfile
    const uvScale = isRoman ? 2.6 : 2.1

    const roadNeighbors = roads.filter(q => q !== cell && Math.hypot(q.x - cell.x, q.z - cell.z) < 1.76)
    const cityNeighbors = cityCells.filter(q => q !== cell && !roadSet.has(q) && Math.hypot(q.x - cell.x, q.z - cell.z) < 1.76)
    const links = [...roadNeighbors, ...cityNeighbors]

    if (links.length === 0) {
      // Isolated road tile: gentle S-curve across the hex with rounded ends.
      const s = seeded(cell.x * 13 + cell.z * 29) * Math.PI
      const dx = Math.cos(s) * 0.52
      const dz = Math.sin(s) * 0.52
      const bendX = -Math.sin(s) * 0.09
      const bendZ = Math.cos(s) * 0.09
      const samples = quadSamples(
        {x: cell.x - dx, z: cell.z - dz},
        {x: cell.x + bendX, z: cell.z + bendZ},
        {x: cell.x + dx, z: cell.z + dz},
        10
      )
      appendRibbon(bucket, samples, profile, height, uvScale)
      appendCap(bucket, cell.x - dx, cell.z - dz, isRoman ? 0.165 : 0.135, isRoman ? 0.044 : 0.032, height)
      appendCap(bucket, cell.x + dx, cell.z + dz, isRoman ? 0.165 : 0.135, isRoman ? 0.044 : 0.032, height)
      continue
    }

    if (links.length === 2) {
      // Smooth continuous quadratic curve through the hex center between midpoints.
      const [a, b] = links
      const endA = roadSet.has(a) ? {x: (cell.x + a.x) / 2, z: (cell.z + a.z) / 2} : {x: cell.x * 0.28 + a.x * 0.72, z: cell.z * 0.28 + a.z * 0.72}
      const endB = roadSet.has(b) ? {x: (cell.x + b.x) / 2, z: (cell.z + b.z) / 2} : {x: cell.x * 0.28 + b.x * 0.72, z: cell.z * 0.28 + b.z * 0.72}
      const samples = quadSamples(endA, {x: cell.x, z: cell.z}, endB, 14)
      appendRibbon(bucket, samples, profile, height, uvScale)
      continue
    }

    // Dead-end (1 link) or intersection (3+ links): curved spokes meeting a rounded hub cap.
    appendCap(bucket, cell.x, cell.z, isRoman ? 0.185 : 0.145, isRoman ? 0.052 : 0.034, height)
    for (const q of links) {
      const target = roadSet.has(q)
        ? {x: (cell.x + q.x) / 2, z: (cell.z + q.z) / 2}
        : {x: cell.x * 0.28 + q.x * 0.72, z: cell.z * 0.28 + q.z * 0.72}
      const mx = (cell.x + target.x) / 2
      const mz = (cell.z + target.z) / 2
      const dx = target.x - cell.x
      const dz = target.z - cell.z
      const len = Math.hypot(dx, dz) || 1
      const sign = seeded(cell.x * 7 + q.x * 11 + cell.z * 17) > 0.5 ? 1 : -1
      const bend = roadSet.has(q) ? 0.045 * sign : 0.025 * sign
      const ctrl = {x: mx + (-dz / len) * bend, z: mz + (dx / len) * bend}
      const samples = quadSamples({x: cell.x, z: cell.z}, ctrl, target, 8)
      appendRibbon(bucket, samples, profile, height, uvScale)
      if (!roadSet.has(q)) {
        appendCap(bucket, target.x, target.z, isRoman ? 0.155 : 0.125, isRoman ? 0.042 : 0.028, height)
      }
    }
  }

  const identity = new T.Matrix4()
  for (const [kind, bucket] of [['dirt', dirt], ['roman', roman]]) {
    const geo = createBuffer(T, bucket)
    if (!geo) continue
    const textures = kind === 'roman' ? createRomanRoadTextures(T) : createDirtRoadTextures(T)
    const mat = new T.MeshStandardMaterial({
      color: textures.map ? 0xffffff : (kind === 'roman' ? 0xa39d93 : 0x987046),
      map: textures.map,
      bumpMap: textures.bumpMap,
      bumpScale: kind === 'roman' ? 0.055 : 0.032,
      roughness: kind === 'roman' ? 0.82 : 0.94,
      metalness: kind === 'roman' ? 0.06 : 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
    const mesh = new T.InstancedMesh(geo, mat, 1)
    mesh.setMatrixAt(0, identity)
    mesh.instanceMatrix.needsUpdate = true
    mesh.receiveShadow = true
    mesh.castShadow = false
    mesh.userData.roadType = kind
    group.add(mesh)
  }
}
