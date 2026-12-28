const $ = id => document.getElementById(id)
const write = (id, value) => { $(id).textContent = value }
const colors = {A: '#ffe099', B: '#ff9284', C: '#79e0ff'}
const terrainColors = {Aue: '#8c9a60', Forst: '#526f55', Salz: '#d3b382', Glas: '#9eb5b6', Meer: '#477782', Gebirge: '#8e8175', Wüste: '#c79760', Fluss: '#69a5a3'}
const diplomacy = {WAR: 'Krieg erklären', TRADE: 'Handel anbieten', PEACE: 'Frieden anbieten'}
const cityRegions = [
  {capital: 'Memphis', hex: 37, square: 10, names: ['Theben', 'Abydos', 'Elephantine', 'Sais', 'Bubastis', 'Hermopolis']},
  {capital: 'Susa', hex: 47, square: 16, names: ['Pasargadae', 'Persepolis', 'Ekbatana', 'Anschan', 'Gabae', 'Bactra']},
  {capital: 'Chang’an', hex: 178, square: 67, names: ['Xianyang', 'Luoyang', 'Handan', 'Linzi', 'Jinyang', 'Chengdu']}
]
const leaders = {
  A: {name: 'Ramses II.', court: 'Pharao am Nil'},
  B: {name: 'Kyros der Große', court: 'König der Achämeniden'},
  C: {name: 'Qin Shi Huang', court: 'Erster Kaiser der Qin'}
}
let state, head = 0, plan = [], busy = false, auto = false, selected = null

const human = () => state.mode === 'human' && state.active === state.player
const viewer = () => state.mode === 'arena' ? state.active : state.player
const economy = () => state.v.economy || state.v.civs?.[viewer()]
const atLiveTurn = () => human() && head === state.n && !state.winner
const options = () => atLiveTurn() ? state.v.options || [] : []
const profileName = realm => state.profiles[realm]?.name || realm
const cost = ([work, gold]) => work + ' Arbeit · ' + gold + ' Gold'
const yields = values => values.map((value, i) => value + ' ' + ['Nahrung', 'Arbeit', 'Gold', 'Wissen'][i]).join(' · ')
const prereq = names => names.length ? ' · Voraussetzung ' + names.join(', ') : ''

function add(parent, tag, content, className) {
  const element = document.createElement(tag)
  if (content !== undefined) element.textContent = content
  if (className) element.className = className
  parent.append(element)
  return element
}

async function api(url, body) {
  const response = await fetch('/' + url, body === undefined ? {} : {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Meridian': '1'},
    body: JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) {
    const error = Error(typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail))
    error.status = response.status
    throw error
  }
  return data
}

async function run(fn) {
  if (busy) return
  busy = true
  controls()
  write('msg', 'Zug wird verarbeitet …')
  try {
    await fn()
    write('msg', '')
  } catch (error) {
    auto = false
    write('msg', error.message)
  } finally {
    busy = false
    if (state) render()
    else controls()
  }
  if (auto && !state.winner) setTimeout(() => { if (auto && !busy) step() }, 500)
}

function controls() {
  for (const id of ['arena', 'human', 'back', 'next', 'slider', 'live', 'go', 'undo', 'debug', 'auto']) {
    $(id).disabled = busy || auto || !state
  }
  $('human').disabled = $('arena').disabled = busy || auto
  for (const button of document.querySelectorAll('button[data-action]')) {
    button.disabled = busy || plan.length >= 8 || button.dataset.conflict === 'true'
  }
  if (!state) return
  $('auto').disabled = state.mode !== 'arena' || state.n !== head || !!state.winner
  $('back').disabled ||= state.n === 0
  $('next').disabled ||= state.n === head
  $('live').disabled ||= state.n === head
  $('go').disabled ||= state.n !== head || !!state.winner
  $('undo').disabled ||= !plan.length
  $('undo').hidden = !human()
  $('auto').hidden = state.mode !== 'arena'
  write('auto', auto ? 'Pause' : 'Automatik')
  write('go', human() ? 'Zug beenden' : 'KI-Zug')
}

async function newGame(mode) {
  state = await api('new?mode=' + mode + '&player=' + $('realm').value + '&seed=' + encodeURIComponent($('seed').value), {})
  localStorage.antike = state.game
  head = 0
  plan = []
  selected = null
}

function start(mode) {
  run(() => newGame(mode))
}

function seek(n) {
  run(async () => {
    state = await api('frame?game=' + state.game + '&n=' + Math.min(head, Math.max(0, n)))
    plan = []
    selected = null
  })
}

function step() {
  run(async () => {
    state = await api('step?game=' + state.game + '&n=' + head, plan)
    head = state.n
    plan = []
    selected = null
    if (state.winner) auto = false
  })
}

function preview(actions) {
  run(async () => {
    state = await api('step?game=' + state.game + '&n=' + head + '&preview=true', actions)
    plan = actions
  })
}

function actionButton(parent, action, label) {
  const button = add(parent, 'button', label)
  button.dataset.action = ''
  button.dataset.conflict = String(!!action.other && plan.some(item => item.other === action.other))
  button.onclick = () => preview([...plan, action])
}

function describeAction(action) {
  const unit = state.v.units?.[action.unit]
  const actor = unit ? unit.k + ' ' + action.unit : action.unit
  switch (action.type) {
    case 'MOVE': return actor + ' → Feld ' + action.to
    case 'ATTACK': {
      const [kind, id] = action.target.split(':')
      const position = state.v.cities?.[id]?.p ??
        state.v.visibleEnemies?.find(enemy => enemy[0] === action.target)?.[2]
      const target = kind === 'cities' && position != null ? cityName(position) :
        action.target.replace('cities:', 'Stadt ').replace('units:', 'Einheit ')
      return actor + ' greift ' + target + ' an'
    }
    case 'FOUND_CITY': return actor + ' gründet eine Stadt'
    case 'RESEARCH': return action.tech + ' erforschen'
    case 'PRODUCE': {
      const city = state.v.cities?.[action.city]
      return action.item + ' in ' + (city ? cityName(city.p) : 'Stadt ' + action.city) + ' beginnen'
    }
    case 'DIPLOMACY': return diplomacy[action.mode] + ' · ' + profileName(action.other)
    case 'END_TURN': return 'Zug beenden'
    default: return Object.values(action).join(' · ')
  }
}

function cityName(position) {
  const width = state.grid?.width || state.v.width || 9
  const layout = state.grid?.layout === 'odd-r' ? 'hex' : 'square'
  const capital = cityRegions.find(region => region[layout] === position)
  if (capital) return capital.capital

  // The town name depends on its founding site, so ownership and visibility never change it.
  const distance = region => {
    const anchor = region[layout]
    return Math.hypot(position % width - anchor % width, Math.floor(position / width) - Math.floor(anchor / width))
  }
  const region = cityRegions.reduce((nearest, candidate) => distance(candidate) < distance(nearest) ? candidate : nearest)
  return region.names[position % region.names.length] + ' · ' + position
}

function cityGrowth(population) {
  if (population == null) return undefined
  if (population >= 6) return 3
  return population >= 3 ? 2 : 1
}

function cityGrowthLabel(population) {
  const growth = cityGrowth(population)
  return ['Siedlung', 'Stadt', 'Metropole'][growth - 1]
}

function productionText(city) {
  if (!city.build) return 'Produktion frei'
  const requirement = state.buildings?.[city.build] ||
    state.catalogs?.[city.c]?.units[city.build] ||
    (city.c === viewer() ? state.units?.[city.build] : undefined)
  const target = requirement ? ' / ' + requirement[0] : ''
  return city.build + ' · ' + city.work + target + ' Arbeit'
}

function showMap(focus = false) {
  const {v} = state
  const grid = state.grid || {width: v.width || 9, height: v.width || 9, layout: 'square'}
  const tiles = v.tiles || []
  const pieces = [
    ...Object.entries(v.units || {}).map(([id, unit]) => ({...unit, id: 'units:' + id})),
    ...Object.entries(v.cities || {}).map(([id, city]) => ({
      ...city, id: 'cities:' + id, k: 'Stadt', name: cityName(city.p), growth: cityGrowth(city.pop)
    })),
    ...(v.visibleEnemies || []).map(([id, c, p, k, hp]) => ({id, c, p, k: k || 'Stadt', hp, name: k ? undefined : cityName(p)}))
  ]
  window.atlas.draw($('map'), {
    grid, tiles, pieces, selected, colors, game: state.game, focus,
    onSelect(index) {
      selected = index
      showMap()
      showOrders()
      controls()
    }
  })
  const info = $('info')
  info.replaceChildren()
  if (selected === null) {
    add(info, 'p', 'Wähle ein Feld für Erträge und Besatzung. Die Reichsfarben markieren die Grenzen.')
    return
  }
  const tile = tiles.find(entry => entry[0] === selected)
  add(info, 'strong', 'Feld ' + selected + ' · ' + (tile?.[1] || 'Unbekannt'))
  const tileYields = state.yields[tile?.[1]]
  if (tileYields) add(info, 'p', yields(tileYields))
  for (const piece of pieces.filter(item => item.p === selected)) {
    const description = (piece.name || piece.k) + ' · ' + profileName(piece.c)
    add(info, 'p', description + ' · ' + piece.hp + ' LP')
    if (piece.k === 'Stadt' && 'build' in piece) {
      if (piece.growth) add(info, 'p', cityGrowthLabel(piece.pop) + ' · ' + piece.pop + ' Bevölkerung')
      add(info, 'p', productionText(piece))
      add(info, 'p', 'Gebäude · ' + (piece.buildings?.join(', ') || 'Keine'))
    }
  }
}

function showTerrainLegend() {
  const legend = $('legend')
  legend.replaceChildren()
  for (const terrain of Object.keys(state.yields)) {
    const item = add(legend, 'span', undefined, 'terrain-key')
    const dot = add(item, 'span', '', 'terrain-swatch')
    dot.style.backgroundColor = terrainColors[terrain] || '#9e927a'
    dot.setAttribute('aria-hidden', 'true')
    item.append(terrain)
  }
}

function showSpecial() {
  const section = $('special')
  section.replaceChildren()
  const special = state.special?.[viewer()]
  if (!special) return
  const {tech, unit, building, effect} = special
  const [knowledge, dependencies] = state.tech[tech]
  const [, , damage, range, needed] = state.units[unit]
  const [,, buildingTech] = state.buildings[building]
  const researched = economy()?.tech.includes(tech)
  const researching = economy()?.goal === tech

  const cards = add(section, 'div', undefined, 'cards')
  const researchCard = add(cards, 'div', undefined, 'card')
  add(researchCard, 'div', 'Forschung', 'label')
  add(researchCard, 'strong', tech)
  add(researchCard, 'p', knowledge + ' Wissen' + prereq(dependencies))
  add(researchCard, 'p', 'Schaltet ' + unit + ' und ' + building + ' frei.', 'muted')
  if (researched || researching) {
    add(researchCard, 'p', researched ? 'Erforscht' : 'In Forschung · ' + economy().science + ' / ' + knowledge + ' Wissen')
  }
  const action = options().find(item => item.type === 'RESEARCH' && item.tech === tech)
  if (action) actionButton(add(researchCard, 'div', undefined, 'action-row'), action, tech + ' erforschen')
  else if (!researched && !researching && economy()?.goal) add(researchCard, 'p', 'Laufende Forschung: ' + economy().goal)

  const unitCard = add(cards, 'div', undefined, 'card')
  add(unitCard, 'div', 'Spezialeinheit', 'label')
  add(unitCard, 'strong', unit)
  add(unitCard, 'p', cost(state.units[unit]) + ' · ' + damage + ' Schaden · Reichweite ' + range)
  add(unitCard, 'p', researched ? 'Freigeschaltet' : 'Benötigt ' + needed, 'muted')

  const buildingCard = add(cards, 'div', undefined, 'card')
  add(buildingCard, 'div', 'Reichsgebäude · einmal je Stadt', 'label')
  add(buildingCard, 'strong', building)
  add(buildingCard, 'p', cost(state.buildings[building]))
  add(buildingCard, 'p', effect)
  add(buildingCard, 'p', researched ? 'Freigeschaltet' : 'Benötigt ' + buildingTech, 'muted')
}

function showCities() {
  const section = $('cities')
  section.replaceChildren()
  const cities = Object.entries(state.v.cities || {})
  if (!cities.length) return
  const production = options().filter(action => action.type === 'PRODUCE')
  const {building, unit} = state.special?.[viewer()] || {}
  add(section, 'h3', 'Städte')
  for (const [id, city] of cities) {
    const card = add(section, 'article', undefined, 'city')
    const heading = add(card, 'div', undefined, 'row')
    add(heading, 'strong', cityName(city.p))
    const location = add(heading, 'button', 'Auf Karte', 'location')
    location.setAttribute('aria-label', cityName(city.p) + ' auf Karte')
    location.onclick = () => {
      selected = city.p
      showMap(true)
      $('map').scrollIntoView({block: 'nearest'})
      showOrders()
      controls()
    }
    const details = add(card, 'p', undefined, 'muted')
    add(details, 'span', cityGrowthLabel(city.pop), 'city-growth')
    details.append(' · ' + city.pop + ' Bevölkerung · ' + city.hp + ' LP' + (city.income ? ' · ' + yields(city.income) : ''))
    add(card, 'p', productionText(city))
    add(card, 'p', 'Gebäude: ' + (city.buildings?.join(', ') || 'Keine'))
    if (!atLiveTurn() || city.build) continue
    const actions = production.filter(action => action.city === id)
    if (actions.length) {
      const row = add(card, 'div', undefined, 'action-row')
      for (const action of actions) {
        const name = action.item
        const catalog = state.units[name] || state.buildings?.[name]
        actionButton(row, action, (name === building ? 'Bauen: ' : '') + name + ' · ' + cost(catalog))
      }
    }
    const stalled = [building, unit].filter(name => name && economy()?.tech.includes(state.special[viewer()].tech)
      && !city.buildings?.includes(name) && !actions.some(action => action.item === name))
    if (stalled.length) add(card, 'p', 'Zu wenig Gold für ' + stalled.join(' und ') + '.', 'muted')
  }
}

function showOrders() {
  const section = $('choices')
  section.replaceChildren()
  const special = state.special?.[viewer()]
  const research = options().filter(action => action.type === 'RESEARCH' && action.tech !== special?.tech)
  const allOrders = options().filter(action => ['MOVE', 'ATTACK', 'FOUND_CITY'].includes(action.type))
  const orders = selected === null ? allOrders : allOrders.filter(action => {
    const unit = state.v.units?.[action.unit]
    const target = action.target && action.target.split(':')
    const defender = target && (state.v[target[0]]?.[target[1]]?.p ??
      state.v.visibleEnemies?.find(enemy => enemy[0] === action.target)?.[2])
    return unit?.p === selected || action.to === selected || defender === selected
  })
  if (research.length) {
    add(section, 'h3', 'Forschung')
    const row = add(section, 'div', undefined, 'action-row')
    for (const action of research) actionButton(row, action, action.tech + ' · ' + state.tech[action.tech][0] + ' Wissen')
  }
  if (allOrders.length) {
    const group = add(section, 'div', undefined, research.length ? 'catalog-group' : undefined)
    const heading = add(group, 'div', undefined, 'row section-heading')
    add(heading, 'h3', selected === null ? 'Einheiten' : 'Befehle für Feld ' + selected)
    if (selected !== null) add(heading, 'button', 'Alle Befehle', 'location').onclick = () => {
      selected = null
      showMap()
      showOrders()
      controls()
    }
    const row = add(group, 'div', undefined, 'action-row')
    for (const action of orders) actionButton(row, action, describeAction(action))
    if (!orders.length) add(row, 'p', 'Für dieses Feld sind keine Einheitenbefehle verfügbar.', 'muted')
  }
}

function showDiplomacy() {
  const {v, profiles, mode} = state
  const observer = viewer()
  const section = $('diplomacy')
  section.replaceChildren()
  if (mode === 'arena') add(section, 'p', 'Sicht von ' + profileName(observer), 'muted')
  const cards = add(section, 'div', undefined, 'envoys')
  for (const realm of Object.keys(profiles).filter(realm => realm !== observer)) {
    const contact = mode === 'arena' ? !!v.civs?.[realm] : v.neighbors?.includes(realm)
    const war = v.wars?.some(pair => pair.includes(observer) && pair.includes(realm))
    const offers = (v.offers || []).filter(([from, to]) => (from === observer && to === realm) || (from === realm && to === observer))
    const card = add(cards, 'article', undefined, 'envoy')
    card.style.setProperty('--realm', colors[realm])
    const leader = leaders[realm]
    const portrait = add(card, 'canvas', undefined, 'portrait')
    portrait.setAttribute('role', 'img')
    portrait.setAttribute('aria-label', 'Porträt · ' + (leader?.name || profileName(realm)))
    if (window.drawPortrait) window.drawPortrait(portrait, realm)
    const body = add(card, 'div', undefined, 'envoy-details')
    add(body, 'h3', leader?.name || profileName(realm))
    if (leader) add(body, 'p', profileName(realm) + ' · ' + leader.court, 'envoy-court')
    add(body, 'p', war ? 'Im Krieg' : contact ? 'In Frieden' : mode === 'arena' ? 'Ausgeschieden' : 'Kein Kontakt', war ? 'war' : 'muted')
    for (const [from, , kind] of offers) {
      const offer = kind === 'PEACE' ? 'Friedensangebot' : 'Handelsangebot'
      add(body, 'p', offer + (from === observer ? ' gesendet' : ' erhalten'), 'offer')
    }
    const actions = options().filter(action => action.type === 'DIPLOMACY' && action.other === realm)
    if (actions.length) {
      const row = add(body, 'div', undefined, 'action-row')
      for (const action of actions) {
        const incoming = offers.some(([from, , kind]) => from === realm && kind === action.mode)
        const label = incoming ? (action.mode === 'PEACE' ? 'Frieden' : 'Handel') + ' annehmen' : diplomacy[action.mode]
        actionButton(row, action, label)
      }
    }
  }
}

function showRules() {
  const rules = $('rules')
  rules.replaceChildren()
  add(rules, 'p', 'Signal erforschen oder als letztes Reich übrig bleiben. Remis nach Runde 60.')
  const stock = [
    ['Gelände', Object.entries(state.yields).map(([name, values]) => [name, yields(values)])],
    ['Einheiten · ' + profileName(viewer()), Object.entries(state.units).map(([name, values]) => {
      const [,, damage, range, need] = values
      return [name, cost(values) + ' · ' + damage + ' Schaden · Reichweite ' + range + prereq(need ? [need] : [])]
    })],
    ['Forschung · ' + profileName(viewer()), Object.entries(state.tech).map(([name, [knowledge, needs]]) => [name, knowledge + ' Wissen' + prereq(needs)])],
    ['Doktrinen', Object.values(state.profiles).map(profile => [profile.name, profile.style])]
  ]
  for (const [title, rows] of stock) {
    const group = add(rules, 'div', undefined, 'catalog-group')
    add(group, 'h3', title)
    for (const [name, detail] of rows) {
      const row = add(group, 'p')
      add(row, 'strong', name)
      row.append(' · ' + detail)
    }
  }
}

function render() {
  const {v, event, profiles, active, round, winner, mode, n} = state
  $('slider').max = head
  $('slider').value = n
  const phase = winner ? 'Ende · ' + profileName(winner) : 'Runde ' + round + ' · ' + profileName(active)
  write('status', phase + ' · Zug ' + n + ' von ' + head)
  write('title', mode === 'arena' ? 'KI-Arena' : profileName(state.player))
  $('traits').replaceChildren()
  for (const realm of mode === 'arena' ? Object.keys(profiles) : [state.player]) {
    const profile = profiles[realm]
    const line = add($('traits'), 'p', profile.name + ' · ' + profile.capital + ' · ' + profile.trait)
    line.style.borderLeft = '3px solid ' + colors[realm]
  }
  const stats = faction => faction.gold + ' Gold · ' + faction.science + ' Wissen · ' + (faction.goal ? 'Forschung: ' + faction.goal : 'Forschung frei') +
    (faction.tech.length ? '\nErforscht: ' + faction.tech.join(', ') : '')
  const budget = v.civs ? Object.entries(v.civs).map(([realm, faction]) => profileName(realm) + ' · ' + stats(faction)).join('\n')
    : v.economy ? stats(v.economy) : ''
  write('stats', budget)
  showMap()
  showTerrainLegend()
  showDiplomacy()
  showSpecial()
  showCities()
  showOrders()
  showRules()
  write('reason', plan.length ? 'Vorschau · ' + plan.length + '/8 Befehle' : [event.actor ? profileName(event.actor) : '', event.source, event.reason].filter(Boolean).join(' · ') || 'Die Partie hat begonnen.')
  write('log', plan.length ? plan.map(describeAction).join('\n') : [
    ...(event.actions || []).map(describeAction),
    ...(event.attempts || []).map(attempt => attempt.ms + ' ms · Tokens ' + (attempt.tokensIn ?? '–') + '/' + (attempt.tokensOut ?? '–') + ' · ' + (attempt.error || 'OK'))
  ].join('\n'))
  write('dump', JSON.stringify(state, null, 2))
  controls()
}

$('debug').onclick = () => $('modal').showModal()
$('human').onclick = () => start('human')
$('arena').onclick = () => start('arena')
$('go').onclick = step
$('undo').onclick = () => preview(plan.slice(0, -1))
$('auto').onclick = () => {
  auto = !auto
  controls()
  if (auto) step()
}
$('back').onclick = () => seek(state.n - 1)
$('next').onclick = () => seek(state.n + 1)
$('slider').onchange = event => seek(+event.target.value)
$('live').onclick = () => seek(head)

if (localStorage.antike) {
  run(async () => {
    try {
      state = await api('frame?game=' + localStorage.antike)
      head = state.n
      $('realm').value = state.player
    } catch (error) {
      if (error.status !== 404) throw error
      await newGame('human')
    }
  })
} else {
  start('human')
}
