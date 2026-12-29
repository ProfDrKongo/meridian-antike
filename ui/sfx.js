// Standalone Sound Effects module for Meridian · Antike.
// Drop into ui/sfx.js and load before game.js (or hook via window.sfx).
(() => {
  const FILES = {
    move: 'move.wav',
    newGame: 'new_game.wav',
    endTurn: 'end_turn.wav',
    yourTurn: 'your_turn.wav',
    melee: 'melee.wav',
    sword: 'sword.wav',
    spear: 'spear.wav',
    chariot: 'chariot.wav',
    ranged: 'ranged.wav',
    found: 'found.wav',
    produce: 'produce.wav',
    buildingDone: 'building_done.wav',
    research: 'research.wav',
    trade: 'trade.wav',
    peace: 'peace.wav',
    war: 'war.wav',
    deny: 'deny.wav',
    victory: 'victory.wav',
    defeat: 'defeat.wav',
  }

  // Per-cue relative gain balance so subtle UI cues don't overpower combat or music.
  const GAIN = {
    move: 0.72,
    newGame: 0.75,
    endTurn: 0.80,
    yourTurn: 0.78,
    melee: 0.90,
    sword: 0.88,
    spear: 0.88,
    chariot: 0.86,
    ranged: 0.88,
    found: 0.85,
    produce: 0.76,
    buildingDone: 0.82,
    research: 0.75,
    trade: 0.82,
    peace: 0.80,
    war: 0.92,
    deny: 0.68,
    victory: 0.88,
    defeat: 0.85,
  }

  let enabled = localStorage.getItem('antike.sfx.enabled') !== '0'
  let masterMuted = localStorage.getItem('antike.music.enabled') === '0'
  let volume = (() => {
    const raw = localStorage.getItem('antike.sfx.volume')
    const num = raw === null ? 0.7 : Number(raw)
    return Number.isFinite(num) && num >= 0 && num <= 1 ? num : 0.7
  })()

  let audioCtx = null
  function ensureCtx() {
    if (audioCtx) return audioCtx
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    try { audioCtx = new Ctx() } catch { return null }
    return audioCtx
  }

  function playSynthCue(name) {
    const ctx = ensureCtx()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const now = ctx.currentTime
    const gainLevel = Math.max(0.01, Math.min(1, volume))
    if (name === 'click') {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(620, now)
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.045)
      gain.gain.setValueAtTime(0.09 * gainLevel, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.055)
    } else if (name === 'wonder') {
      const freqs = [293.66, 369.99, 440.0, 587.33]
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        const start = now + idx * 0.085
        osc.frequency.setValueAtTime(f, start)
        gain.gain.setValueAtTime(0.001, start)
        gain.gain.linearRampToValueAtTime(0.11 * gainLevel, start + 0.04)
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.85)
        osc.connect(gain).connect(ctx.destination)
        osc.start(start)
        osc.stop(start + 0.88)
      })
    }
  }

  const lastPlayed = new Map()
  const baseAudio = new Map()

  function getTemplate(name) {
    const file = FILES[name]
    if (!file) return null
    if (!baseAudio.has(name)) {
      const audio = new Audio('/sfx/' + file)
      audio.preload = 'auto'
      baseAudio.set(name, audio)
    }
    return baseAudio.get(name)
  }

  function play(name, minGapMs = 70) {
    if (!enabled || masterMuted || volume <= 0) return
    const isSynth = name === 'click' || name === 'wonder'
    if (!isSynth && !FILES[name]) return
    const now = performance.now()
    if (now - (lastPlayed.get(name) || 0) < minGapMs) return
    lastPlayed.set(name, now)
    if (isSynth) {
      playSynthCue(name)
      return
    }
    const template = getTemplate(name)
    if (!template) return
    const node = template.cloneNode()
    node.volume = Math.max(0, Math.min(1, volume * (GAIN[name] ?? 0.8)))
    node.play().catch(() => {})
  }

  function playForAction(action, view) {
    if (!action) return
    switch (action.type) {
      case 'MOVE':
        play('move')
        break
      case 'FOUND_CITY':
        play('found')
        break
      case 'PRODUCE':
        play('produce')
        break
      case 'RESEARCH':
        play('research')
        break
      case 'END_TURN':
        play('endTurn')
        break
      case 'DIPLOMACY':
        if (action.mode === 'WAR') play('war', 250)
        else if (action.mode === 'TRADE') play('trade', 150)
        else if (action.mode === 'PEACE') play('peace', 150)
        break
      case 'ATTACK': {
        const kind = view?.units?.[action.unit]?.k
        if (kind === 'Streitwagen') play('chariot')
        else if (kind === 'Schütze' || kind === 'Armbrustschütze') play('ranged')
        else if (kind === 'Unsterbliche') play('sword')
        else if (kind === 'Wache' || kind === 'Bote') play('spear')
        else play('melee')
        break
      }
    }
  }

  function countBuildings(state) {
    return Object.values(state?.v?.cities || {}).reduce(
      (sum, city) => sum + (city.buildings?.length || 0), 0
    )
  }

  function notifyTransition(prevState, nextState) {
    if (!nextState) return
    if (!prevState || prevState.game !== nextState.game) {
      if (nextState.n === 0) play('newGame', 250)
      return
    }
    if (nextState.winner && !prevState.winner) {
      if (nextState.mode === 'human') {
        play(nextState.winner === nextState.player ? 'victory' : 'defeat', 300)
      } else {
        play('victory', 300)
      }
      return
    }
    if (countBuildings(nextState) > countBuildings(prevState)) {
      play('buildingDone', 200)
    }
    const prevWars = new Set(prevState.v?.wars || [])
    const newWar = (nextState.v?.wars || []).some(w => !prevWars.has(w))
    if (newWar) {
      play('war', 300)
      return
    }
    if (
      nextState.mode === 'human' &&
      prevState.active !== nextState.player &&
      nextState.active === nextState.player &&
      !nextState.winner
    ) {
      play('yourTurn', 200)
    }
  }

  function mountControls() {
    const panel = document.querySelector('.music-panel')
    if (!panel || document.getElementById('sfx-controls')) return
    const summary = panel.querySelector('summary')
    if (summary && summary.textContent.trim() === 'Hintergrundmusik') {
      summary.textContent = 'Musik & Soundeffekte'
    }
    const box = document.createElement('div')
    box.id = 'sfx-controls'
    box.className = 'sfx-controls'
    box.style.marginTop = '10px'
    box.style.paddingTop = '8px'
    box.style.borderTop = '1px solid var(--line, #444737)'

    const toggleLabel = document.createElement('label')
    toggleLabel.className = 'inline-toggle'
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.id = 'sfx-enabled'
    checkbox.checked = enabled
    toggleLabel.append(checkbox, ' Soundeffekte aktiv')

    const sliderRow = document.createElement('div')
    sliderRow.className = 'row'
    sliderRow.style.marginTop = '6px'
    const volLabel = document.createElement('label')
    volLabel.htmlFor = 'sfx-volume'
    volLabel.textContent = 'Effekt-Lautstärke'
    volLabel.style.margin = '0'
    const slider = document.createElement('input')
    slider.type = 'range'
    slider.id = 'sfx-volume'
    slider.min = '0'
    slider.max = '1'
    slider.step = '0.05'
    slider.value = String(volume)
    slider.style.flex = '1'
    slider.style.accentColor = 'var(--gold, #e7c68c)'
    const testBtn = document.createElement('button')
    testBtn.type = 'button'
    testBtn.className = 'location'
    testBtn.textContent = 'Test'
    testBtn.onclick = () => play('yourTurn', 0)

    checkbox.addEventListener('change', () => {
      enabled = checkbox.checked
      localStorage.setItem('antike.sfx.enabled', enabled ? '1' : '0')
      if (enabled) play('move', 0)
    })
    slider.addEventListener('input', () => {
      volume = Number(slider.value)
      localStorage.setItem('antike.sfx.volume', String(volume))
    })

    sliderRow.append(volLabel, slider, testBtn)
    box.append(toggleLabel, sliderRow)
    panel.append(box)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountControls)
  } else {
    mountControls()
  }

  window.sfx = {
    play,
    playForAction,
    notifyTransition,
    mountControls,
    isEnabled: () => enabled && !masterMuted,
    setMasterMuted(muted) {
      masterMuted = Boolean(muted)
    },
    setEnabled(next) {
      enabled = Boolean(next)
      localStorage.setItem('antike.sfx.enabled', enabled ? '1' : '0')
    },
  }
})()
