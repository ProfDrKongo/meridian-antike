export const terrainColors = {
  Hügel: '#c28f48', Aue: '#9cad50', Forst: '#486736', Salzpfanne: '#e6d7b5',
  Küste: '#27a99e', Hochsee: '#155b83', Gebirge: '#827973', Wüste: '#e9ac59',
  Fluss: '#268da0', Flussdelta: '#79bd54', Sumpf: '#6f7b4a',
}

export const terrainNotes = {
  Hügel: 'Begehbares Erzland · 2 Arbeit, 3 Gold. Schleuderer, Makkabäer und Holkan erhalten hier +1 Kampfschaden.',
  Gebirge: 'Für Landeinheiten unpassierbar. Keine Stadtgründung.',
  Küste: 'Flachwasser neben Land · für Landeinheiten gesperrt.',
  Hochsee: 'Nur Hochseeschiffe. Optik und Gilde oder Signal verhindern Sturmschäden.',
  Fluss: 'Flusstal · 2 Nahrung, 1 Arbeit, 1 Gold.',
  Flussdelta: 'Mündung ins Meer · zusätzlich 2 Nahrung und 1 Gold. Bei aktiven Seuchen +5 Malariarisiko je Stadt und Runde ohne Entwässerung oder Abwasserkanal. Bei Sumpf gilt nur das Sumpfrisiko.',
  Forst: '−1 Schaden für Verteidiger. Der Holkan erhält hier +1 Angriff und zusätzlichen Schutz gegen Fußtruppen.',
  Sumpf: 'Holkan +1 Angriff und Schutz gegen Fußtruppen. Sumpfgebiet · Malaria-Auslöser in der Regenzeit (Runden 5–8 je Achterzyklus).',
}

export function terrainLegend(catalog) {
  return Object.keys(catalog).flatMap(kind => {
    if (kind === 'Ruinen' || kind === 'Glas') return []
    if (kind === 'Meer') return ['Küste', 'Hochsee']
    if (kind === 'Fluss') return ['Fluss', 'Flussdelta']
    return [kind]
  })
}

// Only classify terrain the viewer has explored. Old snapshots lack depth data.
export function terrainLabel(view, p, kind) {
  if (!kind) return 'Unbekannt'
  if (kind === 'Meer' && view.coast) return view.coast.includes(p) ? 'Küste' : 'Hochsee'
  if (kind === 'Fluss' && view.delta?.includes(p)) return 'Flussdelta'
  if (kind === 'Ruinen' || kind === 'Glas' || view.ruins?.includes(p)) return 'Aue · Fundstelle'
  return kind
}
