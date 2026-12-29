import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const ui = name => readFileSync(new URL('../ui/' + name, import.meta.url), 'utf8')

test('native start selector defaults to medium and keeps size when returning to the menu', () => {
  const html = ui('index.html')
  assert.match(html, /for="start-map-size"/)
  const select = html.match(/<select id="start-map-size" aria-describedby="start-map-hint">([\s\S]+?)<\/select>/)[1]
  assert.match(select, /value="medium"[^>]+ selected>/)
  const options = [...select.matchAll(/value="(\w+)" data-label="([^"]+)"/g)]
    .map(([,value,label]) => ({value, dataset:{label}}))
  assert.deepEqual(options.map(o => o.value), ['small','medium','large'])
  const nodes = {'start-map-size': {options}}
  const document = {getElementById(id) { return nodes[id] ??= {focus(){}, addEventListener(){}} }}
  const window = {}
  runInNewContext(ui('meridian_screens.js'), {document, window})
  const screens = window.MeridianScreens
  screens.showStart()
  assert.equal(screens.selection().map_size, 'medium')
  for (const [size, label] of [['small','Klein'], ['medium','Mittel'], ['large','Groß']]) {
    screens.showStart({map_size:size, seed:42, canContinue:true})
    assert.equal(screens.selection().map_size, size)
    assert.equal(screens.mapLabel(size), label)
  }
})

test('human and arena starts send map_size and display the returned grid', () => {
  const game = ui('game.js')
  for (const mode of ['arena','human']) assert.ok(game.includes("start('" + mode + "', selection.map_size)"))
  assert.ok(game.includes("'&map_size=' + encodeURIComponent(mapSize)"))
  assert.match(game, /mapLabel\(state\.map_size\)/)
  assert.match(game, /write\('status'.*state\.grid\.width.*state\.grid\.height/)
})

test('start menu map size selector and advisor council tables keep responsive CSS polish', () => {
  const screensCss = ui('meridian_screens.css')
  const councilCss = ui('advisor-council.css')
  assert.match(screensCss, /\.start-map-field,\s*\.start-difficulty-field\s*\{[^}]*border:/)
  assert.match(screensCss, /#start-map-size:focus-visible/)
  assert.match(councilCss, /position:\s*sticky/)
  assert.match(councilCss, /font-variant-numeric:\s*tabular-nums/)
  assert.match(councilCss, /overflow-wrap:\s*anywhere/)
  assert.match(councilCss, /@media\s*\(max-height:\s*820px\)/)
})

test('showStart hides game-shell and closes open dialogs even when canContinue is true', () => {
  const screensCss = ui('meridian_screens.css')
  const styleCss = ui('style.css')
  const startZ = Number(screensCss.match(/\.start-screen\s*\{[^}]*z-index:\s*(\d+)/)?.[1])
  const mastheadZ = Number(styleCss.match(/\.masthead\s*\{[^}]*z-index:\s*(\d+)/)?.[1])
  assert.ok(startZ > mastheadZ, `expected .start-screen z-index (${startZ}) > .masthead (${mastheadZ})`)
  assert.match(screensCss, /body\.is-start-screen\s+#game-shell\s*\{[^}]*display:\s*none\s*!important/)

  const classes = new Set()
  const closed = []
  const openDialog = {close() { closed.push('city-menu') }}
  const attrs = new Map()
  const nodes = {
    'start-screen': {hidden: true},
    'game-shell': {
      hidden: false,
      inert: false,
      querySelectorAll(sel) { return sel === 'dialog[open]' ? [openDialog] : [] },
      setAttribute(k, v) { attrs.set(k, v) },
      removeAttribute(k) { attrs.delete(k) },
    },
    'start-realm': {value: 'A', focus() {}, addEventListener() {}},
    'start-map-size': {value: 'medium', options: []},
    'start-seed': {value: '19'},
    'continue-game': {hidden: true},
    'start-message': {textContent: '', classList: {toggle() {}, remove() {}}},
    'start-human': {disabled: false},
    'start-arena': {disabled: false},
    menu: {focus() {}},
  }
  const document = {
    body: {
      classList: {
        add(c) { classes.add(c) },
        remove(c) { classes.delete(c) },
      },
    },
    getElementById(id) { return nodes[id] ?? null },
  }
  const window = {requestAnimationFrame(fn) { fn() }}
  runInNewContext(ui('meridian_screens.js'), {document, window})
  const screens = window.MeridianScreens

  screens.showStart({canContinue: true, realm: 'A', seed: 19, map_size: 'medium'})
  assert.equal(nodes['start-screen'].hidden, false)
  assert.equal(nodes['game-shell'].hidden, true)
  assert.equal(nodes['game-shell'].inert, true)
  assert.equal(attrs.get('aria-hidden'), 'true')
  assert.equal(nodes['continue-game'].hidden, false)
  assert.ok(classes.has('is-start-screen'))
  assert.deepEqual(closed, ['city-menu'])

  screens.showGame()
  assert.equal(nodes['start-screen'].hidden, true)
  assert.equal(nodes['game-shell'].hidden, false)
  assert.equal(nodes['game-shell'].inert, false)
  assert.equal(attrs.has('aria-hidden'), false)
  assert.ok(!classes.has('is-start-screen'))
})
