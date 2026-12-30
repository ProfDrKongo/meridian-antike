(() => {
  const UNIT_SPRITE_FALLBACKS = Object.freeze({
    Holkan: '/assets/images/wache.webp',
    Schütze: '/assets/images/schuetze.webp',
    Streitwagen: '/assets/images/aegypten-streitwagen.webp',
    Hoplit: '/assets/images/wache.webp',
    Trireme: '/assets/images/aegypten-nil-bote.webp',
    Flussbarke: '/assets/images/aegypten-nil-bote.webp',
    Galeere: '/assets/images/trireme.webp',
    'Großtransporter': '/assets/images/trireme.webp',
    Kriegsgaleone: '/assets/images/trireme.webp',
    Wache: '/assets/images/wache.webp',
    Bote: '/assets/images/bote.webp',
    Siedler: '/assets/images/siedler.webp',
    Bauarbeiter: '/assets/images/bauarbeiter.webp',
  })
  const CIV_UNIT_SPRITE_FALLBACKS = Object.freeze({
    A: Object.freeze({
      Wache: '/assets/images/wache.webp',
      Bote: '/assets/images/bote.webp',
      Siedler: '/assets/images/siedler.webp',
      Bauarbeiter: '/assets/images/bauarbeiter.webp',
    }),
    B: Object.freeze({
      Wache: '/assets/images/perser-wache.webp',
      Bote: '/assets/images/perser-bote.webp',
      Siedler: '/assets/images/perser-siedler.webp',
      Bauarbeiter: '/assets/images/perser-bauarbeiter.webp',
    }),
    C: Object.freeze({
      Wache: '/assets/images/china-wache.webp',
      Bote: '/assets/images/china-bote.webp',
      Siedler: '/assets/images/china-siedler.webp',
      Bauarbeiter: '/assets/images/china-bauarbeiter.webp',
    }),
    D: Object.freeze({
      Wache: '/assets/images/israel-wache.webp',
      Bote: '/assets/images/israel-bote.webp',
      Siedler: '/assets/images/israel-siedler.webp',
      Bauarbeiter: '/assets/images/israel-bauarbeiter.webp',
    }),
  })
  const SHARED_UNIT_SPRITES = Object.freeze({
    Schütze: '/assets/images/archer.webp',
    Reiter: '/assets/images/reiter.webp',
    Katapult: '/assets/images/katapult.webp',
    Streitwagen: '/assets/images/chariot.webp',
    Hoplit: '/assets/images/hoplites.webp',
    Trireme: '/assets/images/trireme.webp',
    'Nil-Bote': '/assets/images/aegypten-nil-bote.webp',
    Flussbarke: '/assets/images/aegypten-nil-bote.webp',
    Galeere: '/assets/images/trireme.webp',
    'Großtransporter': '/assets/images/trireme.webp',
    Kriegsgaleone: '/assets/images/trireme.webp',
    Unsterbliche: '/assets/images/perser-unsterbliche.webp',
    'Königsbote': '/assets/images/perser-koenigsbote.webp',
    Armbrustschütze: '/assets/images/china-armbrustschuetze.webp',
    'Han-Pionier': '/assets/images/china-han-pionier.webp',
    Schleuderer: '/assets/images/israel-schleuderer.webp',
    Makkabäer: '/assets/images/israel-makkabaeer.webp',
  })
  const UNIT_SPRITES = Object.freeze({
    E: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      'Flussbarke': '/assets/images/maya-barke.webp',
      'Galeere': '/assets/images/maya-galeere.webp',
      'Großtransporter': '/assets/images/maya-transportschiff.webp',
      Wache: '/assets/images/maya/maya-wache.webp',
      Bote: '/assets/images/maya/maya-bote.webp',
      Siedler: '/assets/images/maya/maya-Siedler.webp',
      Bauarbeiter: '/assets/images/maya/maya-Bauarbeiter.webp',
      Holkan: '/assets/images/maya/holkan.webp',
    }),
    A: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/5820e3c5-05fa-4b0d-88b8-41c61a1004da.webp',
      Bauarbeiter: '/assets/images/87b2d8e6-b8c2-48d3-a460-4e4aa7ca8406.webp',
      Wache: '/assets/images/52ad00c2-4dc7-4456-8484-5b55999268e1.webp',
      Bote: '/assets/images/9f7e7ea2-c98f-4f86-957c-b9d6c23f1cd3.webp',
    }),
    B: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/df975531-80a5-42b0-8e1d-c23274b772cf.webp',
      Bauarbeiter: '/assets/images/8b2f82b9-d275-40a2-8790-89d672ec2ce8.webp',
      Wache: '/assets/images/94273341-6858-442f-bc6e-6dbc11e92b55.webp',
      Bote: '/assets/images/5d99f4cc-edb7-4fb3-870b-88fcf794d15f.webp',
    }),
    C: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/2fbc45dd-dc06-4779-8afd-de8ee9c9c17e.webp',
      Bauarbeiter: '/assets/images/1f6544e8-091d-4015-8f70-a9a3329e88c5.webp',
      Wache: '/assets/images/ed4a7fb2-943f-4880-a053-6d36711f6158.webp',
      Bote: '/assets/images/c8cf2210-d70d-47da-a0c5-58221849d518.webp',
    }),
    D: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/7fc91f4d-ed6e-4c12-8550-492191217fa3.webp',
      Bauarbeiter: '/assets/images/2d67c963-93d6-454a-8500-a11cbdc33f06.webp',
      Wache: '/assets/images/2aaeda2c-6115-466d-a3f1-d7c55ec9b012.webp',
      Bote: '/assets/images/7eac471b-1556-44d4-86a8-bd5bbba74ce8.webp',
      Schleuderer: '/assets/images/israel-schleuderer.webp',
    }),
  })
  const UNIT_ICONS = Object.freeze({
    Wache: '🛡',
    Bote: '🚩',
    Siedler: '⛺',
    Bauarbeiter: '⚒',
    Schütze: '🏹',
    Reiter: '🐎',
    Katapult: '💣',
    Streitwagen: '🛞',
    'Nil-Bote': '⛵',
    Unsterbliche: '⚔',
    'Königsbote': '📯',
    Armbrustschütze: '⚙',
    'Han-Pionier': '🧰',
    Schleuderer: '🎯',
    Makkabäer: '🛡',
    Holkan: '⚔',
    Hoplit: '🛡',
    Trireme: '⛵',
    Flussbarke: '🛶',
    Galeere: '⛵',
    'Großtransporter': '🚢',
    Kriegsgaleone: '⚓',
  })
  const BUILDING_ICONS = Object.freeze({
    Kornspeicher: '🌾',
    Bibliothek: '📚',
    Markt: '⚖',
    Kaserne: '⚔',
    Hafen: '⚓',
    Stadtmauer: '🏰',
    Aquädukt: '💧',
    Nilometer: '𓆣',
    Satrapenpalast: '🏛',
    Akademie: '🎓',
    Lehrhaus: '📜',
    Observatorium: '✦',
    Stufenpyramide: '▲',
  })
  const WONDER_ICONS = Object.freeze({
    'Große Pyramiden': '▲',
    'Große Bibliothek': '📜',
    'Hängende Gärten': '🌿',
    'Apadana von Persepolis': '👑',
    'Terrakotta-Armee': '🗿',
    'Große Mauer': '🧱',
    'Großer Leuchtturm': '🗼',
    'Seidenstraßen-Tor': '🪙',
  })
  const CIV_COLORS = Object.freeze({ A: '#f4c76b', B: '#e97d63', C: '#6fd2cf', D: '#a79eff', E: '#86c9bd', X: '#c8a878' })
  const LEADERS = Object.freeze({
    A: Object.freeze({
      name: 'Echnaton',
      realm: 'Ägypten · Memphis',
      portrait: '/assets/images/pharao-memphis.webp',
    }),
    B: Object.freeze({
      name: 'Xerxes',
      realm: 'Persien · Susa',
      portrait: '/assets/images/schah-susa.webp',
    }),
    C: Object.freeze({
      name: 'Sunzi',
      realm: 'China · Chang’an',
      portrait: '/assets/images/han-kaiser-chang-an.webp',
    }),
    D: Object.freeze({
      name: 'Salomon',
      realm: 'Israel · Jerusalem',
      portrait: '/assets/images/koenig-salomo-jerusalem.webp',
    }),
    E: Object.freeze({
      name: 'K’inich Janaab’ Pakal',
      realm: 'Ajaw · Maya · Palenque',
      portrait: '/assets/images/maya/pakal.webp',
    }),
  })

  function illustratedUnitSvg(kind, civ) {
    const accent = CIV_COLORS[civ] || '#c8a878'
    const icon = UNIT_ICONS[kind] || '⚔'
    const safeTitle = String(kind || 'Einheit').replace(/[<>&"']/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="${safeTitle}">` +
      `<defs><radialGradient id="g" cx="50%" cy="42%" r="56%">` +
      `<stop offset="0%" stop-color="#fffdf7"/><stop offset="72%" stop-color="#f3e3c2"/><stop offset="100%" stop-color="#d5b47e"/></radialGradient></defs>` +
      `<circle cx="48" cy="48" r="43" fill="url(#g)" stroke="#9e783d" stroke-width="3"/>` +
      `<circle cx="48" cy="48" r="36" fill="none" stroke="${accent}" stroke-width="2.4" opacity=".85"/>` +
      `<path d="M48 16 L66 28 L62 56 Q48 72 48 76 Q48 72 34 56 L30 28 Z" fill="#2c2419" stroke="#c89f55" stroke-width="2.2"/>` +
      `<text x="48" y="54" text-anchor="middle" font-size="28" fill="#ffe7b0">${icon}</text>` +
      `</svg>`
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
  }

  function resolveUnitAsset(kind, civ) {
    if (!kind || kind === 'Stadt') {
      return { sprite: null, fallback: null, icon: '🏛', color: CIV_COLORS[civ] || '#d8c6a3', mode: 'none' }
    }
    const raster = UNIT_SPRITES[civ]?.[kind] || SHARED_UNIT_SPRITES[kind] || null
    const vector = illustratedUnitSvg(kind, civ)
    const fallback = CIV_UNIT_SPRITE_FALLBACKS[civ]?.[kind] || UNIT_SPRITE_FALLBACKS[kind] || vector
    return {
      sprite: raster || vector,
      fallback,
      icon: UNIT_ICONS[kind] || '⚔',
      color: CIV_COLORS[civ] || '#d8c6a3',
      mode: raster ? 'sprite' : 'vector',
    }
  }
  const LOWEST_DIFFICULTY = 'serf'
  const DIFFICULTY_HINTS = Object.freeze({
    serf: 'Knecht · Leicht: +25 % Spieler-Ertrag (Zufriedenheit +5), KI defensiv & handelsfreudig.',
    knight: 'Mittel · Ausgewogene Standardregeln, KI neutral in Militär und Diplomatie.',
    duke: 'Gehoben · KI leicht offensiver und anspruchsvoller bei Verträgen.',
    king: 'Schwer · KI offensiv, streng in der Diplomatie & zurückhaltend beim Handel.',
    emperor: 'Höchste Stufe · KI sehr offensiv, kompromisslos in der Diplomatie & kaum handelsbereit.',
  })
  const startScreen = document.getElementById('start-screen')
  const gameShell = document.getElementById('game-shell')
  const realm = document.getElementById('start-realm')
  const mapSize = document.getElementById('start-map-size')
  const seed = document.getElementById('start-seed')
  const difficulty = document.getElementById('start-difficulty')
  const difficultyHint = document.getElementById('start-difficulty-hint')
  const leaderPortrait = document.getElementById('start-leader-portrait')
  const leaderNameEl = document.getElementById('start-leader-name')
  const leaderRealmEl = document.getElementById('start-leader-realm')
  const continueButton = document.getElementById('continue-game')
  const message = document.getElementById('start-message')
  const startButtons = [
    document.getElementById('start-human'),
    document.getElementById('start-arena'),
  ]

  function updateLeaderPreview() {
    const info = LEADERS[realm?.value] || LEADERS.A
    if (leaderPortrait) {
      leaderPortrait.src = info.portrait
      leaderPortrait.alt = (realm.value === 'E' ? 'Emblem · ' : 'Porträt · ') + info.name
    }
    if (leaderNameEl) leaderNameEl.textContent = info.name
    if (leaderRealmEl) leaderRealmEl.textContent = info.realm
  }

  function updateDifficultyHint() {
    if (!difficulty || !difficultyHint) return
    const value = DIFFICULTY_HINTS[difficulty.value] ? difficulty.value : LOWEST_DIFFICULTY
    difficulty.value = value
    difficultyHint.textContent = DIFFICULTY_HINTS[value]
  }

  if (realm) {
    realm.addEventListener('change', updateLeaderPreview)
    updateLeaderPreview()
  }

  if (difficulty) {
    difficulty.value = LOWEST_DIFFICULTY
    difficulty.addEventListener('change', updateDifficultyHint)
    updateDifficultyHint()
  }

  // A queued in-game dialog must not enter the top layer over the start screen.
  gameShell?.addEventListener?.('beforetoggle', event => {
    if (!startScreen.hidden && event.newState === 'open' && event.target.matches('dialog')) {
      event.preventDefault()
    }
  }, true)

  function showStart(options = {}) {
    realm.value = options.realm || 'A'
    updateLeaderPreview()
    seed.value = options.seed ?? '19'
    mapSize.value = options.map_size || 'medium'
    if (difficulty) {
      difficulty.value = options.difficulty && DIFFICULTY_HINTS[options.difficulty]
        ? options.difficulty
        : LOWEST_DIFFICULTY
      updateDifficultyHint()
    }
    continueButton.hidden = !options.canContinue
    message.textContent = ''
    // Hide the HUD before the menu is revealed or a closing dialog restores focus.
    gameShell.inert = true
    gameShell.hidden = true
    document.body?.classList?.add('is-start-screen')
    startScreen.hidden = false
    for (const dlg of gameShell.querySelectorAll?.('dialog[open]') ?? []) dlg.close()
    realm.focus()
    gameShell.setAttribute?.('aria-hidden', 'true')
  }

  function showGame() {
    startScreen.hidden = true
    gameShell.hidden = false
    gameShell.inert = false
    gameShell.removeAttribute?.('aria-hidden')
    document.body?.classList?.remove('is-start-screen')
    message.textContent = ''
    message.classList?.remove('is-error')
    window.requestAnimationFrame?.(() => {
      if (startScreen.hidden && !gameShell.hidden && !gameShell.querySelector?.('dialog[open]')) {
        document.getElementById('menu')?.focus?.()
      }
    })
  }

  function setBusy(busy) {
    for (const button of [...startButtons, continueButton]) {
      button.disabled = busy
    }
  }

  window.MeridianScreens = {
    showStart,
    showGame,
    setBusy,
    leaderInfo(civ) {
      return LEADERS[civ] || null
    },
    unitSprite(kind, civ) {
      if (!kind || kind === 'Stadt') return null
      return UNIT_SPRITES[civ]?.[kind] || SHARED_UNIT_SPRITES[kind] || illustratedUnitSvg(kind, civ)
    },
    unitSpriteFallback(kind, civ) {
      if (!kind || kind === 'Stadt') return null
      return CIV_UNIT_SPRITE_FALLBACKS[civ]?.[kind] || UNIT_SPRITE_FALLBACKS[kind] || illustratedUnitSvg(kind, civ)
    },
    resolveUnitAsset,
    unitIcon(kind) {
      return UNIT_ICONS[kind] || '⚔'
    },
    buildingIcon(name) {
      return BUILDING_ICONS[name] || '🏛'
    },
    wonderIcon(name) {
      return WONDER_ICONS[name] || '✦'
    },
    setMessage(text, isError = false) {
      message.textContent = text
      message.classList?.toggle('is-error', Boolean(isError && text))
    },
    mapLabel(size) {
      return Array.from(mapSize.options).find(option => option.value === size)?.dataset.label || 'Mittel'
    },
    selection() {
      return {
        realm: realm.value,
        seed: seed.value,
        map_size: mapSize.value,
        difficulty: difficulty?.value || LOWEST_DIFFICULTY,
      }
    },
  }
})()