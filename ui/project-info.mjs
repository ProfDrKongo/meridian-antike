/**
 * Building & wonder asset manifest mirror, SVG fallbacks, non-tautological project
 * descriptions, and structured (i) info modal view model.
 * Pure, deterministic, zero DOM dependencies (safe in browser & Node tests).
 */

export const BUILDING_ASSETS = Object.freeze({
  // Basic buildings (rules/antike.py)
  'Kornspeicher': Object.freeze({slug: 'kornspeicher', kind: 'Gebäude', path: '/assets/images/buildings/kornspeicher.webp', monumental: false, icon: '🌾'}),
  'Bibliothek': Object.freeze({slug: 'bibliothek', kind: 'Gebäude', path: '/assets/images/buildings/bibliothek.webp', monumental: false, icon: '📚'}),
  'Markt': Object.freeze({slug: 'markt', kind: 'Gebäude', path: '/assets/images/buildings/markt.webp', monumental: false, icon: '🏪'}),
  'Kaserne': Object.freeze({slug: 'kaserne', kind: 'Gebäude', path: '/assets/images/buildings/kaserne.webp', monumental: false, icon: '⚔'}),
  'Hafen': Object.freeze({slug: 'hafen', kind: 'Gebäude', path: '/assets/images/buildings/hafen.webp', monumental: false, icon: '⚓'}),
  'Stadtmauer': Object.freeze({slug: 'stadtmauer', kind: 'Gebäude', path: '/assets/images/buildings/stadtmauer.webp', monumental: false, icon: '🧱'}),
  'Aquädukt': Object.freeze({slug: 'aquaedukt', kind: 'Gebäude', path: '/assets/images/buildings/aquaedukt.webp', monumental: false, icon: '🌉'}),
  // Unique realm buildings (rules/antike.py)
  'Observatorium': Object.freeze({slug: 'observatorium', kind: 'Sondergebäude', path: '/assets/images/maya/observatorium.webp', monumental: false, icon: '✦'}),
  'Stufenpyramide': Object.freeze({slug: 'stufenpyramide', kind: 'Sondergebäude', path: '/assets/images/maya/stufenpyramide.webp', monumental: false, icon: '▲'}),
  'Nilometer': Object.freeze({slug: 'nilometer', kind: 'Sondergebäude', path: '/assets/images/buildings/nilometer.webp', monumental: false, icon: '📏'}),
  'Satrapenpalast': Object.freeze({slug: 'satrapenpalast', kind: 'Sondergebäude', path: '/assets/images/buildings/satrapenpalast.webp', monumental: false, icon: '👑'}),
  'Akademie': Object.freeze({slug: 'akademie', kind: 'Sondergebäude', path: '/assets/images/buildings/akademie.webp', monumental: false, icon: '🎓'}),
  'Lehrhaus': Object.freeze({slug: 'lehrhaus', kind: 'Sondergebäude', path: '/assets/images/buildings/lehrhaus.webp', monumental: false, icon: '📜'}),
  // High culture projects (rules/high_cultures.py)
  'Lagerhaus': Object.freeze({slug: 'lagerhaus', kind: 'Gebäude', path: '/assets/images/buildings/lagerhaus.webp', monumental: false, icon: '▥'}),
  'Werkstatt': Object.freeze({slug: 'werkstatt', kind: 'Gebäude', path: '/assets/images/buildings/werkstatt.webp', monumental: false, icon: '⚒'}),
  'Karawanserei': Object.freeze({slug: 'karawanserei', kind: 'Gebäude', path: '/assets/images/buildings/karawanserei.webp', monumental: false, icon: '🐪'}),
  'Münzstätte': Object.freeze({slug: 'muenzstaette', kind: 'Gebäude', path: '/assets/images/buildings/muenzstaette.webp', monumental: false, icon: '🪙'}),
  'Brunnen': Object.freeze({slug: 'brunnen', kind: 'Gebäude', path: '/assets/images/buildings/brunnen.webp', monumental: false, icon: '⛲'}),
  'Zisterne': Object.freeze({slug: 'zisterne', kind: 'Gebäude', path: '/assets/images/buildings/zisterne.webp', monumental: false, icon: '💧'}),
  'Badeanlage': Object.freeze({slug: 'badeanlage', kind: 'Gebäude', path: '/assets/images/buildings/badeanlage.webp', monumental: false, icon: '♨'}),
  'Heilhaus': Object.freeze({slug: 'heilhaus', kind: 'Gebäude', path: '/assets/images/buildings/heilhaus.webp', monumental: false, icon: '⚕'}),
  'Archiv': Object.freeze({slug: 'archiv', kind: 'Gebäude', path: '/assets/images/buildings/archiv.webp', monumental: false, icon: '📜'}),
  'Schreibschule': Object.freeze({slug: 'schreibschule', kind: 'Gebäude', path: '/assets/images/buildings/schreibschule.webp', monumental: false, icon: '✒'}),
  'Theater': Object.freeze({slug: 'theater', kind: 'Gebäude', path: '/assets/images/buildings/theater.webp', monumental: false, icon: '🎭'}),
  'Versammlungshalle': Object.freeze({slug: 'versammlungshalle', kind: 'Gebäude', path: '/assets/images/buildings/versammlungshalle.webp', monumental: false, icon: '⚖'}),
  'Heiligtum': Object.freeze({slug: 'heiligtum', kind: 'Gebäude', path: '/assets/images/buildings/heiligtum.webp', monumental: false, icon: '✧'}),
  'Tempel': Object.freeze({slug: 'tempel', kind: 'Gebäude', path: '/assets/images/buildings/tempel.webp', monumental: false, icon: '🏛'}),
  'Festplatz': Object.freeze({slug: 'festplatz', kind: 'Gebäude', path: '/assets/images/buildings/festplatz.webp', monumental: false, icon: '☀'}),
  'Wachturm': Object.freeze({slug: 'wachturm', kind: 'Gebäude', path: '/assets/images/buildings/wachturm.webp', monumental: false, icon: '♜'}),
  'Arsenal': Object.freeze({slug: 'arsenal', kind: 'Gebäude', path: '/assets/images/buildings/arsenal.webp', monumental: false, icon: '⚔'}),
  'Rathaus': Object.freeze({slug: 'rathaus', kind: 'Gebäude', path: '/assets/images/buildings/rathaus.webp', monumental: false, icon: '⚖'}),
  'Gerichtshaus': Object.freeze({slug: 'gerichtshaus', kind: 'Gebäude', path: '/assets/images/buildings/gerichtshaus.webp', monumental: false, icon: '⚖'}),
  'Palast': Object.freeze({slug: 'palast', kind: 'Gebäude', path: '/assets/images/buildings/palast.webp', monumental: false, icon: '♛'}),
  'Töpferei': Object.freeze({slug: 'toepferei', kind: 'Gebäude', path: '/assets/images/buildings/toepferei.webp', monumental: false, icon: '🏺'}),
  'Hafenlager': Object.freeze({slug: 'hafenlager', kind: 'Gebäude', path: '/assets/images/buildings/hafenlager.webp', monumental: false, icon: '⚓'}),
  // Additional disease buildings (rules/disease.py)
  'Speicherhof': Object.freeze({slug: 'speicherhof', kind: 'Gebäude', path: '/assets/images/buildings/speicherhof.webp', monumental: false, icon: '🏺'}),
  'Entwässerung': Object.freeze({slug: 'entwaesserung', kind: 'Gebäude', path: '/assets/images/buildings/entwaesserung.webp', monumental: false, icon: '🌿'}),
  'Abwasserkanal': Object.freeze({slug: 'abwasserkanal', kind: 'Gebäude', path: '/assets/images/buildings/abwasserkanal.webp', monumental: false, icon: '🚰'}),
  // Wonders & monuments (existing painted webp assets)
  'Große Pyramiden': Object.freeze({slug: 'wonder-pyramiden', kind: 'Weltwunder', path: '/assets/images/wonder-pyramiden.webp', monumental: true, icon: '▲'}),
  'Große Bibliothek': Object.freeze({slug: 'wonder-bibliothek', kind: 'Weltwunder', path: '/assets/images/wonder-bibliothek.webp', monumental: true, icon: '📜'}),
  'Hängende Gärten': Object.freeze({slug: 'wonder-gaerten', kind: 'Weltwunder', path: '/assets/images/wonder-gaerten.webp', monumental: true, icon: '🌿'}),
  'Apadana von Persepolis': Object.freeze({slug: 'wonder-apadana', kind: 'Weltwunder', path: '/assets/images/wonder-apadana.webp', monumental: true, icon: '👑'}),
  'Terrakotta-Armee': Object.freeze({slug: 'wonder-terrakotta', kind: 'Weltwunder', path: '/assets/images/wonder-terrakotta.webp', monumental: true, icon: '🗿'}),
  'Große Mauer': Object.freeze({slug: 'wonder-mauer', kind: 'Weltwunder', path: '/assets/images/wonder-mauer.webp', monumental: true, icon: '🧱'}),
  'Großer Leuchtturm': Object.freeze({slug: 'wonder-leuchtturm', kind: 'Weltwunder', path: '/assets/images/wonder-leuchtturm.webp', monumental: true, icon: '🗼'}),
  'Seidenstraßen-Tor': Object.freeze({slug: 'wonder-seidenstrasse', kind: 'Weltwunder', path: '/assets/images/wonder-seidenstrasse.webp', monumental: true, icon: '🪙'}),
  'Tempel von Karnak': Object.freeze({slug: 'wonder-karnak', kind: 'Kultur-Monument', path: '/assets/images/wonder-karnak.webp', monumental: true, icon: '☥'}),
  'Königlicher Garten': Object.freeze({slug: 'wonder-garten', kind: 'Kultur-Monument', path: '/assets/images/wonder-garten.webp', monumental: true, icon: '🌴'}),
  'Kaiserliches Observatorium': Object.freeze({slug: 'wonder-observatorium', kind: 'Kultur-Monument', path: '/assets/images/wonder-observatorium.webp', monumental: true, icon: '☾'}),
  'Tempel von Jerusalem': Object.freeze({slug: 'wonder-jerusalem', kind: 'Kultur-Monument', path: '/assets/images/wonder-jerusalem.webp', monumental: true, icon: '✦'}),
  'Monumentales Wasserwerk': Object.freeze({slug: 'wonder-wasserwerk', kind: 'Kultur-Monument', path: '/assets/images/wonder-wasserwerk.webp', monumental: true, icon: '🌊'}),
})

export const PROJECT_DESCRIPTIONS = Object.freeze({
  // Buildings
  'Observatorium': 'Von einer runden Plattform aus verfolgen die Astronomen den Lauf der Venus. Ihre Aufzeichnungen helfen den Bauern, die Aussaat zu planen.',
  'Stufenpyramide': 'Eine breite Treppe führt zum Heiligtum über den Dächern der Stadt. Öffentliche Zeremonien stärken den Einfluss der Maya in der Region.',
  'Kornspeicher': 'Abgedichtete Lehm- und Kalksteinsilos halten Ernten trocken über die Sommerhitze und lassen die Stadtbevölkerung spürbar schneller anwachsen.',
  'Bibliothek': 'Gesammelte Papyrusrollen, Tafeln und Abschriften verankern systematische Gelehrsamkeit in der Stadt und speisen den gemeinsamen Forschungsstand des Reiches.',
  'Markt': 'Überdachte Stände und amtliche Gewichte bündeln den lokalen Warenaustausch und erschließen regelmäßige Zolleinnahmen für die Schatzkammer.',
  'Kaserne': 'Übungshof und Waffenkammern schulen neu ausgehobene Truppen bereits vor ihrem ersten Einsatz, sodass jede hier rekrutierte Einheit belastbarer startet.',
  'Hafen': 'Befestigter Steinkai, Werftplatz und Leuchtfeuer an Küste oder Flussmündung: beschleunigt den Schiffsbau spürbar, repariert Flotten schneller und erschließt Seehandel sowie Meeresvorkommen.',
  'Stadtmauer': 'Durchgehende Kalksteinwälle mit Zinnen und Torbau erhöhen die Widerstandskraft gegen Belagerungen und verlangsamen feindliche Angriffe deutlich.',
  'Aquädukt': 'Gefällegeführte Steinbögen leiten frisches Quellwasser aus dem Umland in die Viertel und tragen dauerhaft höhere Bevölkerungszahlen.',
  'Nilometer': 'Ein abgestufter Messschacht zeichnet das jährliche Hochwasser exakt auf; in Städten mit Aue oder Fluss verbessert er Bauplanung und Wissenserhebung.',
  'Satrapenpalast': 'Die Residenz des Provinzstatthalters strafft Abgaben und Kuriere – neben laufenden Zöllen halbiert sie zudem den Aufwand für Nachbarschaftshilfe.',
  'Akademie': 'Eine staatliche Gelehrtenhalle für Technik, Verwaltung und Medizin, die sowohl Wissen liefert als auch vorbeugende Gesundheitsmaßnahmen verbilligt.',
  'Lehrhaus': 'Eine Stätte der Auslegung und Rechenkunst: verbindet Forschung mit Steuereinnahmen und nutzt Stein- sowie Hügellagen für zusätzliche Bauleistung.',
  'Lagerhaus': 'Große Vorratshallen sichern Güter und Nahrungsmittel vor Verderb, steigern die Tragfähigkeit dichter Wohnviertel und lassen sich mit Holz rascher errichten.',
  'Werkstatt': 'Feste Bänke, Brennöfen und Werkzeuglager bündeln Handwerksarbeit vor Ort und verkürzen die Bauzeit künftiger Projekte erheblich.',
  'Karawanserei': 'Ummauerter Rasthof mit Wasserbecken für Zugtiere und Kaufleute: belebt den Fernhandel und hebt die wirtschaftliche Aufnahmekraft der Stadt.',
  'Münzstätte': 'Normierte Silber- und Goldprägungen schaffen Vertrauen über Reichsgrenzen hinweg und vervielfachen den laufenden Steuerertrag.',
  'Brunnen': 'Gemauerte Schöpfanlage bis zum Grundwasser: senkt das Cholerarisiko deutlich, erhöht die Versorgungskapazität und bildet die Grundlage für Bäder und Kanäle.',
  'Zisterne': 'Unterirdisch gewölbte Sammelbecken speichern Regenwasser für Dürrezeiten und stärken sowohl Nahrungsversorgung als auch Stadtgesundheit.',
  'Badeanlage': 'Öffentliche Becken und beheizte Hallen heben Hygiene und Wohlbefinden gleichermaßen und beruhigen wachsende Stadtviertel.',
  'Heilhaus': 'Ärzte, Kräuterkammern und Beobachtungsräume dämpfen Krankheitslasten und verwandeln praktische Heilerfahrung in neues Wissen.',
  'Archiv': 'Geordnete Register und Urkundenschränke sichern Rechts- und Verwaltungsakten, fördern Forschung und festigen das kulturelle Gedächtnis der Stadt.',
  'Schreibschule': 'Nachwuchsschreiber erlernen Schrift, Buchführung und Vermessung – eröffnet einen zusätzlichen Spezialistenplatz für Bildung und Verwaltung.',
  'Theater': 'Stufenränge aus Kalkstein geben Dramen, Gesängen und Festreden eine Bühne und heben Ansehen wie Zufriedenheit der Bürgerschaft.',
  'Versammlungshalle': 'Ein gedeckter Ratssaal für Älteste und Bürgervertretungen stärkt die innere Stabilität und fördert das gemeinsame Bewusstsein.',
  'Heiligtum': 'Ein früher Kultbezirk mit Opferaltar und Prozessionsweg: stärkt Zufriedenheit, kulturelle Ausstrahlung und friedliche Wirkung ausgerichteter Feste.',
  'Tempel': 'Monumentales Säulenheiligtum auf erhöhtem Podium – bildet das geistige Zentrum der Region, eröffnet einen Spezialistenplatz und Voraussetzung für Großmonumente.',
  'Festplatz': 'Gepflasterter Versammlungsplatz unter bunten Baldachinen, der regelmäßige Stadtfeste überhaupt erst ermöglicht und die Moral hebt.',
  'Wachturm': 'Ein hoher Signalturm überblickt das Umland, warnt früh vor Plünderern und verleiht der Garnison zusätzliche Standfestigkeit.',
  'Arsenal': 'Befestigtes Zeughaus mit Schmiede und Vorratskeller: erhöht Stadtverteidigung, Bauleistung und die maximale Kampfkraft neuer Rekruten.',
  'Rathaus': 'Zentraler Amtssitz für Zählungen, Abgaben und Wohnraumpolitik: verknüpft laufende Einnahmen mit stark erhöhter Versorgungskapazität.',
  'Gerichtshaus': 'Öffentliche Rechtsprechung und festgeschriebene Gesetze dämpfen Unruhen in großen Städten nachhaltig.',
  'Palast': 'Repräsentativer Herrschaftssitz mit prachtvollen Höfen – nur einmal pro Reich errichtbar, setzt starke Akzente bei Kultur, Gold und Kapazität.',
  'Töpferei': 'Brennöfen und Tongruben liefern Vorratsgefäße, Ziegel und Handelsware – ein günstiger Allround-Ausbau schon in der Frühphase.',
  'Hafenlager': 'Steinkai, Holzpier und gedeckte Lagerschuppen direkt am Wasser schöpfen Fischfang und Seehandel ab.',
  'Speicherhof': 'Erhöhte, ungeziefergeschützte Lagerräume kappen den Pest-Druck durch Viehweiden und blockieren eingeschleppte Handelspest.',
  'Entwässerung': 'Offene Steinkanäle trocknen stehendes Wasser im Umland aus, senken das Malariarisiko erheblich und schützen umliegende Auen.',
  'Abwasserkanal': 'Gewölbte Abzugsleitungen unter den Straßen führen Schmutzwasser sicher aus dem Zentrum ab und verbessern die Stadthygiene spürbar.',
  // Wonders & Monuments
  'Große Pyramiden': 'Monumentale Grabbauten aus Kalkstein demonstrieren höchste Vermessungskunst und beflügeln Landwirtschaft wie Bauwesen in jeder eigenen Stadt.',
  'Große Bibliothek': 'Das größte Wissenszentrum der Antike zieht Gelehrte aus allen Ländern an und liefert dem Reich dauerhaft zusätzliche Forschungskraft.',
  'Hängende Gärten': 'Bewässerte Backsteinterrassen kühlen die Stadtluft, sichern zusätzliche Ernten und beschleunigen die Genesung verwundeter Truppen.',
  'Apadana von Persepolis': 'Die gewaltige Säulenhalle der Könige zieht Tribute aus aller Welt an und stärkt das diplomatische Ansehen bei bekannten Reichen.',
  'Terrakotta-Armee': 'Ein ganzes Heer aus gebranntem Ton verkörpert Disziplin und Stärke und erhöht die Schlagkraft sämtlicher eigener Einheiten.',
  'Große Mauer': 'Wachtürme und Grenzwälle sichern Handelswege wie Städte gleichermaßen und machen jede eigene Siedlung merklich widerstandsfähiger.',
  'Großer Leuchtturm': 'Weithin sichtbares Leitfeuer an der Küste stärkt Seehandel und Reichszölle und beschleunigt Aufklärer sowie Reiterei.',
  'Seidenstraßen-Tor': 'Befestigte Karawanenstationen entlang der Fernrouten verwandeln jede eigene Stadt in eine lukrative Zoll- und Tauschstelle.',
  'Tempel von Karnak': 'Ein dichter Wald aus bemalten Papyrussäulen macht das Heiligtum zum dauerhaften Sinnbild für Hochkultur und Volkszufriedenheit.',
  'Königlicher Garten': 'Ummauerte Haine aus Dattelpalmen und Wasserläufen verbessern Nahrungsversorgung und Hygiene in allen Städten des Reiches.',
  'Kaiserliches Observatorium': 'Bronzene Himmelsinstrumente schärfen Kalender und Navigation und liefern einen kräftigen Schub für Wissen und Kultur.',
  'Tempel von Jerusalem': 'Kalkstein-Terrassen und Zedernholz vereinen Glaubens- und Staatskultur zu außergewöhnlicher innerer Stabilität.',
  'Monumentales Wasserwerk': 'Mehrstöckige Bogenleitungen erschließen Quellen aus fernen Bergen und sichern Versorgung, Hygiene und Wachstum großer Metropolen.',
  // Units
  'Holkan': 'Mit Schild und Obsidianspeer hält der Holkan schmale Waldwege und Hänge. Auf freier Ebene können berittene Gegner seine Flanke erreichen.',
  'Wache': 'Gepanzerte Speer- und Schildträger halten Engpässe, schützen Siedlungen und tragen die Hauptlast früher Feldschlachten.',
  'Bote': 'Leicht ausgerüsteter Späher, der Ruinen, Ressourcen und fremde Grenzen aufspürt, bevor Hauptheere ausrücken.',
  'Siedler': 'Zieht mit Vorräten und Werkzeug los, um außerhalb fremder Grenzen neue Städte samt eigener Rohstofferschließung zu gründen.',
  'Bauarbeiter': 'Landwirtschaftliche und bautechnische Arbeitskräfte: verbinden Städte mit Straßen, erschließen Vorkommen und roden oder entwässern schwieriges Gelände.',
  'Schütze': 'Abstandstruppen greifen Feinde über ein Feld Distanz an, ohne im Gegenzug direkten Nahkampfschaden zu erleiden.',
  'Reiter': 'Berittene Truppe für schnelle Umgehungen, Plünderzüge und das Schließen von Lücken entlang ausgedehnter Fronten.',
  'Flussbarke': 'Flachgehendes Küsten- und Flussboot für den Nah-Transport einer Landeinheit sowie die Erschließung küstennaher Fisch- und Salzgründe.',
  'Galeere': 'Wendiges Ruder-Kampfschiff für Küstengewässer mit verstärktem Rammsporn gegen leichte Fahrzeuge und Platz für eine Begleiteinheit.',
  'Großtransporter': 'Hochseetauglicher Frachtsegler mit großem Laderaum für Übersee-Expeditionen aus Siedlern, Bautrupps und Schutztruppen.',
  'Kriegsgaleone': 'Schwer bewaffnetes Hochsee-Linienschiff, das feindliche Küstenstädte aus der Ferne beschießt und gegnerische Häfen blockiert.',
  'Katapult': 'Schweres Wurfgeschütz für Belagerungen: knackt Mauern und Garnisonen auf Distanz mit spürbarem Zusatzschaden gegen Städte.',
  'Streitwagen': 'Leichtes ägyptisches Gespann mit hoher Zugweite über Auen und Wüsten – ideal für Flankenangriffe im offenen Gelände.',
  'Nil-Bote': 'Wendiges ägyptisches Fluss- und Küstenboot zur raschen Aufklärung von Wasserwegen, Häfen und Küstenvorkommen.',
  'Unsterbliche': 'Elitetruppe der persischen Krone mit besserer Ausdauer und rascherer Erholung zwischen Gefechten.',
  'Königsbote': 'Schnellster Landkurier der Antike; nutzt das ausgebaute Straßennetz für weite Vorstöße und Aufklärung.',
  'Armbrustschütze': 'Mechanische Schusswaffe mit hoher Durchschlagskraft für zuverlässige Fernkampfsalven gegen gerüstete Ziele.',
  'Han-Pionier': 'Ausgebildeter Bautrupp der Han, der sich doppelt so schnell bewegt und nahe eigener Städte nach dem Zug sofort bauen kann.',
  'Schleuderer': 'Geländegängiger Steinschleuderer aus dem Hochland: überwindet Hügel und Wüste rasch und nutzt Höhenvorteile im Fernkampf.',
  'Makkabäer': 'Widerstandsfähige Hochlandkrieger mit starkem Kampfbonus im eigenen Grenzland sowie auf unwegsamen Hügeln.',
})

// Structured building stat table sourced directly from engine rules (mirrors rules/high_cultures.py & rules/disease.py)
const BUILDING_STATS = Object.freeze({
  'Observatorium': {science: 2, upkeep: 1, cond: '+1 Nahrung in jeder vierten Runde'},
  'Stufenpyramide': {culture: 3, prestige: 1, upkeep: 2, cond: 'Kein Seuchenschutz'},
  'Kornspeicher': {food: 2, upkeep: 1},
  'Bibliothek': {science: 2, upkeep: 1},
  'Markt': {gold: 2, upkeep: 1},
  'Kaserne': {recruits: 2, upkeep: 1},
  'Stadtmauer': {defense: 6, upkeep: 1, extra: ['+2 Verteidigung']},
  'Aquädukt': {food: 3, upkeep: 1},
  'Nilometer': {work: 2, science: 1, upkeep: 1, cond: 'Bonus mit Aue oder Fluss im Stadtgebiet · Nilometer-Nothilfe (4 Nahrung, kein Bauzug)'},
  'Satrapenpalast': {gold: 2, upkeep: 1, cond: 'Vergünstigt Nachbarschaftshilfe auf 1 Gold (statt 3 Gold)'},
  'Akademie': {science: 1, upkeep: 1, cond: 'Vergünstigt Seuchen-Vorsorge auf 2 Gold (statt 4 Gold)'},
  'Lehrhaus': {science: 1, gold: 1, work: 1, upkeep: 1, cond: '+1 Arbeit mit Hügel/Gebirge · Lehrhaus-Nothilfe (1 Gold, kein Bauzug)'},
  'Lagerhaus': {food: 2, capacity: 2, upkeep: 1, material: 'Holz'},
  'Werkstatt': {work: 3, upkeep: 1, material: 'Holz'},
  'Karawanserei': {gold: 3, capacity: 1, upkeep: 1, material: 'Pferde'},
  'Münzstätte': {gold: 5, upkeep: 2, material: 'Gold'},
  'Brunnen': {health: 1, capacity: 1, hygiene: 25, upkeep: 0, material: 'Stein'},
  'Zisterne': {health: 1, food: 1, capacity: 2, upkeep: 1, material: 'Stein'},
  'Badeanlage': {health: 2, joy: 1, upkeep: 1, material: 'Stein', requires: 'Brunnen'},
  'Heilhaus': {health: 3, science: 1, upkeep: 1, material: 'Holz'},
  'Archiv': {science: 2, culture: 1, upkeep: 1, material: 'Papyrus'},
  'Schreibschule': {science: 1, slots: 1, upkeep: 1, material: 'Papyrus'},
  'Theater': {culture: 3, joy: 1, upkeep: 1, material: 'Stein'},
  'Versammlungshalle': {culture: 2, stability: 2, upkeep: 1, material: 'Holz'},
  'Heiligtum': {culture: 2, joy: 1, upkeep: 1, material: 'Weihrauch', cond: 'Feste fördern friedliche Beziehungen'},
  'Tempel': {culture: 4, stability: 2, slots: 1, upkeep: 2, material: 'Stein', requires: 'Heiligtum'},
  'Festplatz': {culture: 1, joy: 1, upkeep: 0, material: 'Holz', cond: 'Ermöglicht Stadtfeste'},
  'Wachturm': {defense: 4, stability: 1, upkeep: 1, material: 'Stein'},
  'Arsenal': {defense: 3, work: 2, recruits: 1, upkeep: 2, material: 'Eisen', requires: 'Kaserne'},
  'Rathaus': {gold: 2, capacity: 3, stability: 1, upkeep: 1, material: 'Holz'},
  'Gerichtshaus': {stability: 3, joy: 1, upkeep: 1, material: 'Stein'},
  'Palast': {culture: 4, gold: 3, capacity: 2, upkeep: 2, material: 'Gold', cond: '30 Kultur erforderlich · einmalig pro Reich'},
  'Töpferei': {work: 1, food: 1, gold: 1, upkeep: 1, material: 'Holz'},
  'Hafen': {gold: 2, extra: ['+3 Arbeit beim Schiffsbau', '+2 LP bei Reparaturen'], cond: 'Küste oder Flussmündung erforderlich'},
  'Hafenlager': {gold: 3, food: 2, upkeep: 1, material: 'Holz', cond: 'Fluss- oder Küstenlage erforderlich'},
  'Speicherhof': {upkeep: 1, cond: 'Senkt Weide-Pestbeitrag um 10 & schützt vor Handelspest'},
  'Entwässerung': {upkeep: 1, cond: 'Schützt Aue & senkt Sumpf-Malaria um 10 (−1 Nahrung je Sumpf)'},
  'Abwasserkanal': {hygiene: 20, upkeep: 1, requires: 'Brunnen'},
  'Große Pyramiden': {food: 2, work: 1, upkeep: 0, scope: 'Alle eigenen Städte'},
  'Große Bibliothek': {science: 3, upkeep: 0, scope: 'Reichsweit'},
  'Hängende Gärten': {food: 2, upkeep: 0, scope: 'Alle eigenen Städte', extra: ['+1 Truppenheilung/R']},
  'Apadana von Persepolis': {gold: 4, upkeep: 0, scope: 'Reichsweit', extra: ['+1 Beziehung zu Kontakten/R']},
  'Terrakotta-Armee': {upkeep: 0, scope: 'Reichsweit', extra: ['+1 Kampfschaden für alle Einheiten']},
  'Große Mauer': {defense: 4, upkeep: 0, scope: 'Alle eigenen Städte', extra: ['+2 Stadtverteidigung']},
  'Großer Leuchtturm': {gold: 1, upkeep: 0, scope: 'Reichsweit', extra: ['+2 Gold in Küstenstädten', '+1 Bewegung für Boten/Reiter']},
  'Seidenstraßen-Tor': {upkeep: 0, scope: 'Reichsweit', extra: ['+2 Gold pro eigener Stadt']},
  'Tempel von Karnak': {culture: 3, joy: 1, upkeep: 0, scope: 'Reichsweit', material: 'Stein', requires: 'Tempel', cond: '25 Kultur in der Baustadt'},
  'Königlicher Garten': {food: 2, health: 2, upkeep: 0, scope: 'Reichsweit', material: 'Datteln', requires: 'Brunnen', cond: '25 Kultur in der Baustadt'},
  'Kaiserliches Observatorium': {science: 3, culture: 1, upkeep: 0, scope: 'Reichsweit', material: 'Kupfer', requires: 'Bibliothek', cond: '25 Kultur in der Baustadt'},
  'Tempel von Jerusalem': {stability: 2, culture: 4, upkeep: 0, scope: 'Reichsweit', material: 'Zedernholz', requires: 'Tempel', cond: '25 Kultur in der Baustadt'},
  'Monumentales Wasserwerk': {capacity: 4, health: 2, food: 1, upkeep: 0, scope: 'Reichsweit', material: 'Stein', requires: 'Zisterne', cond: '25 Kultur in der Baustadt'},
})

export function buildingFallbackSvg(name, icon = '🏛', isWonder = false) {
  const safe = String(name || 'Bauwerk').replace(/[<>&"']/g, '').slice(0, 22)
  const accent = isWonder ? '#e6c473' : '#8fb7d8'
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="${safe}">` +
    `<defs><radialGradient id="bg" cx="50%" cy="42%" r="65%">` +
    `<stop offset="0%" stop-color="#223c54"/><stop offset="100%" stop-color="#0c1724"/>` +
    `</radialGradient></defs>` +
    `<rect width="256" height="256" fill="url(#bg)"/>` +
    `<ellipse cx="128" cy="176" rx="74" ry="30" fill="#060d15" opacity="0.55"/>` +
    `<polygon points="128,74 192,108 128,142 64,108" fill="#cfc5b0" stroke="${accent}" stroke-width="2"/>` +
    `<polygon points="64,108 128,142 128,184 64,150" fill="#9e9684" stroke="#24313d" stroke-width="1.5"/>` +
    `<polygon points="192,108 128,142 128,184 192,150" fill="#777671" stroke="#24313d" stroke-width="1.5"/>` +
    `<text x="128" y="128" text-anchor="middle" font-size="44" fill="${accent}">${icon}</text>` +
    `</svg>`
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
}

export function resolveBuildingAsset(name) {
  const entry = BUILDING_ASSETS[name]
  if (entry) {
    return {
      id: name,
      slug: entry.slug,
      kind: entry.kind,
      path: entry.path,
      fallback: buildingFallbackSvg(name, entry.icon, entry.monumental),
      isWonder: entry.monumental,
      icon: entry.icon,
    }
  }
  return {
    id: name,
    slug: 'fallback',
    kind: 'Gebäude',
    path: buildingFallbackSvg(name, '🏛', false),
    fallback: buildingFallbackSvg(name, '🏛', false),
    isWonder: false,
    icon: '🏛',
  }
}

export function buildProjectInfoModel(name, {state = null, city = null, realm = null, unitAsset = null} = {}) {
  const c = realm || city?.c || state?.player || 'A'
  const isUnit = Boolean(state?.units?.[name] || state?.catalogs?.[c]?.units?.[name])
  const isWonder = Boolean(state?.wonders?.[name] || BUILDING_ASSETS[name]?.monumental)
  const specialBuilding = state?.special?.[c]?.building === name || state?.special?.[c]?.buildings?.includes(name)
  const specialUnits = new Set(state?.special?.[c]?.units || [state?.special?.[c]?.unit].filter(Boolean))
  const isDiseaseMode = Boolean(city?.disease || state?.v?.disease?.enabled)

  let category = isWonder
    ? (BUILDING_ASSETS[name]?.kind || 'Weltwunder')
    : isUnit
      ? (specialUnits.has(name) ? 'Sondereinheit' : 'Einheit')
      : specialBuilding
        ? 'Sondergebäude'
        : 'Gebäude'

  const def = isUnit
    ? (state?.catalogs?.[c]?.units?.[name] || state?.units?.[name] || null)
    : isWonder
      ? (state?.wonders?.[name] || null)
      : (state?.buildings?.[name] || null)
  const workCost = def?.[0] ?? null
  const requiredTech = isUnit ? (def?.[4] || null) : (def?.[2] || null)

  let image = ''
  let fallback = ''
  if (isUnit) {
    image = unitAsset?.sprite || unitAsset?.fallback || buildingFallbackSvg(name, '⚔', false)
    fallback = unitAsset?.fallback || buildingFallbackSvg(name, '⚔', false)
  } else {
    const asset = resolveBuildingAsset(name)
    image = asset.path
    fallback = asset.fallback
  }

  const description = PROJECT_DESCRIPTIONS[name]
    || (isUnit ? state?.unitEffects?.[name] : isWonder ? state?.wonderEffects?.[name] : state?.buildingEffects?.[name])
    || 'Antikes Bauprojekt mit dauerhaftem Nutzen für dein Reich.'

  const effects = []
  const conditions = []

  if (workCost != null) effects.push({label: 'Baukosten', value: `${workCost} Arbeit`})
  if (isUnit && def) {
    if (def[2] != null) effects.push({label: 'Kampfschaden', value: String(def[2])})
    if (def[3] != null) effects.push({label: 'Reichweite', value: `${def[3]} Feld${def[3] === 1 ? '' : 'er'}`})
    effects.push({label: 'Gold beim Bau', value: '0 Gold'})
    const rawUnitEffect = state?.unitEffects?.[name]
    const spec = state?.v?.shipSpecs?.[name]
    if (spec) {
      const doctrine = state.v.navalBonuses?.[c]
      effects.push({label: 'Frachtplätze', value: String(spec.cargo_capacity + (doctrine?.extra_cargo_slots || 0))})
      effects.push({label: 'Gewässer', value: spec.ocean_capable ? 'Hochsee, Küste, Fluss' : 'Küste, Fluss'})
      conditions.push('Bau nur in Städten mit Wasserzugang.')
      if (spec.ocean_capable) conditions.push('Optik und Gilde oder Signal schützen vor Sturmschäden.')
      if (doctrine?.summary) conditions.push(doctrine.summary)
    } else if (name === 'Holkan') {
      effects.push({label: 'Lebenspunkte', value: '9 LP'})
      conditions.push(
        'Forst, Sumpf und Hügel geben +1 Angriff.',
        'Dort erleidet der Holkan −1 Nahkampfschaden, außer gegen Reiter und Streitwagen.',
        'In der Ebene erleidet er +1 Schaden durch Reiter und Streitwagen.',
      )
    } else if (rawUnitEffect) conditions.push(rawUnitEffect)
  } else {
    const st = BUILDING_STATS[name] || {}
    if (st.upkeep != null) effects.push({label: 'Unterhalt', value: st.upkeep === 0 ? 'Kein Unterhalt' : `${st.upkeep} Gold/R`})
    if (st.food) effects.push({label: 'Nahrung', value: `+${st.food}/R`})
    if (st.work) effects.push({label: 'Arbeit', value: `+${st.work}/R`})
    if (st.gold) effects.push({label: 'Gold', value: `+${st.gold + (name === 'Hafen' && c === 'D' ? 1 : 0)}/R`})
    if (st.science) effects.push({label: 'Wissen', value: `+${st.science}/R`})
    if (st.prestige) effects.push({label: 'Prestige', value: '+' + st.prestige})
    if (st.culture) effects.push({label: 'Kultur', value: `+${st.culture}/R`})
    if (st.joy) effects.push({label: 'Zufriedenheit', value: `+${st.joy}`})
    if (st.stability) effects.push({label: 'Stabilität', value: `+${st.stability}`})
    if (st.capacity) effects.push({label: 'Versorgung', value: `+${st.capacity}`})
    if (st.health) effects.push({label: 'Gesundheit', value: `+${st.health}`})
    if (st.hygiene && (isDiseaseMode || name === 'Abwasserkanal' || name === 'Brunnen')) {
      effects.push({label: 'Seuchenschutz', value: `+${st.hygiene} Hygiene`})
    }
    if (st.defense) effects.push({label: 'Stadt-LP', value: `+${st.defense}`})
    if (st.recruits) effects.push({label: 'Rekruten-LP', value: `+${st.recruits}`})
    if (st.slots) effects.push({label: 'Spezialistenplätze', value: `+${st.slots}`})
    if (st.scope) effects.push({label: 'Wirkungsbereich', value: st.scope})
    for (const ex of (st.extra || [])) effects.push({label: 'Sondereffekt', value: ex})

    if (st.requires) conditions.push(`Benötigt Gebäude: ${st.requires}`)
    if (st.material) conditions.push(`Materialbonus: ${st.material} (+2 Bauarbeit/R)`)
    if (st.cond) conditions.push(st.cond)
    if (isWonder) conditions.push('Einmalig pro Partie (kein Gold-Sofortkauf)')
  }

  if (requiredTech) conditions.push(`Technologie: ${requiredTech}`)
  if (!conditions.length) conditions.push('Keine besonderen Voraussetzungen.')

  return {
    name,
    category,
    era: 'Antike',
    requiredTech,
    workCost,
    image,
    fallback,
    isWonder,
    isUnit,
    description,
    effects,
    conditions,
  }
}

export function resolveProjectInfoBuildAction({
  name,
  isWonder = false,
  cityId = null,
  city = null,
  resolved = null,
  roundsShort = '',
  manageGate = {allowed: false, reason: ''},
  blockReasons = [],
  wondersBuilt = {},
  profileName = c => c,
} = {}) {
  if (!cityId || !city || !name) {
    return {visible: false, disabled: true, label: '', hint: '', title: '', actions: [], queueAction: null}
  }
  const alreadyInCity = Boolean(city.buildings?.includes(name) || city.wonders?.includes(name))
  if (alreadyInCity) {
    return {
      visible: true,
      disabled: true,
      label: 'Bereits errichtet',
      hint: 'Steht bereits in dieser Stadt.',
      title: 'Dieses Bauwerk wurde in dieser Stadt bereits errichtet.',
      actions: [],
      queueAction: null,
    }
  }
  if (isWonder && wondersBuilt?.[name]) {
    const owner = wondersBuilt[name]?.civ ? profileName(wondersBuilt[name].civ) : 'anderem Reich'
    return {
      visible: true,
      disabled: true,
      label: 'Nur einmal baubar',
      hint: `Weltwunder bereits von ${owner} errichtet.`,
      title: `Weltwunder bereits von ${owner} errichtet.`,
      actions: [],
      queueAction: null,
    }
  }
  const uniqueReason = (blockReasons || []).find(r => /einmal/i.test(r))
  if (uniqueReason) {
    return {
      visible: true,
      disabled: true,
      label: 'Nur einmal baubar',
      hint: uniqueReason,
      title: uniqueReason,
      actions: [],
      queueAction: null,
    }
  }
  const isActive = resolved?.kind === 'active' || city.build === name
  if (isActive) {
    return {
      visible: true,
      disabled: true,
      label: 'Bereits in Bau',
      hint: 'Läuft aktuell als Bauauftrag.',
      title: 'Dieses Projekt ist bereits der aktive Bauauftrag dieser Stadt.',
      actions: [],
      queueAction: resolved?.queueOnlyAction || null,
    }
  }
  const reasons = [...(blockReasons || [])]
  if (!manageGate?.allowed && manageGate?.reason && !reasons.includes(manageGate.reason)) {
    reasons.push(manageGate.reason)
  }
  const actions = Array.isArray(resolved?.actions) ? resolved.actions : []
  if (!actions.length) {
    const first = reasons[0] || 'Voraussetzung nicht erfüllt'
    return {
      visible: true,
      disabled: true,
      label: 'Nicht verfügbar',
      hint: first,
      title: reasons.join(' · ') || first,
      actions: [],
      queueAction: null,
    }
  }
  const suffix = roundsShort ? ` · ${roundsShort}` : ''
  const verb = resolved?.kind === 'promote' ? 'Vorziehen' : 'Bauauftrag setzen'
  return {
    visible: true,
    disabled: false,
    label: verb + suffix,
    hint: '',
    title: `${verb} (${name}${suffix})`,
    actions,
    queueAction: resolved?.queueOnlyAction || null,
  }
}
