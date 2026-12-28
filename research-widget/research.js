(function (root) {
  'use strict';

  function buildTree({tech = {}, completed = [], goal = null, science = 0, options = []}) {
    const known = new Set(completed);
    const legal = new Map(options.filter(action => action.type === 'RESEARCH')
      .map(action => [action.tech, action]));
    const levels = new Map();

    function depth(name, visiting = new Set()) {
      if (!Object.hasOwn(tech, name) || visiting.has(name)) return -1;
      if (levels.has(name)) return levels.get(name);
      const path = new Set(visiting).add(name);
      const level = Math.max(-1, ...tech[name][1].map(parent => depth(parent, path))) + 1;
      levels.set(name, level);
      return level;
    }

    return Object.entries(tech).map(([name, [cost, prerequisites]]) => {
      const missing = prerequisites.filter(parent => !known.has(parent));
      const status = known.has(name) ? 'completed'
        : goal === name ? 'active'
        : legal.has(name) ? 'available'
        : missing.length ? 'locked' : 'unavailable';
      return {name, cost, prerequisites, missing, status, level: depth(name), science,
        action: status === 'available' ? legal.get(name) : undefined};
    });
  }

  const statusLabels = {
    completed: 'Erforscht', active: 'In Forschung', available: 'Verfügbar',
    locked: 'Voraussetzungen fehlen', unavailable: 'Derzeit nicht verfügbar'
  };

  function mount(element, config) {
    const document = element.ownerDocument;
    function append(parent, tag, className, value) {
      const child = document.createElement(tag);
      if (className) child.className = className;
      if (value !== undefined) child.textContent = value;
      parent.append(child);
      return child;
    }

    const panel = document.createElement('section');
    panel.className = 'mr-research';
    append(panel, 'h2', 'mr-heading', 'Forschungsbaum');
    append(panel, 'p', 'mr-summary', config.goal
      ? 'Aktuelles Ziel: ' + config.goal
      : 'Kein Forschungsziel ausgewählt');
    const tree = buildTree(config);
    if (!tree.length) append(panel, 'p', 'mr-summary', 'Keine Technologien im Katalog.');
    const columns = append(panel, 'div', 'mr-columns');
    for (const level of [...new Set(tree.map(technology => technology.level))].sort((a, b) => a - b)) {
      const column = append(columns, 'section', 'mr-column');
      append(column, 'h3', 'mr-level', 'Stufe ' + (level + 1));
      for (const technology of tree.filter(item => item.level === level)) {
        const card = append(column, 'article', 'mr-card mr-' + technology.status);
        append(card, 'h4', 'mr-name', technology.name);
        append(card, 'p', 'mr-status', statusLabels[technology.status]);
        append(card, 'p', 'mr-cost', technology.status === 'active'
          ? technology.science + ' / ' + technology.cost + ' Wissen'
          : technology.cost + ' Wissen');
        append(card, 'p', 'mr-needs', technology.prerequisites.length
          ? 'Benötigt: ' + technology.prerequisites.join(', ') : 'Keine Voraussetzungen');
        if (technology.missing.length) {
          append(card, 'p', 'mr-missing', 'Fehlt: ' + technology.missing.join(', '));
        }
        if (technology.action && typeof config.onResearch === 'function') {
          const button = append(card, 'button', 'mr-button', technology.name + ' erforschen');
          button.type = 'button';
          button.addEventListener('click', () => {
            if (element.contains(button)) config.onResearch(technology.action);
          });
        }
      }
    }
    element.replaceChildren(panel);
  }

  const api = {buildTree, mount};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MeridianResearch = api;
})(globalThis);
