/**
 * Wonder showcase metadata, artwork mapping, SVG fallback, and completion detection.
 * Pure, deterministic, and safe in both browser and headless Node tests.
 */

export const WONDER_CATALOG = Object.freeze({
  'Große Pyramiden': Object.freeze({
    image: '/assets/images/wonder-pyramiden.webp',
    icon: '▲',
    category: 'Weltwunder',
    subtitle: 'Grabmal der Ewigkeit',
    lore: 'Monolithische Kalkstein-Pyramiden erheben sich über die goldenen Dünen am Nil und zeugen von meisterhafter Vermessungskunst und vereinter Arbeitskraft.',
    effectFallback: '+2 Nahrung & +1 Arbeit in allen eigenen Städten',
    details: Object.freeze(['Globaler Stadtbonus', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Große Bibliothek': Object.freeze({
    image: '/assets/images/wonder-bibliothek.webp',
    icon: '📜',
    category: 'Weltwunder',
    subtitle: 'Hort des Weltwissens',
    lore: 'In den Marmorhallen sammeln Gelehrte Schriftrollen aus allen Ländern und treiben Forschung und Schriftkultur des gesamten Reiches voran.',
    effectFallback: '+3 Wissen pro Runde im gesamten Reich',
    details: Object.freeze(['Reichsweiter Forschungsbonus', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Hängende Gärten': Object.freeze({
    image: '/assets/images/wonder-gaerten.webp',
    icon: '🌿',
    category: 'Weltwunder',
    subtitle: 'Terrassen des Überflusses',
    lore: 'Bewässerte Backsteinterrassen lassen Palmen, Weinreben und Heilkräuter hoch über den Mauern blühen und versorgen Bevölkerung wie Truppen.',
    effectFallback: '+2 Nahrung in allen Städten & +1 Heilung je Runde',
    details: Object.freeze(['Wachstum & Truppenheilung', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Apadana von Persepolis': Object.freeze({
    image: '/assets/images/wonder-apadana.webp',
    icon: '👑',
    category: 'Weltwunder',
    subtitle: 'Säulenhalle der Völker',
    lore: 'Unter gewaltigen Stierkapitellen empfängt der Hof Gesandte und Tribute aus allen Himmelsrichtungen und stärkt Handel und Ansehen.',
    effectFallback: '+4 Gold/R & +1 Beziehung zu bekannten Reichen',
    details: Object.freeze(['Tribute & Diplomatie', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Terrakotta-Armee': Object.freeze({
    image: '/assets/images/wonder-terrakotta.webp',
    icon: '🗿',
    category: 'Weltwunder',
    subtitle: 'Unsterbliche Tonlegion',
    lore: 'Tausende individuell geformte Krieger aus gebranntem Lehm inspirieren die Heere des Reiches zu unerschütterlicher Disziplin auf jedem Schlachtfeld.',
    effectFallback: '+1 Kampfschaden für alle eigenen Einheiten',
    details: Object.freeze(['Dauerhafter Armeebonus', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Große Mauer': Object.freeze({
    image: '/assets/images/wonder-mauer.webp',
    icon: '🧱',
    category: 'Weltwunder',
    subtitle: 'Bollwerk der Höhenzüge',
    lore: 'Wachtürme und mächtige Steinwälle entlang der Pässe schützen jede eigene Stadt vor Überfällen und verleihen dem Reich spürbare Standfestigkeit.',
    effectFallback: '+4 max Stadt-LP & +2 Verteidigung in allen Städten',
    details: Object.freeze(['Reichsweite Stadtverteidigung', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Großer Leuchtturm': Object.freeze({
    image: '/assets/images/wonder-leuchtturm.webp',
    icon: '🗼',
    category: 'Weltwunder',
    subtitle: 'Leitfeuer der Küsten',
    lore: 'Hoch über der Brandung weist das nächtliche Feuer Handelsschiffen und Kundschaftern den sicheren Weg und beschleunigt die Verbindungen des Reiches.',
    effectFallback: '+1 Gold global, +2 Gold in Küstenstädten & +1 Bewegung für Boten/Reiter',
    details: Object.freeze(['Seehandel & Mobilität', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Seidenstraßen-Tor': Object.freeze({
    image: '/assets/images/wonder-seidenstrasse.webp',
    icon: '🪙',
    category: 'Weltwunder',
    subtitle: 'Pforte der Karawanen',
    lore: 'Zwischen Wüsten und fruchtbaren Tälern öffnen befestigte Karawansereien neue Absatzwege – jede eigene Stadt profitiert fortan von Zöllen und Austausch.',
    effectFallback: '+2 Gold pro eigener Stadt',
    details: Object.freeze(['Skaliert mit Stadtzahl', 'Kein Unterhalt', 'Einmalig pro Partie']),
  }),
  'Tempel von Karnak': Object.freeze({
    image: '/assets/images/wonder-karnak.webp',
    icon: '☥',
    category: 'Kultur-Monument',
    subtitle: 'Säulenwald des Sonnenkults',
    lore: 'Gigantische Pylone und bemalte Papyrussäulen machen das Heiligtum zum strahlenden Mittelpunkt von Glaube, Festen und monumentaler Baukunst.',
    effectFallback: 'Reichsweit +3 Kultur, +1 Zufriedenheit',
    details: Object.freeze(['Benötigt Tempel & 25 Kultur', 'Materialbonus: Stein (+2 A/R)', 'Einmalig pro Partie']),
  }),
  'Königlicher Garten': Object.freeze({
    image: '/assets/images/wonder-garten.webp',
    icon: '🌴',
    category: 'Kultur-Monument',
    subtitle: 'Paradies der Wasserläufe',
    lore: 'Ummauerte Haine aus Zypressen und Dattelpalmen kühlen die Luft, reinigen das Wasser und bescheren allen Städten neue Fruchtbarkeit.',
    effectFallback: 'Reichsweit +2 Nahrung, +2 Gesundheit',
    details: Object.freeze(['Benötigt Brunnen & 25 Kultur', 'Materialbonus: Datteln (+2 A/R)', 'Einmalig pro Partie']),
  }),
  'Kaiserliches Observatorium': Object.freeze({
    image: '/assets/images/wonder-observatorium.webp',
    icon: '☾',
    category: 'Kultur-Monument',
    subtitle: 'Terrasse der Himmelskunde',
    lore: 'Bronzene Armillarsphären verfolgen Sonne, Mond und Gestirne; genaue Kalender und Himmelsbeobachtungen fördern Wissenschaft und Hochkultur.',
    effectFallback: 'Reichsweit +3 Wissen, +1 Kultur',
    details: Object.freeze(['Benötigt Bibliothek & 25 Kultur', 'Materialbonus: Kupfer (+2 A/R)', 'Einmalig pro Partie']),
  }),
  'Tempel von Jerusalem': Object.freeze({
    image: '/assets/images/wonder-jerusalem.webp',
    icon: '✦',
    category: 'Kultur-Monument',
    subtitle: 'Heiligtum aus Kalkstein & Zeder',
    lore: 'Über terrassierten Höfen ruht ein Heiligtum aus hellem Stein und duftendem Zedernholz, das das Gemeinwesen eint und ihm Dauerhaftigkeit schenkt.',
    effectFallback: 'Reichsweit +2 Stabilität, +4 Kultur',
    details: Object.freeze(['Benötigt Tempel & 25 Kultur', 'Materialbonus: Zedernholz (+2 A/R)', 'Einmalig pro Partie']),
  }),
  'Monumentales Wasserwerk': Object.freeze({
    image: '/assets/images/wonder-wasserwerk.webp',
    icon: '🌊',
    category: 'Kultur-Monument',
    subtitle: 'Bögen der Quellen',
    lore: 'Mehrstöckige Steinbögen leiten klares Gebirgswasser über das Tal direkt in Zisternen und Felder – Grundlage für blühende Großstädte und Hygiene.',
    effectFallback: 'Reichsweit +4 Versorgung, +2 Gesundheit, +1 Nahrung',
    details: Object.freeze(['Benötigt Zisterne & 25 Kultur', 'Materialbonus: Stein (+2 A/R)', 'Einmalig pro Partie']),
  }),
})

export function wonderFallbackSvg(name) {
  const entry = WONDER_CATALOG[name]
  const icon = entry?.icon || '✦'
  const safe = String(name || 'Weltwunder').replace(/[<>&"']/g, '')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" role="img" aria-label="${safe}">` +
    `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="#142235"/><stop offset="55%" stop-color="#2c4057"/><stop offset="100%" stop-color="#7c5b32"/>` +
    `</linearGradient><radialGradient id="sun" cx="50%" cy="62%" r="38%">` +
    `<stop offset="0%" stop-color="#ffe5a3" stop-opacity="0.85"/><stop offset="100%" stop-color="#ffe5a3" stop-opacity="0"/>` +
    `</radialGradient></defs>` +
    `<rect width="960" height="540" fill="url(#sky)"/>` +
    `<rect width="960" height="540" fill="url(#sun)"/>` +
    `<path d="M0 410 Q240 350 480 390 T960 375 L960 540 L0 540 Z" fill="#131e2a"/>` +
    `<circle cx="480" cy="260" r="88" fill="#162230cc" stroke="#d8b56b" stroke-width="4"/>` +
    `<text x="480" y="286" text-anchor="middle" font-size="88" fill="#f3d690">${icon}</text>` +
    `<text x="480" y="470" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#efe6d2">${safe}</text>` +
    `</svg>`
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
}

export function detectNewlyBuiltWonders(prevBuilt = {}, nextBuilt = {}) {
  const prevKeys = new Set(Object.keys(prevBuilt || {}))
  return Object.entries(nextBuilt || {})
    .filter(([name]) => !prevKeys.has(name))
    .sort(([a], [b]) => a.localeCompare(b, 'de'))
    .map(([name, info]) => ({name, info: info || {}}))
}

export function getWonderShowcase(name, {
  wonderEffects = {},
  wonders = {},
  info = {},
  civLabel = '',
  cityName = '',
  isOwn = false,
  canceledCityName = '',
} = {}) {
  const meta = WONDER_CATALOG[name] || {
    image: '',
    icon: '✦',
    category: 'Weltwunder',
    subtitle: 'Monumentales Bauwerk der Antike',
    lore: 'Ein einzigartiges Bauwerk prägt fortan das Zeitalter und stärkt seinen Erbauer dauerhaft.',
    effectFallback: '',
    details: ['Kein Unterhalt', 'Einmalig pro Partie'],
  }
  const def = wonders?.[name] || null
  const workCost = Number(def?.[0]) || null
  const reqTech = def?.[2] || null
  const effect = wonderEffects?.[name] || meta.effectFallback || 'Dauerhafter reichsweiter Sonderbonus'
  const builtRound = info?.round ?? null
  const stats = []
  if (workCost) stats.push(`${workCost} Arbeit`)
  if (reqTech) stats.push(`Tech: ${reqTech}`)
  stats.push('0 Gold/R Unterhalt')
  stats.push('Einmalig weltweit')

  const headline = isOwn
    ? `${meta.category} vollendet!`
    : `Fremdes ${meta.category} vollendet`
  const whereParts = []
  if (civLabel) whereParts.push(civLabel)
  if (cityName) whereParts.push(cityName)
  if (builtRound != null) whereParts.push(`Runde ${builtRound}`)

  return {
    name,
    category: meta.category,
    headline,
    subtitle: meta.subtitle,
    icon: meta.icon,
    image: meta.image || wonderFallbackSvg(name),
    fallback: wonderFallbackSvg(name),
    effect,
    lore: meta.lore,
    details: meta.details,
    stats,
    locationText: whereParts.join(' · '),
    isOwn: Boolean(isOwn),
    canceledCityName: canceledCityName || '',
  }
}
