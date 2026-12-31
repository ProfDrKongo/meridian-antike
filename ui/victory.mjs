export function metrics(values) {
  return Object.entries(values || {}).map(([label, [have, need]]) =>
    label + ' ' + have + '/' + need).join(' · ')
}

export function endMessage(frame) {
  const science = frame.victory_progress?.science
  const active = frame.victory_progress ? Boolean(science) : frame.signal_victory !== false
  const status = active ? 'Forschungssieg (Signal) aktiv' : 'Forschungssieg (Signal) deaktiviert'
  const progress = science && frame.victory_type !== 'science'
    ? science.name + ' · ' + metrics(science.science) : ''
  return ['Runde ' + (frame.triggering_turn ?? frame.round), frame.victoryReason,
    frame.outcome_text, metrics(frame.victory_metrics), status, progress].filter(Boolean).join(' · ')
}

export function victoryLines({victory_progress: p, round}) {
  if (!p) return ['Für diesen Spielstand fehlen die Siegziele.']
  const line = (kind, title) => p[kind]
    ? title + ' aktiv · ' + p[kind].name + ' · ' + metrics(p[kind][kind])
    : title + ' deaktiviert'
  return [
    line('science', 'Forschungssieg durch Signal'),
    line('culture', 'Kultursieg (alle vier Ziele)'),
    p.conquest == null ? 'Eroberungssieg deaktiviert' : 'Eroberung aktiv · Noch ' + p.conquest + ' Reiche',
    p.limit ? 'Remis nach Runde ' + p.limit + ' · Aktuell ' + round : 'Rundenlimit deaktiviert',
    'Der Verlust der letzten Stadt beendet deine Partie. Defizit und Seuchen lösen keine direkte Niederlage aus.',
  ]
}
