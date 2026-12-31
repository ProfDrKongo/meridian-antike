/**
 * Shared placement, scaling, and footpoint-anchoring rules for high-resolution
 * 2D WebP and SVG unit sprites rendered on the 3D strategic map overlay canvas.
 *
 * Keeps WebGL2 and CPU software renderers 100% consistent and falls back
 * gracefully to procedural 3D miniatures in world-models.js whenever a unit
 * has no mapped sprite or its image is still loading / failed to load.
 */

export const SHARED_SPRITE_UNITS = Object.freeze([
  'Schütze', 'Streitwagen', 'Hoplit', 'Trireme',
  'Flussbarke', 'Galeere', 'Großtransporter', 'Kriegsgaleone',
])

const CIV_ALIASES = Object.freeze({
  a: 'A',
  egypt: 'A',
  ägypten: 'A',
  aegypten: 'A',
  b: 'B',
  persia: 'B',
  persien: 'B',
  c: 'C',
  china: 'C',
  d: 'D',
  israel: 'D',
  e: 'E',
  maya: 'E',
})

const UNIT_ALIASES = Object.freeze({
  wache: 'Wache',
  guard: 'Wache',
  holkan: 'Holkan',
  bote: 'Bote',
  messenger: 'Bote',
  scout: 'Bote',
  siedler: 'Siedler',
  settler: 'Siedler',
  bauarbeiter: 'Bauarbeiter',
  worker: 'Bauarbeiter',
  builder: 'Bauarbeiter',
  schütze: 'Schütze',
  schuetze: 'Schütze',
  archer: 'Schütze',
  streitwagen: 'Streitwagen',
  chariot: 'Streitwagen',
  hoplit: 'Hoplit',
  hoplite: 'Hoplit',
  trireme: 'Trireme',
  flussbarke: 'Flussbarke',
  galeere: 'Galeere',
  großtransporter: 'Großtransporter',
  grosstransporter: 'Großtransporter',
  kriegsgaleone: 'Kriegsgaleone',
})

export function normalizeSpriteCiv(civ) {
  if (civ == null) return null
  const key = String(civ).trim().toLowerCase()
  return Object.hasOwn(CIV_ALIASES, key) ? CIV_ALIASES[key] : null
}

export function normalizeSpriteUnit(kind) {
  if (kind == null) return null
  const key = String(kind).trim().toLowerCase()
  return Object.hasOwn(UNIT_ALIASES, key) ? UNIT_ALIASES[key] : null
}

export const MAP_UNIT_SPRITES = Object.freeze({
  Schütze: Object.freeze({
    src: '/assets/images/archer.webp',
    fallback: '/assets/images/schuetze.webp',
    scale: 1.18,
    footAnchorY: 0.90,
  }),
  Streitwagen: Object.freeze({
    src: '/assets/images/chariot.webp',
    fallback: '/assets/images/aegypten-streitwagen.webp',
    scale: 1.52,
    footAnchorY: 0.87,
  }),
  Hoplit: Object.freeze({
    src: '/assets/images/hoplites.webp',
    fallback: '/assets/images/wache.webp',
    scale: 1.32,
    footAnchorY: 0.89,
  }),
  Trireme: Object.freeze({
    src: '/assets/images/trireme.webp',
    fallback: '/assets/images/aegypten-nil-bote.webp',
    scale: 1.66,
    footAnchorY: 0.84,
  }),
  Flussbarke: Object.freeze({
    src: '/assets/images/aegypten-nil-bote.webp',
    fallback: '/assets/images/trireme.webp',
    scale: 1.44,
    footAnchorY: 0.89,
  }),
  Galeere: Object.freeze({
    src: '/assets/images/trireme.webp',
    fallback: '/assets/images/aegypten-nil-bote.webp',
    scale: 1.62,
    footAnchorY: 0.84,
  }),
  'Großtransporter': Object.freeze({
    src: '/assets/images/trireme.webp',
    fallback: '/assets/images/aegypten-nil-bote.webp',
    scale: 1.78,
    footAnchorY: 0.84,
  }),
  Kriegsgaleone: Object.freeze({
    src: '/assets/images/trireme.webp',
    fallback: '/assets/images/aegypten-nil-bote.webp',
    scale: 1.88,
    footAnchorY: 0.84,
  }),
  Wache: Object.freeze({
    src: '/assets/images/wache.webp',
    fallback: '/assets/images/wache.webp',
    scale: 1.46,
    footAnchorY: 0.88,
  }),
  Bote: Object.freeze({
    src: '/assets/images/bote.webp',
    fallback: '/assets/images/bote.webp',
    scale: 1.24,
    footAnchorY: 0.86,
  }),
  Siedler: Object.freeze({
    src: '/assets/images/siedler.webp',
    fallback: '/assets/images/siedler.webp',
    scale: 1.56,
    footAnchorY: 0.85,
  }),
  Bauarbeiter: Object.freeze({
    src: '/assets/images/bauarbeiter.webp',
    fallback: '/assets/images/bauarbeiter.webp',
    scale: 1.40,
    footAnchorY: 0.86,
  }),
})

export const CIV_UNIT_SPRITES = Object.freeze({
  E: Object.freeze({
    'Flussbarke': Object.freeze({
      ...MAP_UNIT_SPRITES['Flussbarke'],
      src: '/assets/images/maya-barke.webp',
      fallback: MAP_UNIT_SPRITES['Flussbarke'].src,
      nativeFacing: -1,
    }),
    'Galeere': Object.freeze({
      ...MAP_UNIT_SPRITES['Galeere'],
      src: '/assets/images/maya-galeere.webp',
      fallback: MAP_UNIT_SPRITES['Galeere'].src,
      nativeFacing: -1,
    }),
    'Großtransporter': Object.freeze({
      ...MAP_UNIT_SPRITES['Großtransporter'],
      src: '/assets/images/maya-transportschiff.webp',
      fallback: MAP_UNIT_SPRITES['Großtransporter'].src,
      nativeFacing: 1,
    }),
    Wache: Object.freeze({
      src: '/assets/images/maya/maya-wache.webp',
      fallback: '/assets/images/wache.webp',
      scale: 1.46,
      footAnchorY: 0.88,
    }),
    Bote: Object.freeze({
      src: '/assets/images/maya/maya-bote.webp',
      fallback: '/assets/images/bote.webp',
      scale: 1.24,
      footAnchorY: 0.86,
    }),
    Siedler: Object.freeze({
      src: '/assets/images/maya/maya-Siedler.webp',
      fallback: '/assets/images/siedler.webp',
      scale: 1.56,
      footAnchorY: 0.85,
    }),
    Bauarbeiter: Object.freeze({
      src: '/assets/images/maya/maya-Bauarbeiter.webp',
      fallback: '/assets/images/bauarbeiter.webp',
      scale: 1.4,
      footAnchorY: 0.86,
    }),
    Holkan: Object.freeze({
      src: '/assets/images/maya/holkan.webp',
      fallback: '/assets/images/wache.webp',
      scale: 1.48,
      footAnchorY: 0.87,
    }),
  }),
  A: Object.freeze({
    Wache: Object.freeze({
      src: '/assets/images/52ad00c2-4dc7-4456-8484-5b55999268e1.webp',
      fallback: '/assets/images/wache.webp',
      scale: 1.46,
      footAnchorY: 0.88,
    }),
    Bote: Object.freeze({
      src: '/assets/images/9f7e7ea2-c98f-4f86-957c-b9d6c23f1cd3.webp',
      fallback: '/assets/images/bote.webp',
      scale: 1.24,
      footAnchorY: 0.86,
    }),
    Siedler: Object.freeze({
      src: '/assets/images/5820e3c5-05fa-4b0d-88b8-41c61a1004da.webp',
      fallback: '/assets/images/siedler.webp',
      scale: 1.56,
      footAnchorY: 0.85,
    }),
    Bauarbeiter: Object.freeze({
      src: '/assets/images/87b2d8e6-b8c2-48d3-a460-4e4aa7ca8406.webp',
      fallback: '/assets/images/bauarbeiter.webp',
      scale: 1.40,
      footAnchorY: 0.86,
    }),
  }),
  B: Object.freeze({
    Wache: Object.freeze({
      src: '/assets/images/94273341-6858-442f-bc6e-6dbc11e92b55.webp',
      fallback: '/assets/images/perser-wache.webp',
      scale: 1.46,
      footAnchorY: 0.88,
    }),
    Bote: Object.freeze({
      src: '/assets/images/5d99f4cc-edb7-4fb3-870b-88fcf794d15f.webp',
      fallback: '/assets/images/perser-bote.webp',
      scale: 1.24,
      footAnchorY: 0.86,
    }),
    Siedler: Object.freeze({
      src: '/assets/images/df975531-80a5-42b0-8e1d-c23274b772cf.webp',
      fallback: '/assets/images/perser-siedler.webp',
      scale: 1.56,
      footAnchorY: 0.85,
    }),
    Bauarbeiter: Object.freeze({
      src: '/assets/images/8b2f82b9-d275-40a2-8790-89d672ec2ce8.webp',
      fallback: '/assets/images/perser-bauarbeiter.webp',
      scale: 1.40,
      footAnchorY: 0.86,
    }),
  }),
  C: Object.freeze({
    Wache: Object.freeze({
      src: '/assets/images/ed4a7fb2-943f-4880-a053-6d36711f6158.webp',
      fallback: '/assets/images/china-wache.webp',
      scale: 1.46,
      footAnchorY: 0.88,
    }),
    Bote: Object.freeze({
      src: '/assets/images/c8cf2210-d70d-47da-a0c5-58221849d518.webp',
      fallback: '/assets/images/china-bote.webp',
      scale: 1.24,
      footAnchorY: 0.86,
    }),
    Siedler: Object.freeze({
      src: '/assets/images/2fbc45dd-dc06-4779-8afd-de8ee9c9c17e.webp',
      fallback: '/assets/images/china-siedler.webp',
      scale: 1.56,
      footAnchorY: 0.85,
    }),
    Bauarbeiter: Object.freeze({
      src: '/assets/images/1f6544e8-091d-4015-8f70-a9a3329e88c5.webp',
      fallback: '/assets/images/china-bauarbeiter.webp',
      scale: 1.40,
      footAnchorY: 0.86,
    }),
  }),
  D: Object.freeze({
    Wache: Object.freeze({
      src: '/assets/images/2aaeda2c-6115-466d-a3f1-d7c55ec9b012.webp',
      fallback: '/assets/images/israel-wache.webp',
      scale: 1.46,
      footAnchorY: 0.88,
    }),
    Bote: Object.freeze({
      src: '/assets/images/7eac471b-1556-44d4-86a8-bd5bbba74ce8.webp',
      fallback: '/assets/images/israel-bote.webp',
      scale: 1.24,
      footAnchorY: 0.86,
    }),
    Siedler: Object.freeze({
      src: '/assets/images/7fc91f4d-ed6e-4c12-8550-492191217fa3.webp',
      fallback: '/assets/images/israel-siedler.webp',
      scale: 1.56,
      footAnchorY: 0.85,
    }),
    Bauarbeiter: Object.freeze({
      src: '/assets/images/2d67c963-93d6-454a-8500-a11cbdc33f06.webp',
      fallback: '/assets/images/israel-bauarbeiter.webp',
      scale: 1.40,
      footAnchorY: 0.86,
    }),
  }),
})

export const STACK_FORMATIONS = Object.freeze({
  1: Object.freeze([[0, 0]]),
  2: Object.freeze([[-0.26, 0.04], [0.26, -0.04]]),
  3: Object.freeze([[0, 0.21], [-0.27, -0.16], [0.27, -0.16]]),
  4: Object.freeze([[-0.24, 0.19], [0.24, 0.19], [-0.26, -0.19], [0.26, -0.19]]),
  5: Object.freeze([[0, 0.02], [-0.28, 0.22], [0.28, 0.22], [-0.28, -0.22], [0.28, -0.22]]),
})

export const CITY_GARRISON_SLOTS = Object.freeze([
  Object.freeze([0.36, 0.53]),
  Object.freeze([-0.36, 0.53]),
  Object.freeze([0.0, 0.61]),
  Object.freeze([0.52, 0.22]),
  Object.freeze([-0.52, 0.22]),
])

export function resolveMapSprite(kind, civ = null) {
  const normKind = normalizeSpriteUnit(kind)
  if (!normKind) return null
  const normCiv = normalizeSpriteCiv(civ)
  if (normCiv && CIV_UNIT_SPRITES[normCiv] && Object.hasOwn(CIV_UNIT_SPRITES[normCiv], normKind)) {
    return CIV_UNIT_SPRITES[normCiv][normKind]
  }
  return Object.hasOwn(MAP_UNIT_SPRITES, normKind) ? MAP_UNIT_SPRITES[normKind] : null
}

// Only skip the model when this exact faction and class can already be painted.
// A shared trireme becoming ready must not hide a still-loading Maya hull.
export function readySpriteKinds(pieces, loaded) {
  const keys = new Set()
  for (const piece of pieces) {
    const key = piece.c + ':' + piece.k
    if (keys.has(key)) continue
    const entry = resolveMapSprite(piece.k, piece.c)
    if (entry && loaded(entry)) keys.add(key)
  }
  return keys
}

export function allMapSpriteEntries() {
  const entries = []
  for (const [civ, units] of Object.entries(CIV_UNIT_SPRITES)) {
    for (const [kind, entry] of Object.entries(units)) {
      entries.push({key: `${civ}:${kind}`, kind, civ, entry})
    }
  }
  for (const [kind, entry] of Object.entries(MAP_UNIT_SPRITES)) {
    entries.push({key: kind, kind, civ: null, entry})
  }
  return entries
}

export function unitSpriteSlot(index, count, insideCity = false) {
  const n = Math.max(1, Math.min(5, Number(count) || 1))
  const i = Math.max(0, Math.min(n - 1, Number(index) || 0))
  const [dx, dz] = insideCity ? CITY_GARRISON_SLOTS[i] : STACK_FORMATIONS[n][i]
  const unitScale = insideCity
    ? (n > 2 ? 0.56 : n > 1 ? 0.61 : 0.67)
    : (n === 1 ? 1 : n === 2 ? 0.82 : n === 3 ? 0.75 : n === 4 ? 0.70 : 0.65)
  return {dx, dz, unitScale}
}

/**
 * Computes screen-space draw rectangle preserving source aspect ratio and
 * pinning the sprite's footpoint (feet / wheels / hull) onto the projected hex point (x, y).
 */
export function computeSpriteDrawRect({
  x,
  y,
  hexScale,
  imgWidth,
  imgHeight,
  entry,
  unitScale = 1,
}) {
  const safeW = Math.max(1, Number(imgWidth) || 1)
  const safeH = Math.max(1, Number(imgHeight) || 1)
  const ratio = safeW / safeH
  const baseH = Math.max(18, (Number(hexScale) || 32) * (entry?.scale || 1.15) * unitScale)
  const dh = baseH
  const dw = dh * ratio
  const anchorY = entry?.footAnchorY ?? 0.90
  return {
    dx: x - dw / 2,
    dy: y - dh * anchorY,
    dw,
    dh,
  }
}

// Ignore faint cast shadows and isolated compression specks below feet or keel.
export function opaqueFoot(pixels, width, height) {
  const minimum = Math.max(2, Math.ceil(width * .025))
  for (let y=height-1; y>=Math.floor(height*.5); y--) {
    let count=0
    for (let x=0; x<width; x++) {
      if (pixels[4*(y*width+x)+3] >= 128 && ++count >= minimum) {
        return y===height-1 ? null : (y+1)/height
      }
    }
  }
  return null
}

export function spriteFoot(img) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d', {willReadFrequently:true})
  if (!ctx) return null
  ctx.drawImage(img,0,0,128,128)
  return opaqueFoot(ctx.getImageData(0,0,128,128).data,128,128)
}
