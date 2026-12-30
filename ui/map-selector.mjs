import {
  MAP_PRESETS,
  MAP_SIZES,
  MAP_TYPES,
  MAP_TYPE_LABEL,
  WORLD_SLIDERS,
  createPreviewScheduler,
  loadMapConfig,
  normalizeClientMapConfig,
  renderMapPreviewCanvas,
  saveMapConfig,
  serializeMapConfig,
} from './map-config.mjs?v=mapcfg3'

const worldWaterLabels = {low: 'Wenig', normal: 'Normal', high: 'Viel'}

export function applyMapSelection(config, patch) {
  const next = normalizeClientMapConfig({...config, ...patch})
  if (patch.map_type === 'world_map') next.size = 'large'
  const fallback = next.map_type === 'world_map' && next.size !== 'large'
  if (fallback) next.map_type = 'continents'
  return {config: next, fallback}
}

export function mayaSelection(player, size, requested) {
  const selected = player === 'E'
  const available = !selected && size !== 'tiny'
  return {
    include: selected || (available && Boolean(requested)),
    available,
    label: selected ? 'Maya als eigenes Reich gewählt'
      : available ? 'Maya als zusätzliches KI-Reich' : 'Winzig bietet Platz für zwei Reiche',
  }
}

export function createMapSelector({onChange = () => {}, getPlayer = () => 'A'} = {}) {
  const byId = id => document.getElementById(id)
  const panel = document.querySelector('.start-panel')
  const tabRealm = byId('start-tab-realm')
  const tabWorld = byId('start-tab-world')
  const paneRealm = byId('start-pane-realm')
  const paneWorld = byId('start-pane-world')
  const studio = byId('start-map-studio')
  const nativeSeed = byId('start-seed')
  const nativeSize = byId('start-map-size')

  let config = loadMapConfig(typeof localStorage !== 'undefined' ? localStorage : null)
  const maya = byId('include-maya')
  let extraMaya = Boolean(maya?.checked)
  const nativeWorld = byId('start-world-map')
  const nativeHint = byId('start-map-hint')
  const defaultHint = nativeHint?.textContent
  let customized = config.map_type === 'world_map'
  let worldFallback = false
  let worldHint = null

  function el(parent, tag, text, cls) {
    const node = document.createElement(tag)
    if (text != null) node.textContent = text
    if (cls) node.className = cls
    parent?.append(node)
    return node
  }

  function syncNativeControls() {
    if (nativeSeed && String(nativeSeed.value) !== String(config.seed)) {
      nativeSeed.value = String(config.seed)
    }
    if (nativeSize && ['small', 'medium', 'large'].includes(config.size)) {
      nativeSize.value = config.size
    }
  }

  const scheduler = createPreviewScheduler(
    async (payload, player, signal) => {
      const include = mayaSelection(player, payload.size, extraMaya).include
      const res = await fetch('/api/map/preview' + (include ? '?include_maya=true' : ''), {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Meridian': '1'},
        body: JSON.stringify({map_config: payload, player, include_maya: include}),
        signal,
      })
      if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new Error(text || `HTTP ${res.status}`)
      }
      return await res.json()
    },
    {
      delayMs: 180,
      onLoading(isLoading) {
        const status = byId('map-preview-status')
        if (status && isLoading) status.textContent = 'Berechne Vorschau …'
      },
      onData(data) {
        renderMapPreviewCanvas(byId('map-preview-canvas'), data)
        byId('map-world-legend').hidden = data.resolved_map_type !== 'world_map'
        const status = byId('map-preview-status')
        if (status) {
          const resolvedLabel = MAP_TYPE_LABEL[data.resolved_map_type] || data.resolved_map_type
          const s = data.stats || {}
          status.textContent = `${resolvedLabel} · ${data.grid.width}×${data.grid.height} · ${s.land_pct ?? 0}% Land · ${s.water_pct ?? 0}% Meer · Seed ${data.seed}`
          status.classList.remove('is-error')
        }
      },
      onError(err) {
        const status = byId('map-preview-status')
        if (status) {
          status.textContent = 'Vorschau fehlgeschlagen: ' + (err?.message || 'Netzwerkfehler')
          status.classList.add('is-error')
        }
      },
    }
  )

  function updateConfig(patch, {refreshPreview = true} = {}) {
    const selection = applyMapSelection(config, patch)
    worldFallback = selection.fallback
    config = selection.config
    customized = true
    saveMapConfig(typeof localStorage !== 'undefined' ? localStorage : null, config)
    syncNativeControls()
    paintActiveStates()
    if (refreshPreview && !paneWorld?.hidden) {
      scheduler.schedule(config, getPlayer())
    }
    onChange(serializeMapConfig(config))
  }

  let typeButtons = []
  let sizeButtons = []
  let sliderButtons = new Map()
  let seedInput = null

  function paintActiveStates() {
    const worldActive = config.map_type === 'world_map' && config.size === 'large'
    const fallback = worldFallback || (config.map_type === 'world_map' && !worldActive)
    const hint = fallback ? 'Die Weltkarte braucht Groß. Auf kleineren Karten spielst du Kontinente.'
      : worldActive ? 'Weltkarte ausgewählt · Größe auf Groß gesetzt.' : ''
    if (worldHint) {
      worldHint.textContent = hint
      worldHint.hidden = !hint
    }
    nativeWorld?.setAttribute('aria-pressed', String(worldActive))
    const selection = mayaSelection(getPlayer(), config.size, extraMaya)
    if (maya) {
      maya.disabled = !selection.available
      maya.checked = selection.include
      byId('maya-start-label').textContent = selection.label
    }
    const count = config.size === 'tiny' ? 2 : selection.include ? 5 : 4
    if (nativeHint) nativeHint.textContent = hint || defaultHint.replace('4 Reiche', count + ' Reiche')
    const effectiveType = fallback ? 'continents' : config.map_type
    for (const [id, btn] of typeButtons) {
      btn.setAttribute('aria-pressed', String(effectiveType === id))
    }
    for (const [id, btn] of sizeButtons) {
      btn.setAttribute('aria-pressed', String(config.size === id))
    }
    for (const [key, entries] of sliderButtons.entries()) {
      for (const [val, btn] of entries) {
        btn.setAttribute('aria-pressed', String(config[key] === val))
        if (key === 'water') btn.textContent = worldActive ? worldWaterLabels[val] : btn.dataset.label
      }
    }
    if (seedInput && String(seedInput.value) !== String(config.seed)) {
      seedInput.value = String(config.seed)
    }
  }

  function buildStudio() {
    if (!studio) return
    studio.replaceChildren()

    // The Earth card sits directly below the size selector.
    const colTypes = el(studio, 'section', undefined, 'map-studio-col map-studio-types')
    el(colTypes, 'h3', 'Kartentyp')
    const typeGrid = el(colTypes, 'div', undefined, 'map-type-grid')
    function typeCard(parent, t) {
      const btn = el(parent, 'button', undefined, 'map-type-card')
      btn.type = 'button'
      btn.dataset.mapType = t.id
      btn.innerHTML = t.svg +
        `<span class="map-type-copy"><strong>${t.label}</strong><small>${t.tagline}</small></span>`
      btn.onclick = () => updateConfig({map_type: t.id})
      return [t.id, btn]
    }
    typeButtons = MAP_TYPES.filter(t => t.id !== 'world_map').map(t => typeCard(typeGrid, t))

    // Column 2: Size, 3-way world sliders, Quick Presets, Seed + Dice
    const colOpts = el(studio, 'section', undefined, 'map-studio-col map-studio-opts')
    el(colOpts, 'h3', 'Kartengröße & Weltregler')
    const sizeRow = el(colOpts, 'div', undefined, 'map-size-row')
    sizeButtons = MAP_SIZES.map(s => {
      const btn = el(sizeRow, 'button', undefined, 'map-seg-btn')
      btn.type = 'button'
      btn.dataset.mapSize = s.id
      el(btn, 'strong', s.label)
      el(btn, 'small', s.realms)
      btn.onclick = () => updateConfig({size: s.id})
      return [s.id, btn]
    })

    typeButtons.push(typeCard(colOpts, MAP_TYPES.find(t => t.id === 'world_map')))
    worldHint = el(colOpts, 'p', '', 'map-world-hint')
    worldHint.setAttribute('role', 'status')

    sliderButtons = new Map()
    for (const slider of WORLD_SLIDERS) {
      const group = el(colOpts, 'div', undefined, 'map-slider-row')
      el(group, 'span', slider.label, 'map-slider-label')
      const seg = el(group, 'div', undefined, 'map-slider-seg')
      const entries = slider.options.map(opt => {
        const btn = el(seg, 'button', opt.label, 'map-seg-btn')
        btn.type = 'button'
        btn.dataset.label = opt.label
        btn.onclick = () => updateConfig({[slider.key]: opt.value})
        return [opt.value, btn]
      })
      sliderButtons.set(slider.key, entries)
    }

    const seedRow = el(colOpts, 'div', undefined, 'map-seed-row')
    const seedLabel = el(seedRow, 'label', 'Seed')
    seedInput = el(seedLabel, 'input')
    seedInput.type = 'number'
    seedInput.id = 'studio-seed'
    seedInput.min = '0'
    seedInput.max = '2147483647'
    seedInput.value = String(config.seed)
    seedInput.addEventListener('input', () => {
      const val = Number.parseInt(seedInput.value, 10)
      if (Number.isFinite(val)) updateConfig({seed: val})
    })
    const diceBtn = el(seedRow, 'button', '🎲 Zufall', 'map-dice-btn')
    diceBtn.type = 'button'
    diceBtn.title = 'Zufälligen Seed würfeln'
    diceBtn.onclick = () => {
      const nextSeed = Math.floor(Math.random() * 99999) + 1
      updateConfig({seed: nextSeed})
    }

    const presetWrap = el(colOpts, 'div', undefined, 'map-preset-row')
    for (const preset of MAP_PRESETS) {
      const btn = el(presetWrap, 'button', preset.label, 'map-preset-btn')
      btn.type = 'button'
      btn.onclick = () => updateConfig({...preset.config})
    }

    // Column 3: Live Canvas Mini-Preview
    const colPrev = el(studio, 'section', undefined, 'map-studio-col map-studio-preview')
    el(colPrev, 'h3', 'Live-Vorschau')
    const canvas = el(colPrev, 'canvas')
    canvas.id = 'map-preview-canvas'
    canvas.width = 720
    canvas.height = 480
    canvas.setAttribute('aria-label', 'Karten-Vorschau')
    const legend = el(colPrev, 'div', undefined, 'map-world-legend')
    legend.id = 'map-world-legend'
    legend.hidden = true
    for (const label of ['Land', 'Wüste', 'Gebirge', 'Start']) el(legend, 'span', label)
    const status = el(colPrev, 'p', 'Wähle Parameter für eine Live-Vorschau.', 'map-preview-status')
    status.id = 'map-preview-status'
    status.setAttribute('role', 'status')
    status.setAttribute('aria-live', 'polite')

    paintActiveStates()
  }

  function showTab(which) {
    const isWorld = which === 'world'
    if (tabRealm) tabRealm.setAttribute('aria-selected', String(!isWorld))
    if (tabWorld) tabWorld.setAttribute('aria-selected', String(isWorld))
    if (paneRealm) paneRealm.hidden = isWorld
    if (paneWorld) paneWorld.hidden = !isWorld
    panel?.classList?.toggle('is-world-tab', isWorld)
    if (isWorld) scheduler.schedule(config, getPlayer())
  }

  tabRealm?.addEventListener('click', () => showTab('realm'))
  tabWorld?.addEventListener('click', () => showTab('world'))

  function updatePlayers() {
    paintActiveStates()
    if (!paneWorld?.hidden) scheduler.schedule(config, getPlayer())
  }
  maya?.addEventListener('change', () => {
    extraMaya = maya.checked
    updatePlayers()
  })
  byId('start-realm')?.addEventListener('change', updatePlayers)
  nativeWorld?.addEventListener('click', () => {
    updateConfig({map_type: 'world_map'}, {refreshPreview: false})
    showTab('world')
    byId('start-tab-world')?.focus()
  })

  nativeSeed?.addEventListener('change', () => {
    const val = Number.parseInt(nativeSeed.value, 10)
    if (Number.isFinite(val)) updateConfig({seed: val}, {refreshPreview: !paneWorld?.hidden})
  })
  nativeSize?.addEventListener('change', () => {
    if (['small', 'medium', 'large'].includes(nativeSize.value)) {
      updateConfig({size: nativeSize.value}, {refreshPreview: !paneWorld?.hidden})
    }
  })

  buildStudio()
  syncNativeControls()

  return {
    getConfig: () => serializeMapConfig(config),
    includeMaya: (player, size) => mayaSelection(player, size, extraMaya).include,
    restoreWorldSelection() {
      if (config.map_type === 'world_map') syncNativeControls()
      updatePlayers()
    },
    isCustomized: () => customized,
    showTab,
    syncFromGame(nextCfg) {
      if (!nextCfg) return
      config = normalizeClientMapConfig(nextCfg)
      worldFallback = false
      saveMapConfig(typeof localStorage !== 'undefined' ? localStorage : null, config)
      syncNativeControls()
      paintActiveStates()
    },
    refreshPreview() {
      scheduler.schedule(config, getPlayer())
    },
  }
}
