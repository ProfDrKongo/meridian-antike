import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {productionForecast, highOrder, monumentIcon, showHighCity, formatVictoryRules} from '../ui/high-cultures.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('Queue forecast respects work already invested and preserves input', () => {
  const city = {build:'Werkstatt',buildCost:21,work:5,queue:['Archiv','Tempel'],income:[1,8,2,0]}
  const progress = {queueWork:[9,0]}
  const saved = structuredClone([city, progress])
  const entries = productionForecast(city,progress,{Archiv:[24],Tempel:[30]})
  assert.deepEqual(entries.map(row=>[row.index,row.name,row.work,row.total]),[
    [0,'Werkstatt',5,2], [1,'Archiv',9,4], [2,'Tempel',0,8],
  ])
  assert.deepEqual([city,progress],saved)
})

test('Idle or stalled production never reports fictional completion dates', () => {
  assert.deepEqual(productionForecast({}, {}, {}),[])
  const entries = productionForecast({build:'Wache',queue:['Tempel'],income:[4,0,1,1]}, {}, {Wache:[9],Tempel:[30]})
  assert.deepEqual(entries.map(item=>item.total),[null,null])
})

test('Civic orders, queue positions and monuments have human-readable labels', () => {
  assert.match(highOrder({type:'CANCEL',city:'37',index:0},{name:'Memphis'}),/Memphis · Auftrag 1/)
  assert.match(highOrder({type:'SPECIALIST',city:'37',role:'Heiler',delta:-1}),/Heiler -1/)
  assert.match(highOrder({type:'GOVERNMENT',name:'Ratsverfassung'}),/Ratsverfassung/)
  assert.equal(highOrder({type:'MOVE'}),undefined)
  assert.ok(monumentIcon('Tempel von Karnak'))
})

test('showHighCity keeps catalog and district tab switches pure and isolated from global #msg HTTP 409 errors', () => {
  function makeEl(tag, id = '') {
    const attrs = new Map()
    const classes = new Set()
    const el = {
      tagName: tag.toUpperCase(),
      id,
      textContent: '',
      hidden: false,
      dataset: {},
      children: [],
      style: {setProperty() {}, width: ''},
      classList: {
        add: (...names) => names.forEach(n => classes.add(n)),
        remove: (...names) => names.forEach(n => classes.delete(n)),
        toggle: (n, force) => (force === undefined ? (classes.has(n) ? classes.delete(n) : classes.add(n)) : (force ? classes.add(n) : classes.delete(n))),
        contains: n => classes.has(n),
      },
      append(...nodes) { this.children.push(...nodes) },
      prepend() {},
      replaceChildren() { this.children = [] },
      setAttribute(k, v) { attrs.set(k, String(v)) },
      getAttribute(k) { return attrs.get(k) ?? null },
      querySelector(sel) {
        if (sel === '.city-menu-shell') return shell
        if (sel === '.city-menu-columns') return legacy
        if (sel === '.high-alert') {
          for (const child of this.children) {
            if (child.classList.contains('high-alert')) return child
            const nested = child.querySelector(sel)
            if (nested) return nested
          }
        }
        return null
      },
      querySelectorAll(sel) {
        if (sel === '[data-page]') return this.children.filter(c => 'page' in c.dataset)
        return []
      },
    }
    return el
  }

  const shell = makeEl('div')
  const legacy = makeEl('div')
  const ids = {
    'city-menu': makeEl('dialog', 'city-menu'),
    'city-menu-meta': makeEl('p', 'city-menu-meta'),
    'districts': makeEl('nav', 'districts'),
    'city-pages': makeEl('div', 'city-pages'),
    'city-menu-yields': makeEl('div', 'city-menu-yields'),
    'city-cockpit': makeEl('div', 'city-cockpit'),
    'city-pipeline': makeEl('div', 'city-pipeline'),
    'catalog-filter': makeEl('div', 'catalog-filter'),
    'city-menu-options': makeEl('div', 'city-menu-options'),
    'city-menu-garrison': makeEl('div', 'city-menu-garrison'),
    'msg': makeEl('div', 'msg'),
  }
  ids['msg'].textContent = 'HTTP 409: MOVE unit A1 to 17 (ROUND_CYCLE)'
  const rowA = makeEl('article')
  rowA.dataset.group = 'Einheiten'
  rowA.dataset.available = '1'
  const rowB = makeEl('article')
  rowB.dataset.group = 'Gebäude'
  rowB.dataset.available = '0'
  ids['city-menu-options'].append(rowA, rowB)

  const prevDoc = globalThis.document
  globalThis.document = {getElementById: id => ids[id] || null}
  let dispatched = 0
  let tabCleared = 0
  try {
    const add = (parent, tag, content, cls) => {
      const el = makeEl(tag)
      if (content !== undefined) el.textContent = content
      if (cls) cls.split(/\s+/).filter(Boolean).forEach(c => el.classList.add(c))
      parent.append(el)
      return el
    }
    showHighCity({
      state: {
        mode: 'human', active: 'A', player: 'A', winner: null, round: 3,
        units: {}, buildings: {}, wonders: {}, buildingEffects: {}, wonderEffects: {}, unitEffects: {},
        v: {culture: {golden: 0, roles: {}, governments: {}, tradition: 'Test', prestige: 0, cooldown: 0}},
      },
      cityId: '37',
      city: {c: 'A', p: 37, pop: 2, food: 4, hp: 14, buildings: [], wonders: [], build: null, queue: [], income: [2, 3, 2, 1]},
      town: {stage: 'Dorf', culture: 0, rate: 1, happiness: 1, stability: 1, health: 1, upkeep: 0, capacity: 4, slots: 1, growth: 2, threshold: 24, defense: 14, causes: {}},
      options: [],
      add,
      addBar: parent => add(parent, 'div'),
      actionButton: (parent, _a, label) => {
        const b = add(parent, 'button', label)
        b.onclick = () => { dispatched += 1 }
        return b
      },
      planLength: 0,
      undo: () => { dispatched += 1 },
      maxHp: 14,
      portrait: '',
      color: '#ffe099',
      resourceName: x => x,
      productionText: () => 'Frei',
      growthTurns: 10,
      income: [2, 3, 2, 1],
      yields: () => '',
      foodReport: null,
      cityNotice: '',
      onTabChange: () => { tabCleared += 1 },
    })

    // Global #msg 409 error must NEVER leak into #city-pages.
    const serialized = JSON.stringify(ids['city-pages'])
    assert.doesNotMatch(serialized, /409|MOVE|ROUND_CYCLE/)
    assert.equal(ids['city-pages'].hidden, true)

    // Switch every catalog filter tab: must stay pure (no actions dispatched) and use type="button".
    for (const btn of ids['catalog-filter'].children) {
      assert.equal(btn.type, 'button')
      btn.onclick()
    }
    assert.equal(dispatched, 0)
    assert.equal(ids['city-menu'].dataset.group, 'Alle')
    assert.equal(rowA.hidden, false)
    assert.equal(rowB.hidden, false)

    // Switch district tabs back and forth cleanly.
    for (const tab of ids['districts'].children) {
      assert.equal(tab.type, 'button')
    }
    ids['districts'].children[1].onclick() // Bevölkerung
    assert.equal(ids['city-menu'].dataset.page, 'Bevölkerung')
    ids['districts'].children[0].onclick() // Übersicht
    assert.equal(ids['city-menu'].dataset.page, 'Übersicht')
    assert.equal(dispatched, 0)
    assert.ok(tabCleared >= 7)
  } finally {
    globalThis.document = prevDoc
  }
})

test('formatVictoryRules shows active victory conditions without Round-60 draw text', () => {
  const withoutCulture = formatVictoryRules({
    v: {culture: {government: 'Fürstenherrschaft', victory: {enabled: false}}},
  })
  assert.match(withoutCulture, /Eroberung/)
  assert.match(withoutCulture, /Wissenschaftssieg/)
  assert.match(withoutCulture, /Fürstenherrschaft/)
  assert.doesNotMatch(withoutCulture, /Kultursieg/)
  assert.doesNotMatch(withoutCulture, /Runde 60|Remis/)

  const withCulture = formatVictoryRules({
    v: {culture: {government: 'Ratsverfassung', victory: {enabled: true}}},
  })
  assert.match(withCulture, /Kultursieg/)
  assert.match(withCulture, /Ratsverfassung/)
  assert.doesNotMatch(withCulture, /Runde 60|Remis/)

  const gameJs = fs.readFileSync(path.join(root, 'ui', 'game.js'), 'utf8')
  assert.doesNotMatch(gameJs, /Remis nach Runde 60/)
  assert.match(gameJs, /formatVictoryRules\(state\)/)
})
