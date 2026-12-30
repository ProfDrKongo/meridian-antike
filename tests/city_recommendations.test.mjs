import test from 'node:test'
import assert from 'node:assert/strict'
import {renderBuildRecommendations} from '../ui/city-recommendations.mjs'
import {resolveBuildingAsset} from '../ui/project-info.mjs'

const projects = [
  {id: 'Wache', kind: 'unit', label: 'Wache', eta_rounds: 1, reason: 'Garnison fehlt'},
  {id: 'Brunnen', kind: 'building', label: 'Brunnen', eta_rounds: 3, reason: 'Cholera droht'},
  {id: 'Große Pyramiden', kind: 'wonder', label: 'Große Pyramiden', eta_rounds: null, reason: 'Mehr Arbeit'},
]
const options = projects.map(({id}) => ({type: 'PRODUCE', city: '37', item: id}))
function fixture() {
  const started = []
  const host = {replaceChildren() { this.children = [] }}
  function add(parent, tag, textContent) {
    const node = {tag, textContent, dataset: {}, children: [], setAttribute(k,v) { this[k] = v }}
    parent.children.push(node)
    return node
  }
  function draw(overrides = {}) {
    renderBuildRecommendations(host, {
      cityId: '37', city: {c: 'A'}, recommendations: projects, options, add,
      resolveUnit: (id, civ) => ({sprite: civ + '/' + id, fallback: 'fallback.svg'}),
      start: order => started.push(order), ...overrides,
    })
    return host.children.filter(node => node.tag === 'button')
  }
  return {draw, host, started}
}

test('advisor renders two legal choices with artwork, reason, duration and immediate start', () => {
  const {draw, host, started} = fixture()
  const cards = draw()
  assert.equal(host.hidden, false)
  assert.equal(cards.length, 2)
  assert.equal(cards[0].children[0].src, 'A/Wache')
  assert.equal(cards[1].children[0].src, resolveBuildingAsset('Brunnen').path)
  assert.match(cards[0]['aria-label'], /Wache starten · 1 Runde · Garnison fehlt/)
  assert.match(cards[1].title, /3 Runden · Cholera droht/)
  cards[0].children[0].onerror()
  assert.equal(cards[0].children[0].src, 'fallback.svg')
  assert.equal(cards[1].dataset.admin, '1')
  cards[1].onclick()
  assert.deepEqual(started, [options[1]])
})

test('advisor skips duplicates, stale suggestions and actions belonging to other cities', () => {
  const {draw} = fixture()
  const cards = draw({
    recommendations: [projects[0], ...projects],
    options: [options[0], {...options[1], city: '45'}, options[2]],
  })
  assert.equal(cards.length, 2)
  assert.match(cards[1].title, /Große Pyramiden starten · Dauer offen/)
})

test('advisor clears stale cards on redraw, history, automatic production and old saves', () => {
  const {draw, host} = fixture()
  for (const override of [{options: []}, {recommendations: undefined}, {city: {build: 'Wache'}},
    {city: {queue: ['Wache']}}, {city: {autoProduction: true}}]) {
    draw()
    assert.deepEqual(draw(override), [])
    assert.equal(host.hidden, true)
    assert.equal(host.children.length, 0)
  }
})
