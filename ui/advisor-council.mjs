import {phaseText, riskText} from './seuchen.mjs?v=seuchen3'
import {appendRelations, relationParts} from './relation-panel.mjs?v=relations1'
import {terms} from './resources.mjs?v=marine1'

export const advisors = [
  ['Inland', 'perser-siedler.webp'],
  ['Handel', 'perser-koenigsbote.webp'],
  ['Militär', 'perser-unsterbliche.webp'],
  ['Ausland', 'china-bote.webp'],
  ['Kultur', 'tech-archiv.webp'],
  ['Wissenschaft', 'tech-schriftrollen.webp'],
  ['Gesundheit', 'china-bauarbeiter.webp'],
]
export const SCIENCE = 5

export function advisorKey(event, active, inTabs = false) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.isComposing || event.defaultPrevented) return null
  if (/^F[1-7]$/.test(event.key)) return Number(event.key[1]) - 1
  if (!inTabs) return null
  const n = advisors.length
  return ({ArrowLeft: (active + n - 1) % n, ArrowRight: (active + 1) % n,
    Home: 0, End: n - 1})[event.key] ?? null
}

const total = values => values.reduce((a, b) => a + (b ?? 0), 0)
const table = (title, columns, rows) => ({title, columns, rows})
const jump = (label, kind, id) => ({label, kind, id})
const unavailable = '–'

export function sortReportRows(rows, colIndex, direction = 'ascending') {
  if (!Array.isArray(rows) || rows.length < 2) return Array.isArray(rows) ? [...rows] : []
  const dir = direction === 'descending' ? -1 : 1
  const missing = value => value == null || value === '' || value === unavailable
  const unwrap = value => {
    if (value && typeof value === 'object') {
      if ('sortValue' in value) return value.sortValue
      if ('label' in value) return value.label
    }
    return value
  }
  const toNum = value => {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value !== 'string') return null
    const cleaned = value.trim().replace(/^[+]/, '').replace(/\u2212/g, '-')
    if (/^-?\d+(?:[.,]\d+)?(?:\s*(?:R\.?|Gold(?:\/R)?|LP|%))?$/i.test(cleaned)) {
      const parsed = Number(cleaned.replace(/\s*(?:R\.?|Gold(?:\/R)?|LP|%)/gi, '').replace(',', '.'))
      return Number.isFinite(parsed) ? parsed : null
    }
    return null
  }
  return rows.map((row, idx) => ({row, idx})).sort((a, b) => {
    const va = unwrap(a.row[colIndex])
    const vb = unwrap(b.row[colIndex])
    const ma = missing(va)
    const mb = missing(vb)
    if (ma && mb) return a.idx - b.idx
    if (ma) return 1
    if (mb) return -1
    const na = toNum(va)
    const nb = toNum(vb)
    let cmp = 0
    if (na !== null && nb !== null) cmp = na - nb
    else cmp = String(va).localeCompare(String(vb), 'de', {numeric: true, sensitivity: 'base'})
    return cmp === 0 ? a.idx - b.idx : cmp * dir
  }).map(entry => entry.row)
}

export function advisorReport(index, state = {}, policy = {}, status = () => 'Kontakt') {
  const {v = {}, player: me = v.me, profiles = {}} = state
  const {economy: eco = {}, economySummary: budget = {}, culture = {}, council = {}} = v
  const cities = Object.entries(v.cities || {}).filter(([, c]) => c.c === me)
  const units = Object.entries(v.units || {}).filter(([, u]) => u.c === me)
  const record = id => v.diplomacy?.[[me,id].sort().join('|')] || {}
  const hasRelations = Boolean(v.relations)
  const known = Object.keys(profiles).filter(id => id !== me &&
    (v.neighbors?.includes(id) || record(id).met || dealsWith(id) || v.relations?.[id]))
  function dealsWith(id) {
    return v.contracts?.some(d => (d.seller === id && d.buyer === me) || (d.buyer === id && d.seller === me))
  }
  const name = id => profiles[id]?.name || id
  const town = id => culture.towns?.[id] || {}
  const city = (id, c) => jump(c.name || id, 'city', id)
  const deals = (v.contracts || []).filter(d => d.seller === me || d.buyer === me)
  const partner = id => jump(name(id), 'contact', id)
  const remaining = until => Number.isInteger(until) && Number.isInteger(state.round)
    ? ' · noch ' + Math.max(0, until - state.round) + ' R.' : ''
  const dealStatus = d => (d.active ? 'Laufend' : d.buyer === me ? 'Angebot erhalten' : 'Angebot gesendet') + remaining(d.until)
  const report = (summary, ...sections) => ({summary, sections})
  switch (index) {
    case 0: {
      const gold = budget.treasury ?? eco.gold
      const level = budget.bankruptcy_level ?? eco.bankruptcy_level ?? 0
      const buildLabel = c => {
        if (!c.build) return 'Offen'
        const work = Number(c.income?.[1] ?? 0)
        const cost = Number(c.buildCost ?? 0)
        const stored = Number(c.progress ?? c.work ?? 0)
        if (cost > 0 && work > 0) {
          const left = Math.max(1, Math.ceil((cost - stored) / work))
          return c.build + ' (' + left + ' R.)'
        }
        return c.build
      }
      return report([culture.government, policy[eco.economy_policy]?.[0], gold != null && gold + ' Gold',
        budget.net_per_turn != null && budget.net_per_turn + ' Gold/R',
        level ? 'Bankrottstufe ' + level : gold < 0 ? 'Defizit' : null,
        budget.notice].filter(Boolean).join(' · ') || 'Keine Haushaltsdaten',
        table('Städte', ['Stadt', 'Einwohner', 'Auftrag', 'Arbeit/R', 'Zufriedenheit', 'Kultur'],
          cities.map(([id, c]) => [city(id, c), c.pop, c.build || 'Offen', c.income?.[1], town(id).happiness, town(id).culture])),
        table('Haushalt und Forschung', ['Steuern', 'Forschungsziel', 'Wissen/R', 'Luxusbonus', 'Defizitrunden'],
          [['Kein separater Steuersatz', eco.goal || 'Offen', total(cities.map(([, c]) => c.income?.[3])),
            v.luxury, budget.deficit_rounds ?? eco.deficit_rounds]]),
        table('Städte-Bilanz & Bauzeiten', ['Stadt', 'Nahrung/R', 'Produktion/R', 'Gold/R', 'Wissen/R', 'Seuche', 'Bauauftrag & Restrunden'],
          cities.map(([id, c]) => [
            city(id, c),
            c.income?.[0] ?? unavailable,
            c.income?.[1] ?? unavailable,
            c.income?.[2] ?? unavailable,
            c.income?.[3] ?? unavailable,
            c.disease?.phase ? phaseText(c.disease) : unavailable,
            buildLabel(c),
          ])))
    }
    case 1: {
      const balance = v.tradeBalance
      const flows = {}
      const count = (good, side) => {
        if (!good) return
        const pair = flows[good] ??= [0, 0]
        pair[side]++
      }
      for (const d of deals.filter(d => d.active && !balance)) {
        const buying = d.buyer === me
        count(d.give, buying ? 0 : 1)
        if (d.take !== 'Gold') count(d.take, buying ? 1 : 0)
      }
      const routes = budget.road_routes || []
      const goods = [...new Set([...Object.keys(v.supply || {}), ...Object.keys(flows),
        ...Object.keys(balance?.domestic || {}), ...Object.keys(balance?.imports || {})])].sort()
      const missingGoods = [...new Set([...(council.strategic || []), ...(council.luxury || [])])]
        .filter(g => (v.supply?.[g] ?? 0) === 0)
        .sort()
      return report(goods.length + ' Güterarten · ' + routes.length + ' Handelsrouten' +
        (known.length ? '' : ' · Für den ersten Kontakt einen Herrscher unter Ausland (F4) wählen.'),
        table('Warenbilanz', ['Gut', 'Kategorie', 'Verfügbar', 'Einfuhr', 'Ausfuhr'],
          goods.map(g => [g, council.strategic?.includes(g) ? 'Strategisch' :
            council.luxury?.includes(g) ? 'Luxus' : 'Sonstige', v.supply?.[g] ?? 0, ...(balance ? [balance.imports?.[g] ?? 0, balance.exports?.[g] ?? 0] : flows[g] || [0, 0])])),
        table('Handelspartner · Reich zum Verhandeln wählen', ['Reich', 'Geben → Erhalten', 'Status', ...(hasRelations ? ['Verbindung'] : [])],
          known.map(id => {
            const d = deals.find(d => d.seller === id || d.buyer === id)
            return [partner(id), d ? terms(d, d.buyer === me) : unavailable,
              d ? dealStatus(d) : record(id).embargo_until > state.round
                ? 'Handelssperre' + remaining(record(id).embargo_until) : status(id),
              ...(hasRelations ? [v.relations[id] ? relationParts(v.relations[id]).routes : unavailable] : [])]
          })),
        table('Handelsrouten', ['Von', 'Nach', 'Länge', 'Gold/R', 'Weg'], routes.map(r =>
          [v.cities?.[r.from]?.name || r.from, v.cities?.[r.to]?.name || r.to, r.length, r.gold, r.kind === 'harbor' ? 'Hafenroute' : 'Straße'])),
        table('Export · Einfuhr ist nicht weiterverkaufbar', ['Gut', 'Eigenproduktion', 'Frei für Angebote'],
          goods.map(g => [g, balance?.domestic?.[g] ?? (balance ? 0 : unavailable),
            balance?.exportable?.[g] ?? (balance ? 0 : unavailable)])),
        table('Fehlende Ressourcen', ['Gut', 'Kategorie', 'Status'],
          missingGoods.map(g => [g, council.strategic?.includes(g) ? 'Strategisch' : 'Luxus', 'Fehlt'])))
    }
    case 2: {
      const costs = budget.upkeep
      const groups = new Map()
      const byType = new Map()
      const freeCivilians = new Set(council.civilians || ['Bote', 'Siedler', 'Bauarbeiter', 'Han-Pionier', 'Nil-Bote'])
      for (const [id, u] of units) {
        if (!groups.has(u.p)) groups.set(u.p, [])
        groups.get(u.p).push(u.k + ' ' + id + ' (' + u.hp + ' LP)')
        if (!byType.has(u.k)) byType.set(u.k, {count: 0, hp: 0, firstField: u.p, upkeep: 0})
        const bucket = byType.get(u.k)
        bucket.count += 1
        bucket.hp += Number(u.hp ?? 0)
        bucket.upkeep += Number.isFinite(u.upkeep) ? u.upkeep : (freeCivilians.has(u.k) ? 0 : 1)
      }
      const cost = costs ? total([costs.units_civil, costs.units_military, costs.units_overseas]) : unavailable
      return report(units.length + ' Einheiten · Unterhalt ' + cost + ' Gold/R',
        table('Aufstellung', ['Standort', 'Anzahl', 'Einheiten'], [...groups].map(([p, list]) =>
          [jump('Feld ' + p, 'field', p), list.length, list.join(' · ')])),
        table('Sichtbare Streitkräfte ohne Zivilisten', ['Reich', 'Truppen', 'Lebenspunkte', 'Grundangriff gesamt'],
          [me, ...known].filter(Boolean).map(id => {
            const seen = id === me ? units.map(([, u]) => u) : (v.visibleEnemies || [])
              .filter(([key, c]) => key.startsWith('units:') && c === id)
              .map(([, , , k, hp]) => ({k, hp}))
            const troops = seen.filter(u => !council.civilians?.includes(u.k))
            const attack = troops.map(u => state.catalogs?.[id]?.units?.[u.k]?.[2])
            return [name(id), troops.length, total(troops.map(u => u.hp)),
              attack.every(Number.isFinite) ? total(attack) : unavailable]
          })),
        table('Einheiten nach Typ & Unterhalt', ['Typ', 'Anzahl', 'LP gesamt', 'Basis-Unterhalt/R'],
          [...byType.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de')).map(([kind, info]) =>
            [jump(kind, 'field', info.firstField), info.count, info.hp, info.upkeep])))
    }
    case 3:
      return report(known.length ? 'Bekannte Reiche · Ein Reich wählen, um zu verhandeln.' : 'Noch kein diplomatischer Kontakt.',
        table('Beziehungen', ['Reich', 'Status', 'Beziehung', 'Erstkontakt', 'Abkommen und Angebote'], known.map(id => {
          const rec = record(id)
          const links = [
            relationParts(v.relations?.[id], state.round).pact,
            rec.open_borders && 'Offene Grenzen',
            rec.tribute_due && 'Tribut gefordert · ' + rec.tribute_due + ' Gold',
            rec.embargo_until > state.round && 'Handelssperre' + remaining(rec.embargo_until),
            rec.trade_until > state.round && !(rec.embargo_until > state.round) && 'Handelspause' + remaining(rec.trade_until),
            ...(v.offers || []).filter(([a,b]) => (a === me && b === id) || (a === id && b === me))
              .map(([from,,kind]) => (kind === 'PEACE' ? 'Frieden' : 'Handel') + (from === me ? ' angeboten' : ' angefragt')),
            ...deals.filter(d => d.seller === id || d.buyer === id)
              .map(d => dealStatus(d) + ' · ' + terms(d, d.buyer === me)),
          ].filter(Boolean)
          return [partner(id), status(id), v.relations?.[id]?.score ?? rec.relation, rec.met_round ? 'Runde ' + rec.met_round : unavailable,
            links.join(' / ') || unavailable]
        })),
        table('Erstkontakt aufnehmen', ['Reich', 'Gesandtschaft'],
          Object.keys(profiles).filter(id => id !== me && !known.includes(id))
            .map(id => [partner(id), 'Gruß senden oder Gespräch beginnen'])),
        table('Diplomatie-Matrix & Grenzdruck', ['Reich', 'Status', 'Handel', 'Offene Grenzen', 'Grenzdruck',
          ...(hasRelations ? ['Einflüsse und Wege'] : [])],
          known.map(id => {
            const rec = record(id)
            const activeDeal = deals.some(d => d.active && (d.seller === id || d.buyer === id))
            const tradeLabel = rec.embargo_until > state.round ? 'Sperre' : activeDeal ? 'Aktiv' : 'Keiner'
            const borderLabel = rec.open_borders ? 'Ja' : 'Nein'
            const relation = v.relations?.[id]
            const pressure = relation?.factors?.border ?? rec.border_pressure ?? rec.pressure ?? (v.neighbors?.includes(id) ? 'Nachbar' : 'Fern')
            const row = [partner(id), status(id), tradeLabel, borderLabel, pressure]
            if (hasRelations) row.push(relation ? {relation, round: state.round, sortValue: relation.score} : unavailable)
            return row
          })))
    case 4: {
      const goalsText = culture.goals
        ? ' · Kultursieg: ' + Object.entries(culture.goals)
            .map(([label, pair]) => label + ' ' + (pair?.[0] ?? 0) + '/' + (pair?.[1] ?? 0))
            .join(', ')
        : ''
      const wonderRows = Object.entries(state.wondersBuilt || v.wondersBuilt || {})
        .sort((a, b) => ((a[1]?.round ?? 9999) - (b[1]?.round ?? 9999)) || a[0].localeCompare(b[0], 'de'))
        .map(([wname, info]) => [
          wname,
          info?.civ ? name(info.civ) : unavailable,
          info?.cityName || v.cities?.[info?.city]?.name || info?.city || unavailable,
          info?.round ?? unavailable,
        ])
      return report('Prestige ' + (culture.prestige ?? unavailable) + ' · ' + total(cities.map(([id]) => town(id).rate)) + ' Kultur/R' + goalsText,
        table('Stadtkultur', ['Stadt', 'Kultur', 'Zuwachs/R', 'Nächste Grenzerweiterung'],
          cities.map(([id, c]) => [city(id, c), town(id).culture, town(id).rate, town(id).nextBorder])),
        table('Kultureller Einfluss', ['Reich', 'Kultur sichtbarer Städte', 'Sichtbare Felder', 'Bekannte Weltwunder'],
          [me, ...known].filter(Boolean).map(id => [name(id), council.visibleCulture?.[id], (v.tiles || []).filter(t => t[2] === id).length,
            Object.values(v.wondersBuilt || {}).filter(w => w.civ === id).length])),
        table('Weltwunder-Chronik', ['Weltwunder', 'Erbauer', 'Stadt', 'Runde'], wonderRows))
    }
    case SCIENCE:
      return report(eco.goal || 'Forschungsziel wählen')
    case 6: {
      const monitored = cities.filter(([, c]) => c.disease?.phase)
      if (!monitored.length) return report('Keine Seuchendaten für diese Partie.')
      const affected = monitored.filter(([, c]) => c.disease.phase !== 'calm').length
      return report(affected + ' von ' + monitored.length + ' Städten außerhalb der Ruhephase · Risiko von 0 bis 100',
        table('Seuchenlage', ['Stadt', 'Phase', 'Risiko'], monitored.map(([id, c]) =>
          [city(id, c), phaseText(c.disease), riskText(c.disease)])),
        table('Vorsorge', ['Stadt', 'Hygiene', 'Sanitärgebäude und Schutz', 'Mögliche Risikofelder'],
          monitored.map(([id, c]) => {
            const h = council.health?.[id]
            return [city(id, c), h?.hygiene, h?.buildings?.join(', ') || unavailable,
              h?.fields?.map(([p, label]) => label + ' ' + p).join(', ') || unavailable]
          })))
    }
  }
}

export function advisorHighlights({v = {}, player = v.me} = {}) {
  const net = v.economySummary?.net_per_turn
  const towns = Object.values(v.cities || {}).filter(c => c.c === player)
  const cases = towns.filter(c => c.disease?.phase)
  const affected = cases.filter(c => c.disease.phase !== 'calm').length
  const countLabel = (n, one, many) => n + ' ' + (n === 1 ? one : many)
  const wars = (v.wars || []).filter(pair => pair.includes(player)).length
  return [
    net == null ? unavailable : (net > 0 ? '+' : '') + net + ' Gold/R',
    countLabel(Object.values(v.supply || {}).filter(n => n > 0).length, 'Güterart', 'Güterarten'),
    countLabel(Object.values(v.units || {}).filter(u => u.c === player).length, 'Einheit', 'Einheiten'),
    wars ? 'Im Krieg · ' + wars : countLabel((v.neighbors || []).length, 'Kontakt', 'Kontakte'),
    'Prestige ' + (v.culture?.prestige ?? unavailable),
    v.economy?.goal || 'Ziel offen',
    cases.length ? (affected ? 'Auffällig · ' + affected : 'Ruhe') : 'Keine Daten',
  ]
}

function element(parent, tag, text) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  parent.append(node)
  return node
}

function renderReport(host, report, navigate) {
  for (const {title, columns, rows} of report.sections) {
    element(host, 'h3', title)
    if (!rows.length) {
      element(host, 'p', 'Keine Einträge.')
      continue
    }
    const wrapper = element(host, 'div')
    wrapper.className = 'council-scroll'
    wrapper.tabIndex = 0
    wrapper.setAttribute('role', 'region')
    wrapper.setAttribute('aria-label', title)
    const grid = element(wrapper, 'table')
    grid.setAttribute('aria-label', title)
    const head = element(element(grid, 'thead'), 'tr')
    const body = element(grid, 'tbody')
    const sortState = {col: -1, dir: 'none'}
    const headerCells = []
    const paintRows = list => {
      body.replaceChildren()
      for (const row of list) {
        const tr = element(body, 'tr')
        for (const value of row) {
          const cell = element(tr, 'td')
          if (value?.relation) {
            appendRelations(cell, value.relation, value.round)
          } else if (value?.kind) {
            const btn = element(cell, 'button', value.label)
            btn.type = 'button'
            btn.onclick = () => navigate(value.kind, value.id)
          } else {
            cell.textContent = value ?? unavailable
          }
        }
      }
    }
    columns.forEach((label, colIndex) => {
      const th = element(head, 'th')
      th.scope = 'col'
      th.setAttribute('aria-sort', 'none')
      const btn = element(th, 'button')
      btn.type = 'button'
      btn.className = 'council-sort-btn'
      element(btn, 'span', label)
      const arrow = element(btn, 'span', '↕')
      arrow.className = 'council-sort-arrow'
      arrow.setAttribute('aria-hidden', 'true')
      btn.onclick = () => {
        const nextDir = sortState.col === colIndex && sortState.dir === 'ascending' ? 'descending' : 'ascending'
        sortState.col = colIndex
        sortState.dir = nextDir
        headerCells.forEach(({th: cellTh, arrow: cellArrow}, idx) => {
          const activeDir = idx === colIndex ? nextDir : 'none'
          cellTh.setAttribute('aria-sort', activeDir)
          cellArrow.textContent = activeDir === 'ascending' ? '▲' : activeDir === 'descending' ? '▼' : '↕'
        })
        paintRows(sortReportRows(rows, colIndex, nextDir))
      }
      headerCells.push({th, arrow})
    })
    paintRows(rows)
  }
}

export function createCouncil({getState, required = () => false, renderScience = () => {}, navigate, policy, status}) {
  const byId = id => document.getElementById(id)
  const dialog = byId('science-menu')
  const bar = byId('council-tabs')
  const panel = byId('council-panel')
  let active = 0
  const tabs = advisors.map(([name, art], index) => {
    const button = element(bar, 'button')
    button.type = 'button'
    button.id = 'advisor-' + index
    button.setAttribute('role', 'tab')
    button.setAttribute('aria-controls', panel.id)
    button.setAttribute('aria-keyshortcuts', 'F' + (index + 1))
    button.title = name + ' (F' + (index + 1) + ')'
    const image = element(button, 'img')
    image.alt = ''
    image.src = '/assets/images/' + encodeURIComponent(art)
    element(button, 'kbd', 'F' + (index + 1))
    element(button, 'strong', name)
    element(button, 'small')
    button.onclick = () => { window.sfx?.play?.('click'); show(index) }
    return button
  })

  let lastOpener = null
  dialog.addEventListener('close', () => {
    const trigger = byId('council-button')
    if (trigger) trigger.setAttribute('aria-expanded', 'false')
    if (lastOpener && !lastOpener.hidden && !lastOpener.disabled && !document.querySelector('dialog[open]')) {
      lastOpener.focus?.({preventScroll: true})
    }
    lastOpener = null
  })

  function show(index = active, focus = true) {
    const state = getState()
    if (!state) return
    if (!dialog.open) lastOpener = byId('council-button')
    const trigger = byId('council-button')
    if (trigger) trigger.setAttribute('aria-expanded', 'true')
    const locked = Boolean(required())
    active = locked ? SCIENCE : Math.max(0, Math.min(advisors.length - 1, Number(index) || 0))
    const science = active === SCIENCE
    byId('science-close').hidden = locked
    byId('council-realm').textContent = (state.profiles?.[state.player]?.name || state.player) + ' · Runde ' + state.round
    const highlights = advisorHighlights(state)
    for (const [i, tab] of tabs.entries()) {
      tab.querySelector('small').textContent = highlights[i]
      tab.disabled = locked && i !== SCIENCE
      tab.setAttribute('aria-disabled', String(tab.disabled))
      tab.tabIndex = i === active ? 0 : -1
      tab.setAttribute('aria-selected', String(i === active))
    }
    panel.setAttribute('aria-labelledby', tabs[active].id)
    const host = byId('council-report')
    host.replaceChildren()
    host.hidden = science
    const sciBody = byId('science-body')
    if (sciBody) sciBody.hidden = !science
    byId('science-title').textContent = science ? 'Wissenschaft · Antike' : advisors[active][0]
    if (science) renderScience()
    else {
      const data = advisorReport(active, state, policy, status)
      byId('science-subtitle').textContent = data.summary
      renderReport(host, data, navigate)
    }
    if (!dialog.open) dialog.showModal()
    if (focus) {
      dialog.querySelector('.science-shell').scrollTop = 0
      tabs[active].focus({preventScroll:true})
      tabs[active].scrollIntoView({block:'nearest', inline:'nearest'})
    }
  }

  return {
    show,
    refresh: () => show(active, false),
    key(event) {
      const index = advisorKey(event, active, dialog.open && bar.contains(event.target))
      if (index === null) return
      event.preventDefault()
      if (!event.repeat) show(index)
    },
  }
}
