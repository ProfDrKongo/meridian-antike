import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {advisors, advisorHighlights, advisorKey, advisorReport, sortReportRows, SCIENCE} from '../ui/advisor-council.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const state = {
  player:'A', profiles:{A:{name:'Ägypten'}, B:{name:'Persien'}, C:{name:'China'}},
  catalogs:{A:{units:{Wache:[9,2,4]}}, B:{units:{Wache:[9,2,4]}}},
  v:{
    economy:{goal:'Optik', gold:-5, bankruptcy_level:2},
    economySummary:{upkeep:{units_military:1, units_overseas:1, units_civil:0},
      road_routes:[{from:'1',to:'2',length:4,gold:2}]},
    cities:{1:{name:'Memphis', c:'A', pop:3, build:'Markt', income:[4,3,2,1],
      disease:{phase:'warning',risk:{pest:55, malaria:10, cholera:0}}}, 2:{c:'B', name:'Susa'}},
    culture:{towns:{1:{happiness:1,culture:44,rate:2,nextBorder:45}}},
    neighbors:['B'], supply:{Eisen:1, Seide:1},
    contracts:[
      {seller:'A',buyer:'B',give:'Eisen',take:'Seide',active:true},
      {seller:'B',buyer:'A',give:'Seide',take:'Gold',active:true},
      {seller:'B',buyer:'A',give:'Seide',take:'Eisen',active:false},
    ],
    units:{A1:{p:1,k:'Wache',c:'A',hp:6}, A2:{p:1,k:'Bote',c:'A',hp:8}},
    visibleEnemies:[['units:B1','B',5,'Wache',7],['cities:5','B',5,'Susa',14]],
    council:{strategic:['Eisen'], luxury:['Seide'], civilians:['Bote'], visibleCulture:{A:44,B:10},
      health:{1:{hygiene:70,buildings:['Brunnen'],fields:[[7,'Sumpf']]}}},
  },
}

test('F1–F7 map to tabs, arrows wrap only inside the tablist', () => {
  assert.equal(advisors.length, 7)
  advisors.forEach((_, i) => assert.equal(advisorKey({key:'F'+(i+1)}, 0), i))
  assert.equal(advisorKey({key:'ArrowRight'},6,true),0)
  assert.equal(advisorKey({key:'ArrowLeft'},0,true),6)
  assert.equal(advisorKey({key:'Home'},4,true),0)
  assert.equal(advisorKey({key:'End'},4,true),6)
  for (const event of [{key:'ArrowRight'}, {key:'F1',ctrlKey:true}, {key:'F8'}, {key:'F2',defaultPrevented:true}])
    assert.equal(advisorKey(event,2),null)
})

test('all seven reports tolerate missing optional data and leave snapshots unchanged', () => {
  const before = structuredClone(state)
  advisors.forEach((_, i) => {
    assert.ok(advisorReport(i).summary)
    assert.doesNotMatch(JSON.stringify(advisorReport(i)), /undefined|NaN/)
    assert.ok(advisorReport(i,state).summary)
  })
  assert.deepEqual(state,before)
  assert.match(advisorReport(6).summary,/Keine Seuchendaten/)
})

test('domestic and culture reports restrict city details and provide direct city links', () => {
  const home = advisorReport(0,state)
  assert.match(home.summary,/Bankrottstufe 2/)
  assert.equal(home.sections[0].rows.length,1)
  assert.deepEqual(home.sections[0].rows[0],[{kind:'city',id:'1',label:'Memphis'},3,'Markt',3,1,44])
  const culture = advisorReport(4,state)
  assert.deepEqual(culture.sections[0].rows[0].slice(1),[44,2,45])
  assert.equal(culture.sections[1].rows[1][1],10)
})

test('active barter counts both flows, pending offers and one-time payments do not', () => {
  const trade = advisorReport(1,state)
  assert.deepEqual(trade.sections[0].rows,[['Eisen','Strategisch',1,0,1],['Seide','Luxus',1,2,0]])
  assert.equal(trade.sections[2].rows[0][3],2)
})

test('military groups stacked units, excludes civilians and foreign cities from strength', () => {
  const military = advisorReport(2,state)
  assert.match(military.summary,/2 Gold/)
  assert.equal(military.sections[0].rows[0][1],2)
  assert.deepEqual(military.sections[1].rows,[['Ägypten',1,6,4],['Persien',1,7,4]])
})

test('foreign affairs lists established contacts separately and science delegates the tech tree', () => {
  const contacts = advisorReport(3,state).sections[0].rows
  assert.equal(contacts.length,1)
  assert.deepEqual(contacts[0][0],{kind:'contact',id:'B',label:'Persien'})
  assert.deepEqual(advisorReport(SCIENCE,state),{summary:'Optik',sections:[]})
})

test('health lists disease bars, hygiene, buildings and local risk tiles', () => {
  const report = advisorReport(6,state)
  assert.match(report.sections[0].rows[0][2], /Pest 55.*Malaria 10.*Cholera 0/)
  assert.deepEqual(report.sections[1].rows[0].slice(1),[70,'Brunnen','Sumpf 7'])
})

test('the seven cards summarize only player data', () => {
  assert.deepEqual(advisorHighlights(state), ['–','2 Güterarten','2 Einheiten','1 Kontakt',
    'Prestige –','Optik','Auffällig · 1'])
  assert.equal(advisorHighlights().length, advisors.length)
})

test('F2 uses the ledger and distinguishes reserved exports from domestic supply', () => {
  const view = structuredClone(state)
  view.round = 4
  view.v.contracts = [{seller:'A', buyer:'B', give:'Eisen', take:'Gold', active:false, until:6}]
  view.v.tradeBalance = {domestic:{Eisen:1}, exportable:{}, imports:{Seide:1}, exports:{}}
  const sections = advisorReport(1, view).sections
  assert.deepEqual(sections[0].rows[1], ['Seide','Luxus',1,1,0])
  assert.deepEqual(sections[3].rows[0], ['Eisen',1,0])
  assert.equal(sections[1].rows[0][0].kind, 'contact')
  assert.match(sections[1].rows[0][2], /gesendet.*2 R/)
})

test('F4 preserves a known ruler outside sight and separates first contacts', () => {
  const view = structuredClone(state)
  view.round = 8
  view.v.neighbors = []
  view.v.contracts = []
  view.v.diplomacy = {'A|B':{met:true, met_round:2, relation:-15, tribute_due:3}}
  view.v.offers = [['B','A','PEACE']]
  const [known, unseen] = advisorReport(3, view, {}, () => 'Krieg').sections
  assert.deepEqual(known.rows[0].slice(1,4), ['Krieg',-15,'Runde 2'])
  assert.match(known.rows[0][4], /Tribut.*3 Gold.*Frieden angefragt/)
  assert.equal(unseen.rows[0][0].id, 'C')
})

test('advisor council sits in masthead with 7 webp tab artworks, science body, and no science button', () => {
  for (const [name, file] of advisors) {
    assert.ok(file.endsWith('.webp'), `expected .webp advisor artwork for ${name}: ${file}`)
    const diskPath = path.join(root, 'assets', 'images', file)
    assert.ok(fs.existsSync(diskPath), `missing advisor artwork for ${name}: ${diskPath}`)
  }
  const html = fs.readFileSync(path.join(root, 'ui', 'index.html'), 'utf8')
  const mastheadMatch = html.match(/<header class="masthead">([\s\S]*?)<\/header>/)
  assert.ok(mastheadMatch, 'masthead header missing')
  assert.match(mastheadMatch[1], /id="council-button"/)
  assert.match(mastheadMatch[1], /aria-expanded="false"/)
  assert.doesNotMatch(html, /id="science-button"/)
  const turnActionsMatch = html.match(/<div class="row turn-actions">([\s\S]*?)<\/div>/)
  assert.ok(turnActionsMatch, 'turn-actions row missing')
  assert.doesNotMatch(turnActionsMatch[1], /id="council-button"|id="science-button"/)
  const panelMatch = html.match(/<section id="council-panel"[\s\S]*?<\/section>/)
  assert.ok(panelMatch, 'council-panel missing')
  assert.match(panelMatch[0], /id="science-body"/)
  const councilCss = fs.readFileSync(path.join(root, 'ui', 'advisor-council.css'), 'utf8')
  assert.match(councilCss, /#council-tabs\s*\{[^}]*repeat\(7,/)
  const councilJs = fs.readFileSync(path.join(root, 'ui', 'advisor-council.mjs'), 'utf8')
  assert.match(councilJs, /button\.title\s*=\s*name\s*\+\s*' \(F'/)
  assert.match(councilJs, /aria-disabled/)
  assert.match(councilJs, /aria-expanded/)
  assert.match(councilJs, /if\s*\(!state\)\s*return/)
  assert.match(councilJs, /!lastOpener\.hidden && !lastOpener\.disabled/)
  assert.match(html, /id="msg"[^>]*aria-live="polite"/)
  const gameJs = fs.readFileSync(path.join(root, 'ui', 'game.js'), 'utf8')
  assert.match(gameJs, /api-errors\.mjs/)
  assert.ok(fs.existsSync(path.join(root, 'tests', 'ui_e2e_smoke.mjs')), 'missing tests/ui_e2e_smoke.mjs')
  const legacyMemphis = new RegExp('memphis\\.' + 'png', 'i')
  for (const cssName of ['high-cultures.css', 'imperium.css']) {
    const css = fs.readFileSync(path.join(root, 'ui', cssName), 'utf8')
    assert.doesNotMatch(css, legacyMemphis, `${cssName} must not reference legacy Memphis raster`)
    assert.match(css, /memphis\.webp/i, `${cssName} should reference memphis.webp`)
  }
})

test('sortReportRows sorts numeric, label-object, and German text columns cleanly', () => {
  const rows = [
    [{kind: 'city', id: '2', label: 'Theben'}, 12, '−3 Gold/R'],
    [{kind: 'city', id: '1', label: 'Alexandria'}, 2, '–'],
    [{kind: 'city', id: '3', label: 'Memphis'}, 5, '+4 Gold/R'],
  ]
  assert.deepEqual(sortReportRows(rows, 0, 'ascending').map(r => r[0].label), ['Alexandria', 'Memphis', 'Theben'])
  assert.deepEqual(sortReportRows(rows, 1, 'ascending').map(r => r[1]), [2, 5, 12])
  assert.deepEqual(sortReportRows(rows, 1, 'descending').map(r => r[1]), [12, 5, 2])
  assert.deepEqual(sortReportRows(rows, 2, 'ascending').map(r => r[2]), ['−3 Gold/R', '+4 Gold/R', '–'])
})

test('F1–F5 expose additive Civ-3 advisor sections without breaking base sections', () => {
  const ext = structuredClone(state)
  ext.round = 10
  ext.v.cities['1'].buildCost = 9
  ext.v.cities['1'].progress = 3
  ext.v.council.luxury = ['Seide', 'Weihrauch']
  ext.v.council.strategic = ['Eisen', 'Kupfer']
  ext.v.wondersBuilt = {'Große Pyramiden': {civ: 'A', city: '1', cityName: 'Memphis', round: 7}}
  ext.v.culture.goals = {Kultur: [44, 250], Wunder: [1, 2]}
  ext.v.diplomacy = {'A|B': {met: true, met_round: 3, relation: 10, open_borders: true}}

  const f1 = advisorReport(0, ext)
  assert.equal(f1.sections.length, 3)
  assert.match(f1.sections[2].rows[0][6], /Markt \(2 R\.\)/)

  const f2 = advisorReport(1, ext)
  assert.equal(f2.sections.length, 5)
  assert.deepEqual(f2.sections[4].rows.map(r => r[0]), ['Kupfer', 'Weihrauch'])

  const f3 = advisorReport(2, ext)
  assert.equal(f3.sections.length, 3)
  assert.equal(f3.sections[2].rows.length, 2)

  const f4 = advisorReport(3, ext)
  assert.equal(f4.sections.length, 3)
  assert.equal(f4.sections[2].rows[0][3], 'Ja')

  const f5 = advisorReport(4, ext)
  assert.equal(f5.sections.length, 3)
  assert.match(f5.summary, /Kultursieg: Kultur 44\/250/)
  assert.deepEqual(f5.sections[2].rows[0], ['Große Pyramiden', 'Ägypten', 'Memphis', 7])
})
