import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const ui = name => readFileSync(new URL('../ui/' + name, import.meta.url), 'utf8')

test('returning during the first game frame hides the masthead before dialog focus restoration', () => {
  const frames = []
  const focused = []
  const listeners = {}
  let visible = false
  let open = false
  const shell = {
    hidden: true,
    addEventListener(name, fn) { listeners[name] = fn },
    querySelectorAll() {
      return open ? [{close() {
        assert.ok(shell.hidden && shell.inert)
        open = false
      }}] : []
    },
    querySelector() { return open },
  }
  const nodes = {
    'game-shell': shell,
    'start-screen': {
      get hidden() { return !visible },
      set hidden(value) {
        visible = !value
        if (visible) assert.ok(shell.hidden && shell.inert)
      },
    },
  }
  const document = {getElementById(id) {
    return nodes[id] ??= {focus() { focused.push(id) }, addEventListener() {}}
  }}
  const window = {requestAnimationFrame(fn) { frames.push(fn) }}
  runInNewContext(ui('meridian_screens.js'), {document, window})
  const screens = window.MeridianScreens
  screens.showGame()
  open = true
  screens.showStart({canContinue: true})
  frames.shift()()
  assert.deepEqual(focused, ['start-realm'])
  assert.equal(open, false)
  let prevented = false
  const queued = {newState: 'open', target: {matches: s => s === 'dialog'}, preventDefault() { prevented = true }}
  listeners.beforetoggle(queued)
  assert.equal(prevented, true)
  screens.setBusy(true)
  assert.ok(visible && shell.hidden)
  screens.setBusy(false)
  screens.showGame()
  prevented = false
  listeners.beforetoggle(queued)
  assert.equal(prevented, false)
  frames.shift()()
  assert.deepEqual(focused, ['start-realm', 'menu'])
  assert.match(ui('meridian_screens.css'), /#start-screen:not\(\[hidden\]\)\s*~\s*#game-shell,[^{]*\{\s*display:\s*none\s*!important/)
})
