(() => {
  const UNIT_SPRITE_FALLBACKS = Object.freeze({
    Schütze: '/assets/images/Schuetze.jpeg',
    Streitwagen: '/assets/images/Aegypten-Streitwagen.jpeg',
    Hoplit: '/assets/images/wache.png',
    Trireme: '/assets/images/Aegypten-Nil-Bote.jpeg',
  })
  const SHARED_UNIT_SPRITES = Object.freeze({
    Schütze: '/assets/images/archer.webp',
    Reiter: '/assets/images/Reiter.jpeg',
    Katapult: '/assets/images/Katapult.jpeg',
    Streitwagen: '/assets/images/chariot.webp',
    Hoplit: '/assets/images/hoplites.webp',
    Trireme: '/assets/images/trireme.webp',
    'Nil-Bote': '/assets/images/Aegypten-Nil-Bote.jpeg',
    Unsterbliche: '/assets/images/Perser-Unsterbliche.jpeg',
    'Königsbote': '/assets/images/Perser-Koenigsbote.jpeg',
    Armbrustschütze: '/assets/images/China-Armbrustschuetze.jpeg',
    'Han-Pionier': '/assets/images/China-Han-Pionier.jpeg',
    Schleuderer: '/assets/images/Israel-Schleuderer.jpeg',
    Makkabäer: '/assets/images/Israel-Makkabaeer.jpeg',
  })
  const UNIT_SPRITES = Object.freeze({
    A: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/siedler.png',
      Bauarbeiter: '/assets/images/bauarbeiter.png',
      Wache: '/assets/images/wache.png',
      Bote: '/assets/images/bote.png',
    }),
    B: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/Perser-Siedler.jpeg',
      Bauarbeiter: '/assets/images/Perser-Bauarbeiter.jpeg',
      Wache: '/assets/images/Perser-Wache.jpeg',
      Bote: '/assets/images/Perser-Bote.jpeg',
    }),
    C: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/China-Siedler.jpeg',
      Bauarbeiter: '/assets/images/China-Bauarbeiter.jpeg',
      Wache: '/assets/images/China-Wache.jpeg',
      Bote: '/assets/images/China-Bote.jpeg',
    }),
    D: Object.freeze({
      ...SHARED_UNIT_SPRITES,
      Siedler: '/assets/images/Israel-Siedler.jpeg',
      Bauarbeiter: '/assets/images/Israel-Bauarbeiter.jpeg',
      Wache: '/assets/images/Israel-Wache.jpeg',
      Bote: '/assets/images/Israel-Bote.jpeg',
      Schleuderer: '/assets/images/Israel-Schleuderer.jpeg',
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
    Hoplit: '🛡',
    Trireme: '⛵',
  })
  const BUILDING_ICONS = Object.freeze({
    Kornspeicher: '🌾',
    Bibliothek: '📚',
    Markt: '⚖',
    Kaserne: '⚔',
    Stadtmauer: '🏰',
    Aquädukt: '💧',
    Nilometer: '𓆣',
    Satrapenpalast: '🏛',
    Akademie: '🎓',
    Lehrhaus: '📜',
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
  const CIV_COLORS = Object.freeze({ A: '#f4c76b', B: '#e97d63', C: '#6fd2cf', D: '#a79eff', X: '#c8a878' })
  const LEADERS = Object.freeze({
    A: Object.freeze({
      name: 'Echnaton',
      realm: 'Ägypten · Memphis',
      portrait: '/assets/images/' + encodeURIComponent('Pharao (Memphis).jpeg'),
    }),
    B: Object.freeze({
      name: 'Xerxes',
      realm: 'Persien · Susa',
      portrait: '/assets/images/' + encodeURIComponent('Schah (Susa).jpeg'),
    }),
    C: Object.freeze({
      name: 'Sunzi',
      realm: 'China · Chang’an',
      portrait: '/assets/images/' + encodeURIComponent("Han-Kaiser (Chang'an).jpeg"),
    }),
    D: Object.freeze({
      name: 'Salomon',
      realm: 'Israel · Jerusalem',
      portrait: '/assets/images/' + encodeURIComponent('König Salomo (Jerusalem).jpeg'),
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
    const fallback = UNIT_SPRITE_FALLBACKS[kind] || vector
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
      leaderPortrait.alt = 'Porträt · ' + info.name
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
    startScreen.hidden = false
    gameShell.hidden = !options.canContinue
    gameShell.inert = true
    realm.focus()
  }

  function showGame() {
    startScreen.hidden = true
    gameShell.hidden = false
    gameShell.inert = false
    message.textContent = ''
    window.requestAnimationFrame(() => document.getElementById('menu').focus())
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
    unitSpriteFallback(kind) {
      if (!kind || kind === 'Stadt') return null
      return UNIT_SPRITE_FALLBACKS[kind] || illustratedUnitSvg(kind)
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
    setMessage(text) {
      message.textContent = text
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