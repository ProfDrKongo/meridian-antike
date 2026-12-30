/**
 * Pure map configuration definitions, validation/migration, localStorage persistence,
 * debounced preview scheduler, and Canvas 2D hex preview renderer.
 * Zero DOM globals required (safe in both browser and headless Node tests).
 */

export const MAP_CONFIG_STORAGE_KEY = 'antike.map-config.v1'

export const MAP_TYPES = Object.freeze([
  Object.freeze({
    id: 'inland_sea',
    label: 'Binnenmeer',
    tagline: 'Zentrales Meer, Küstenstädte rundum',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#173247"/><path d="M4,4 H60 V36 H4 Z M20,13 C26,9 40,10 44,18 C47,25 36,31 24,28 C15,26 14,17 20,13 Z" fill="#5c7e64" fill-rule="evenodd"/><ellipse cx="32" cy="20" rx="13" ry="8" fill="#2b6e91"/></svg>',
  }),
  Object.freeze({
    id: 'continents',
    label: 'Kontinente',
    tagline: 'Zwei Landmassen mit Seeweg',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#1d4c6b"/><path d="M6,10 C15,4 26,8 26,18 C26,28 21,35 11,34 C4,33 3,18 6,10 Z" fill="#5c7e64"/><path d="M39,9 C50,4 59,11 58,22 C57,33 47,36 39,30 C35,24 34,14 39,9 Z" fill="#6d8760"/></svg>',
  }),
  Object.freeze({
    id: 'pangaea',
    label: 'Pangäa',
    tagline: 'Ein großer zusammenhängender Kontinent',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#1d4c6b"/><path d="M12,12 C22,5 44,6 52,14 C58,22 50,33 34,34 C16,35 6,25 12,12 Z" fill="#5c7e64"/><path d="M24,18 L30,14 L38,20 L31,24 Z" fill="#8b8270"/></svg>',
  }),
  Object.freeze({
    id: 'archipelago',
    label: 'Archipel',
    tagline: 'Viele Inseln, starker Seehandel',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#1c4a69"/><ellipse cx="16" cy="13" rx="8" ry="5" fill="#5c7e64"/><ellipse cx="44" cy="12" rx="9" ry="5.5" fill="#6d8760"/><ellipse cx="26" cy="27" rx="8.5" ry="5" fill="#5c7e64"/><ellipse cx="49" cy="28" rx="6.5" ry="4.5" fill="#6d8760"/><circle cx="32" cy="18" r="3" fill="#5c7e64"/></svg>',
  }),
  Object.freeze({
    id: 'river_valley',
    label: 'Zweistromland',
    tagline: 'Fruchtbare Täler zwischen zwei Flüssen',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#7d7754"/><path d="M0,0 H64 V6 H0 Z" fill="#1d4c6b"/><path d="M20,4 C23,14 17,24 22,38" stroke="#4ba3c4" stroke-width="4" fill="none"/><path d="M44,4 C40,15 47,26 41,38" stroke="#4ba3c4" stroke-width="4" fill="none"/><rect x="23" y="6" width="17" height="32" fill="#4f7c54" opacity="0.55"/></svg>',
  }),
  Object.freeze({
    id: 'world_map',
    label: 'Weltkarte',
    tagline: 'Erde · nur auf Groß',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#144461"/><path fill="#8bb778" d="M2 7L13 4L23 7L16 13L12 12L14 17L9 16ZM14 17L24 21L18 33L16 27L12 21ZM28 12L34 7L54 5L62 8L52 17L47 14L43 21L38 15L33 13ZM29 14L38 17L39 23L34 29L31 21L26 19ZM49 26L56 22L60 28L52 30Z"/><path fill="#f3c970" d="M29 14L38 17L39 20L27 19ZM50 26L56 24L58 27L52 29Z"/><path fill="#f2f6f7" d="M12 37L26 34L56 36L49 39H16Z"/></svg>',
  }),
  Object.freeze({
    id: 'random',
    label: 'Zufall',
    tagline: 'Überraschung passend zum Seed',
    svg: '<svg viewBox="0 0 64 40" aria-hidden="true"><rect width="64" height="40" rx="5" fill="#152b3f"/><rect x="19" y="7" width="26" height="26" rx="5" fill="#213d57" stroke="#d8b56b" stroke-width="2"/><circle cx="26" cy="14" r="2.5" fill="#efe6d2"/><circle cx="38" cy="14" r="2.5" fill="#efe6d2"/><circle cx="32" cy="20" r="2.5" fill="#d8b56b"/><circle cx="26" cy="26" r="2.5" fill="#efe6d2"/><circle cx="38" cy="26" r="2.5" fill="#efe6d2"/></svg>',
  }),
])

export const MAP_TYPE_LABEL = Object.freeze(
  Object.fromEntries(MAP_TYPES.map(item => [item.id, item.label]))
)

export const MAP_SIZES = Object.freeze([
  Object.freeze({id: 'tiny', label: 'Winzig', grid: '13×9', realms: '2 Reiche'}),
  Object.freeze({id: 'small', label: 'Klein', grid: '15×11', realms: '3–4 Reiche'}),
  Object.freeze({id: 'medium', label: 'Mittel', grid: '17×13', realms: '4–6 Reiche'}),
  Object.freeze({id: 'large', label: 'Groß', grid: '25×19', realms: '6–8 Reiche'}),
])

export const WORLD_SLIDERS = Object.freeze([
  Object.freeze({
    key: 'water',
    label: 'Wasseranteil',
    options: Object.freeze([
      {value: 'low', label: '60 %'},
      {value: 'normal', label: '70 %'},
      {value: 'high', label: '80 %'},
    ]),
  }),
  Object.freeze({
    key: 'climate',
    label: 'Klima',
    options: Object.freeze([
      {value: 'arid', label: 'Trocken'},
      {value: 'temperate', label: 'Gemäßigt'},
      {value: 'wet', label: 'Feucht'},
    ]),
  }),
  Object.freeze({
    key: 'age',
    label: 'Weltalter',
    options: Object.freeze([
      {value: 'young', label: 'Jung'},
      {value: 'normal', label: 'Normal'},
      {value: 'old', label: 'Alt'},
    ]),
  }),
  Object.freeze({
    key: 'resources',
    label: 'Ressourcen',
    options: Object.freeze([
      {value: 'sparse', label: 'Knapp'},
      {value: 'balanced', label: 'Normal'},
      {value: 'abundant', label: 'Reichlich'},
    ]),
  }),
])

export const MAP_PRESETS = Object.freeze([
  Object.freeze({
    id: 'classic_med',
    label: 'Klassisches Mittelmeer',
    config: Object.freeze({map_type: 'inland_sea', size: 'medium', water: 'normal', climate: 'temperate', age: 'normal', resources: 'balanced'}),
  }),
  Object.freeze({
    id: 'arid_deserts',
    label: 'Trockene Wüstenreiche',
    config: Object.freeze({map_type: 'pangaea', size: 'medium', water: 'low', climate: 'arid', age: 'young', resources: 'sparse'}),
  }),
  Object.freeze({
    id: 'island_war',
    label: 'Inselkrieg',
    config: Object.freeze({map_type: 'archipelago', size: 'small', water: 'high', climate: 'wet', age: 'normal', resources: 'abundant'}),
  }),
  Object.freeze({
    id: 'twin_rivers',
    label: 'Zweistrom-Wiege',
    config: Object.freeze({map_type: 'river_valley', size: 'medium', water: 'low', climate: 'temperate', age: 'old', resources: 'abundant'}),
  }),
])

export const DEFAULT_MAP_CONFIG = Object.freeze({
  map_type: 'inland_sea',
  size: 'medium',
  water: 'normal',
  climate: 'temperate',
  age: 'normal',
  resources: 'balanced',
  seed: 19,
})

const ALLOWED_TYPES = new Set(MAP_TYPES.map(t => t.id))
const ALLOWED_SIZES = new Set(MAP_SIZES.map(s => s.id))
const ALLOWED_WATER = new Set(['low', 'normal', 'high'])
const ALLOWED_CLIMATE = new Set(['arid', 'temperate', 'wet'])
const ALLOWED_AGE = new Set(['young', 'normal', 'old'])
const ALLOWED_RESOURCES = new Set(['sparse', 'balanced', 'abundant'])

export function normalizeClientMapConfig(raw = null) {
  const src = (raw && typeof raw === 'object') ? raw : {}
  const parsedSeed = Number.parseInt(String(src.seed ?? DEFAULT_MAP_CONFIG.seed), 10)
  const seed = Number.isFinite(parsedSeed)
    ? Math.max(0, Math.min(2147483647, parsedSeed))
    : DEFAULT_MAP_CONFIG.seed

  return {
    map_type: ALLOWED_TYPES.has(src.map_type) ? src.map_type : DEFAULT_MAP_CONFIG.map_type,
    size: ALLOWED_SIZES.has(src.size) ? src.size : DEFAULT_MAP_CONFIG.size,
    water: ALLOWED_WATER.has(src.water) ? src.water : DEFAULT_MAP_CONFIG.water,
    climate: ALLOWED_CLIMATE.has(src.climate) ? src.climate : DEFAULT_MAP_CONFIG.climate,
    age: ALLOWED_AGE.has(src.age) ? src.age : DEFAULT_MAP_CONFIG.age,
    resources: ALLOWED_RESOURCES.has(src.resources) ? src.resources : DEFAULT_MAP_CONFIG.resources,
    seed,
  }
}

export function serializeMapConfig(config) {
  const norm = normalizeClientMapConfig(config)
  return {
    map_type: norm.map_type,
    size: norm.size,
    water: norm.water,
    climate: norm.climate,
    age: norm.age,
    resources: norm.resources,
    seed: norm.seed,
  }
}

export function loadMapConfig(storage, key = MAP_CONFIG_STORAGE_KEY) {
  if (!storage || typeof storage.getItem !== 'function') return normalizeClientMapConfig()
  try {
    const raw = storage.getItem(key)
    if (!raw) return normalizeClientMapConfig()
    return normalizeClientMapConfig(JSON.parse(raw))
  } catch {
    return normalizeClientMapConfig()
  }
}

export function saveMapConfig(storage, config, key = MAP_CONFIG_STORAGE_KEY) {
  const norm = serializeMapConfig(config)
  if (!storage || typeof storage.setItem !== 'function') return false
  try {
    storage.setItem(key, JSON.stringify(norm))
    return true
  } catch {
    return false
  }
}

export function formatMapBadge(cfg) {
  if (!cfg || typeof cfg !== 'object') return ''
  const shownType = cfg.resolved_map_type && cfg.map_type === 'random'
    ? `${MAP_TYPE_LABEL[cfg.resolved_map_type] || cfg.resolved_map_type} (Zufall)`
    : (MAP_TYPE_LABEL[cfg.map_type] || cfg.map_type || '')
  return cfg.map_type === 'world_map' && cfg.resolved_map_type === 'continents' ? 'Kontinente' : shownType
}

export function createPreviewScheduler(fetcher, {delayMs = 180, onData = () => {}, onError = () => {}, onLoading = () => {}} = {}) {
  let timer = null
  let seq = 0
  let controller = null

  function cancel() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (controller && typeof controller.abort === 'function') {
      controller.abort()
    }
    controller = null
  }

  function schedule(config, player = 'A') {
    cancel()
    const mySeq = ++seq
    const payload = serializeMapConfig(config)
    onLoading(true)
    timer = setTimeout(async () => {
      timer = null
      controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      try {
        const data = await fetcher(payload, player, controller?.signal)
        if (mySeq !== seq) return
        onLoading(false)
        onData(data)
      } catch (err) {
        if (mySeq !== seq || err?.name === 'AbortError') return
        onLoading(false)
        onError(err)
      }
    }, Math.max(0, delayMs))
  }

  return {schedule, cancel}
}

const PREVIEW_COLORS = Object.freeze({
  Meer: '#1d4d6e',
  Fluss: '#48a4c7',
  Aue: '#578753',
  Forst: '#315e3e',
  Hügel: '#84765b',
  Gebirge: '#67707a',
  Wüste: '#b89f69',
  Salzpfanne: '#8e9692',
  Sumpf: '#48604f',
})

const WORLD_COLORS = Object.freeze({
  ...PREVIEW_COLORS, Meer: '#113955', Fluss: '#54bde7', Aue: '#91ba68',
  Forst: '#45825d', Hügel: '#aa986c', Gebirge: '#646275', Wüste: '#ffcb63',
  Salzpfanne: '#efebcf', Sumpf: '#579584',
})

const CIV_PIN_COLORS = Object.freeze({
  A: '#ffe099',
  B: '#ff9284',
  C: '#79e0ff',
  D: '#b1a6ff',
  E: '#86c9bd',
})

export function renderMapPreviewCanvas(canvas, previewData) {
  if (!canvas || typeof canvas.getContext !== 'function') return false
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  const width = canvas.width || 300
  const height = canvas.height || 195
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = '#0c1824'
  ctx.fillRect(0, 0, width, height)

  const grid = previewData?.grid
  const tiles = previewData?.tiles
  if (!grid || !Array.isArray(tiles) || !tiles.length) return false

  const cols = Math.max(1, Number(grid.width) || 17)
  const rows = Math.max(1, Number(grid.height) || 13)
  const pad = 10
  const hexW = (width - pad * 2) / (cols + 0.5)
  // Pointy hexes overlap by half a radius on adjacent rows. Fit both polar edges.
  const size = Math.min(hexW / Math.sqrt(3), (height - pad * 2) / ((rows - 1) * 1.5 + 2))
  const world = previewData.resolved_map_type === 'world_map'
  const palette = world ? WORLD_COLORS : PREVIEW_COLORS
  const drawW = Math.sqrt(3) * size
  const stepY = 1.5 * size
  const totalW = drawW * (cols + 0.5)
  const totalH = stepY * (rows - 1) + 2 * size
  const ox = (width - totalW) * 0.5 + drawW * 0.5
  const oy = (height - totalH) * 0.5 + size

  for (let p = 0; p < tiles.length; p++) {
    const col = p % cols
    const row = Math.floor(p / cols)
    const cx = ox + col * drawW + (row % 2 ? drawW * 0.5 : 0)
    const cy = oy + row * stepY
    ctx.beginPath()
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 180) * (60 * k - 30)
      const vx = cx + size * 1.03 * Math.cos(ang)
      const vy = cy + size * 1.03 * Math.sin(ang)
      if (k === 0) ctx.moveTo(vx, vy)
      else ctx.lineTo(vx, vy)
    }
    ctx.closePath()
    ctx.fillStyle = palette[tiles[p]] || '#3b5364'
    ctx.fill()
    if (world && tiles[p] === 'Gebirge') {
      ctx.beginPath()
      ctx.moveTo(cx - size * .72, cy + size * .42)
      ctx.lineTo(cx, cy - size * .78)
      ctx.lineTo(cx + size * .72, cy + size * .42)
      ctx.closePath()
      ctx.fillStyle = '#fffaf1'
      ctx.fill()
    }
  }

  for (const start of (previewData.starts || [])) {
    const col = Number(start.col ?? (start.p % cols))
    const row = Number(start.row ?? Math.floor(start.p / cols))
    const cx = ox + col * drawW + (row % 2 ? drawW * 0.5 : 0)
    const cy = oy + row * stepY
    ctx.beginPath()
    ctx.arc(cx, cy, Math.max(4, size * 0.62), 0, Math.PI * 2)
    ctx.fillStyle = CIV_PIN_COLORS[start.civ] || '#ffe099'
    ctx.fill()
    ctx.strokeStyle = '#09131e'
    ctx.lineWidth = 1.6
    ctx.stroke()
  }
  return true
}
