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
