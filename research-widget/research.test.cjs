'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {buildTree, mount} = require('./research.js');

const action = {type: 'RESEARCH', tech: 'Ton'};
const config = {
  tech: {Saat: [8, []], Ton: [10, []], Schrift: [12, ['Saat']],
    Verwaltung: [20, ['Schrift', 'Ton']], Karten: [18, ['Saat']]},
  completed: ['Saat'],
  goal: 'Schrift',
  science: 7,
  options: [action, {type: 'BUILD', tech: 'Karten'}, {type: 'RESEARCH', tech: 'Saat'}]
};

test('uses catalog prerequisites, current research, and legal actions', () => {
  const tree = buildTree(config);
  assert.deepEqual(tree.map(({level, status}) => [level, status]),
    [[0, 'completed'], [0, 'available'], [1, 'active'], [2, 'locked'], [1, 'unavailable']]);
  assert.deepEqual(tree[3].missing, ['Schrift', 'Ton']);
  assert.equal(tree[2].science, 7);
  assert.equal(tree[1].action, action);
});

class Element {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.events = {};
  }
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(event, callback) { this.events[event] = callback; }
  contains(element) { return this === element || this.children.some(child => child.contains(element)); }
  all(tagName) {
    return this.children.flatMap(child => [
      ...(child.tagName === tagName ? [child] : []), ...child.all(tagName)
    ]);
  }
}

test('mount exposes only legal research and replaces stale controls', () => {
  const document = {createElement: tag => new Element(tag, document)};
  const container = document.createElement('main');
  const fired = [];
  const onResearch = item => fired.push(item);
  mount(container, {...config, onResearch});
  assert.deepEqual(container.all('h4').map(item => item.textContent),
    ['Saat', 'Ton', 'Schrift', 'Karten', 'Verwaltung']);
  assert.ok(container.all('p').some(item => item.textContent === '7 / 12 Wissen'));
  const [button] = container.all('button');
  assert.equal(container.all('button').length, 1);
  button.events.click();
  mount(container, {...config, options: [], onResearch});
  assert.equal(container.all('button').length, 0);
  button.events.click();
  assert.deepEqual(fired, [action]);
});
