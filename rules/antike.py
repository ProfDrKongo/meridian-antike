"""Reichsspezifische Werte. Die Engine wertet keine Persona-Gewichte aus."""
from typing import NotRequired, TypedDict

from rules.catalog import LEGACY_TECH, TECH, UNITS

class RealmSpecial(TypedDict):
    tech: str
    unit: str
    units: list[str]
    building: str
    buildings: NotRequired[list[str]]
    effect: str


SPECIAL: dict[str, RealmSpecial] = {
    "A": RealmSpecial(tech="Wagenbau", unit="Streitwagen", units=["Streitwagen", "Nil-Bote"],
              building="Nilometer",
              effect="+2 Arbeit & +1 Wissen mit Aue oder Fluss im Stadtgebiet"),
    "B": RealmSpecial(tech="Reichsstraße", unit="Unsterbliche", units=["Unsterbliche", "Königsbote"],
              building="Satrapenpalast",
              effect="+2 Gold pro Runde"),
    "C": RealmSpecial(tech="Mechanik", unit="Armbrustschütze", units=["Armbrustschütze", "Han-Pionier"],
              building="Akademie",
              effect="+1 Wissen pro Runde"),
    "D": RealmSpecial(tech="Schriftrollen", unit="Schleuderer", units=["Schleuderer", "Makkabäer"],
              building="Lehrhaus",
              effect="+1 Wissen & +1 Gold (+1 Arbeit mit Hügel oder Gebirge im Stadtgebiet)"),
    "E": RealmSpecial(tech="Kalenderkunde", unit="Holkan", units=["Holkan"],
              building="Observatorium", buildings=["Observatorium", "Stufenpyramide"],
              effect="+2 Wissen je Runde, jede vierte Runde zusätzlich +1 Nahrung"),
}

# Einzige Quelle der Reichs-IDs: SPECIAL, Engine-Startaufstellung und API-Prüfung.
CIV_IDS = tuple(SPECIAL)
CLASSIC_CIV_IDS = tuple(c for c in CIV_IDS if c != "E")


def unique_buildings_for(c):
    special = SPECIAL[c]
    return {name: BUILDINGS[name] for name in special.get("buildings", [special["building"]])}


# work, gold, required tech
BASIC_BUILDINGS = {
    "Kornspeicher": [10, 3, None],
    "Bibliothek": [14, 4, "Archiv"],
    "Markt": [14, 4, "Gilde"],
    "Kaserne": [12, 3, None],
    "Hafen": [12, 3, None],
    "Stadtmauer": [14, 4, "Maurer"],
    "Aquädukt": [16, 5, "Maurer"],
}

UNIQUE_BUILDINGS = {
    "Nilometer": [12, 4, "Wagenbau"],
    "Satrapenpalast": [12, 4, "Reichsstraße"],
    "Akademie": [12, 4, "Mechanik"],
    "Observatorium": [18, 4, "Kalenderkunde"],
    "Stufenpyramide": [24, 5, "Maurer"],
    "Lehrhaus": [12, 4, "Schriftrollen"],
}

BUILDINGS = {**BASIC_BUILDINGS, **UNIQUE_BUILDINGS}

BUILDING_EFFECTS = {
    "Kornspeicher": "+2 Nahrung/R · trockene Vorratssilos für rascheres Wachstum",
    "Bibliothek": "+2 Wissen/R · Schriftrollenbestand für das Reich",
    "Markt": "+2 Gold/R · Handelsplatz für städtische Zölle",
    "Kaserne": "Neue Einheiten starten mit +2 max LP",
    "Hafen": "Küste oder Flussmündung · +3 Arbeit beim Schiffsbau, +2 Gold/R Seehandel, +2 LP Schiffsreparatur",
    "Stadtmauer": "+6 max Stadt-LP & +2 Verteidigung",
    "Aquädukt": "+3 Nahrung/R · Frischwasserzuleitung per Steinbogen",
    "Nilometer": "+2 Arbeit & +1 Wissen mit Aue/Fluss · schaltet Nilometer-Nothilfe (4 Nahrung, ohne Baupause) frei",
    "Satrapenpalast": "+2 Gold/R · vergünstigt Nachbarschaftshilfe (1 statt 3 Gold)",
    "Akademie": "+1 Wissen/R · vergünstigt Seuchen-Vorsorge (2 statt 4 Gold)",
    "Observatorium": SPECIAL["E"]["effect"],
    "Stufenpyramide": "+3 Kultur/R und +1 Prestige · 2 Gold Unterhalt/R",
    "Lehrhaus": "+1 Wissen & +1 Gold (+1 Arbeit mit Hügel/Gebirge) · schaltet Lehrhaus-Nothilfe (1 Gold, ohne Baupause) frei",
}

UNIT_EFFECTS = {
    "Wache": "Linieninfanterie für Stadtverteidigung und Nahkampf (8 LP, RW 1)",
    "Bote": "Aufklärer mit weiter Sicht für frühe Erkundung (RW 1)",
    "Siedler": "Zivilist zur Gründung neuer Städte außerhalb fremder Grenzen",
    "Bauarbeiter": "Zivilist für Höfe, Bergwerke, Bewässerung, Straßen und Rodung",
    "Schütze": "Bogen-Fernkämpfer mit sicherer Distanzwirkung (RW 2)",
    "Reiter": "Berittene Kavallerie für Flanken und rasche Vorstöße (2 Bewegung)",
    "Katapult": "Belagerungsgerät (+2 Schaden gegen Städte, RW 2)",
    "Streitwagen": "Ägyptens schneller Kriegswagen (2 Bewegung auf Aue/Wüste)",
    "Nil-Bote": "Ägyptens Fluss- und Küstenboot · 1 Slot, Sichtweite 4 (+1 auf Fluss und Küste), Bewegung 2",
    "Unsterbliche": "Persiens schwere Garde (+1 LP Regeneration pro Runde)",
    "Königsbote": "Persiens Kurier (2 Bewegung, 3 auf Straßen)",
    "Armbrustschütze": "Chinas Repetierarmbrust (+1 Angriffsschaden, RW 2)",
    "Han-Pionier": "Chinas Pioniertrupp (2 Bewegung, Bau+Zug bis Radius 2 um eigene Städte)",
    "Schleuderer": "Israels Fernkämpfer (RW 2, mobil auf Hügel/Wüste, +1 Schaden von/auf Hügel)",
    "Holkan": "Speerträger mit 9 LP · +1 Angriff in Wald, Sumpf und Hügelland, anfällig für Reiter auf offenem Boden",
    "Makkabäer": "Israels Hochlandkämpfer (9 LP, +1 Schaden im eigenen Gebiet oder auf Hügeln)",
    "Flussbarke": "Küstentransporter (1 Fracht-Slot, nicht hochseetauglich, 3 Sichtweite, erschließt Meeresressourcen)",
    "Galeere": "Leichtes Küsten-Kampfschiff (1 Slot, +2 Rammschaden gegen leichte Schiffe, nicht hochseetauglich)",
    "Großtransporter": "3 Fracht-Slots für Siedler und Truppen · Optik und Gilde schützen vor Sturmschäden",
    "Kriegsgaleone": "Hochsee-Linienschiff (1 Slot, RW 2 Küstenbombardement, Hafenblockade, 12 LP)",
}

# work, gold, required tech (globally unique per game)
WONDERS = {
    "Große Pyramiden": [105, 10, "Maurer"],
    "Große Bibliothek": [95, 10, "Archiv"],
    "Hängende Gärten": [90, 10, "Maurer"],
    "Apadana von Persepolis": [95, 12, "Gilde"],
    "Terrakotta-Armee": [110, 12, "Bogen"],
    "Große Mauer": [100, 10, "Maurer"],
    "Großer Leuchtturm": [85, 10, "Optik"],
    "Seidenstraßen-Tor": [95, 12, "Gilde"],
}

WONDER_EFFECTS = {
    "Große Pyramiden": "+2 Nahrung & +1 Arbeit in allen eigenen Städten",
    "Große Bibliothek": "+3 Wissen pro Runde im gesamten Reich",
    "Hängende Gärten": "+2 Nahrung in allen Städten & +1 Heilung je Runde",
    "Apadana von Persepolis": "+4 Gold/R & +1 Beziehung zu bekannten Reichen",
    "Terrakotta-Armee": "+1 Kampfschaden für alle eigenen Einheiten",
    "Große Mauer": "+4 max Stadt-LP & +2 Verteidigung in allen Städten",
    "Großer Leuchtturm": "+1 Gold global, +2 Gold in Küstenstädten & +1 Bewegung für Boten/Reiter",
    "Seidenstraßen-Tor": "+2 Gold pro eigener Stadt",
}

def unique_units_for(c):
    return list(SPECIAL.get(c, {}).get("units", ()))

def foreign_unique_units(c):
    return {
        unit
        for side, special in SPECIAL.items()
        if side != c
        for unit in special.get("units", (special["unit"],))
    }

def costs(c,k):
    work,gold,*rest = UNITS[k]
    if c=="A" and k=="Schütze":
        gold+=1
    if c=="A" and k=="Flussbarke":
        # Ägypten: Küsten-/Nil-Affinität — früherer Zugang zu Küstentransport
        rest[-1] = None
    if c=="B" and k=="Siedler":
        work-=2
        gold+=1
    if c=="C":
        work+={"Schütze":-3,"Siedler":3}.get(k,0)
    if c=="D":
        if k=="Wache":
            work-=1
        elif k=="Siedler":
            work+=2
            gold+=1
        elif k=="Reiter":
            gold+=1
    return [work,gold,*rest]

def catalog(c):
    foreign = foreign_unique_units(c)
    return {k:costs(c,k) for k in UNITS if k not in foreign and k != "Trireme"}

# Bauaufträge (Einheiten, Gebäude, Weltwunder) kosten ausschließlich Arbeit der Stadt.
# Die Gold-Spalte der Kostentabellen bleibt als Balance-Richtwert und Reichsprofil
# erhalten, wird aber beim Starten oder Fortführen eines Bauauftrags nicht mehr
# abgezogen. Gold bezahlt nur noch laufenden Unterhalt, Handel/Diplomatie und das
# optionale Beschleunigen (Rush-Buy).

def build_work(c, k):
    """Arbeitskosten eines Bauauftrags (Weltwunder, Gebäude oder Einheit)."""
    from rules.high_cultures import BUILDINGS as additions, WONDERS as monuments
    from rules.disease import BUILDINGS as health
    if k in additions or k in monuments:
        return (additions.get(k) or monuments[k])[0]
    if k in WONDERS:
        return WONDERS[k][0]
    if k in BUILDINGS:
        return BUILDINGS[k][0]
    if k in health:
        return health[k][0]
    return costs(c, k)[0]

def rush_gold(remaining):
    """Goldpreis zum sofortigen Fertigstellen: 1 Gold je angefangene 2 Restarbeit."""
    remaining = max(0, int(remaining))
    return (remaining + 1) // 2

def tech_catalog(c, world=None):
    tree = TECH if world is None or world.get("research_version") else LEGACY_TECH
    foreign_tech = {special["tech"] for side,special in SPECIAL.items() if side!=c}
    return {k:tech for k,tech in tree.items() if k not in foreign_tech}

TRADE_COOLDOWN = 4

CITY_NAMES = {
    "A": ["Memphis", "Theben", "Alexandria", "Heliopolis", "Abydos", "Syene", "Bubastis"],
    "B": ["Susa", "Persepolis", "Ekbatana", "Pasargadae", "Baktra", "Sardes", "Tarsos"],
    "C": ["Chang’an", "Luoyang", "Linzi", "Handan", "Chengdu", "Nanyang", "Panyu"],
    "E": ["Palenque", "Tikal", "Calakmul", "Copán", "Yaxchilán", "Uxmal", "Cobá", "Quiriguá"],
    "D": ["Jerusalem", "Samaria", "Hebron", "Sichem", "Beerscheba", "Jericho", "Megiddo", "Lachisch", "Hazor", "Silo"],
}

def city_hp(c):
    return {"A":14,"B":10,"C":12,"D":13,"E":11}[c]

def next_city_name(c, existing):
    for name in CITY_NAMES[c]:
        if name not in existing:
            return name
    return f"{CITY_NAMES[c][0]} {len(existing)+1}"
