/**
 * Shared placement, scaling, and footpoint-anchoring rules for high-resolution
 * 2D .webp unit sprites rendered on the 3D strategic map overlay canvas.
 *
 * Keeps WebGL2 and CPU software renderers 100% consistent and falls back
 * gracefully to procedural 3D miniatures in world-models.js whenever a unit
 * has no mapped sprite or its image is still loading / failed to load.
 */

export const MAP_UNIT_SPRITES = Object.freeze({
  Schütze: Object.freeze({
    src: '/assets/images/archer.webp',
    scale: 1.18,
    footAnchorY: 0.90,
  }),
  Streitwagen: Object.freeze({
    src: '/assets/images/chariot.webp',
    scale: 1.52,
    footAnchorY: 0.87,
  }),
  Hoplit: Object.freeze({
    src: '/assets/images/hoplites.webp',
    scale: 1.32,
    footAnchorY: 0.89,
  }),
  Trireme: Object.freeze({
    src: '/assets/images/trireme.webp',
    scale: 1.66,
    footAnchorY: 0.84,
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

export function resolveMapSprite(kind) {
  return (kind && Object.hasOwn(MAP_UNIT_SPRITES, kind)) ? MAP_UNIT_SPRITES[kind] : null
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
