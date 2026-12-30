"""Version 1: Risikoleisten, Schwellen, Erträge und Maßnahmen der Seuchenmechanik.

Reine Daten und Regeln ohne Zeit, Zufall oder Zugriff auf Spielzustände.
Die Leisten sind sprachneutral benannt; ``NAMES`` liefert die Anzeigenamen.
"""

from typing import TypedDict

KEYS = ("pest", "malaria", "cholera")
NAMES = {"pest": "Pest", "malaria": "Malaria", "cholera": "Cholera"}

# Schwellen: 39/40 Vorzeichen, 59/60 Warnung, 99/100 Krise.
SIGNS, WARNING, CRISIS = 40, 60, 100
PAUSE_AT = 80
STEP = 10
CRISIS_TURNS = 3
RECOVERY_TURNS = 3
GRACE_TURNS = 2

# Reihenfolge: Nahrung, Arbeit, Gold, Wissen. Ein laufender Krisenzug kostet
# diese Beträge, begrenzt auf den jeweiligen Stadtertrag.
LOSSES = {
    "pest": (0, 2, 1, 0),
    "malaria": (0, 2, 0, 1),
    "cholera": (3, 0, 1, 0),
}

SUMP = "Sumpf"
SUMP_SITES = 8

# Regenzeit: Runden 5-8 jedes Achterzyklus.
RAIN_CYCLE, RAIN_START = 8, 5

# Handelsnetz v1. Pro Stadt höchstens ein Beitrag je Quelle.
# Vier Regenrunden reichen auf einer ungeschützten Aue bis zur Warnung.
FLOOD_RISK = 15
TRADE_RISK = 5

# Hygiene = Basis - Abzug je Einwohner + Brunnen + Abwasserkanal, 0 bis 100.
HYGIENE_BASE, HYGIENE_LIMIT = 80, (0, 100)
HYGIENE_POP = 10
WELL, WELL_HYGIENE = "Brunnen", 25
SEWER, SEWER_HYGIENE = "Abwasserkanal", 20

# Cholera: unter 50 Hygiene +10, unter 30 insgesamt +20.
CHOLERA_WATCH, CHOLERA_CRITICAL = 50, 30

# Bauten: Arbeit, Gold-Richtwert, Technologie. Sie belegen den normalen
# Produktionsplatz; der Gold-Richtwert bleibt wie bei allen Bauten unbezahlt.
STORE, DRAIN = "Speicherhof", "Entwässerung"
PASTURE = "PASTURE"
BUILDINGS = {
    STORE: [12, 3, None],
    DRAIN: [12, 3, None],
    WELL: [10, 2, None],
    SEWER: [16, 4, None],
}
REQUIRES = {SEWER: WELL}
EFFECTS = {
    STORE: "Senkt den Weidebeitrag um 10 und schützt vor Handelspest",
    DRAIN: "Schützt die Aue, senkt den Sumpfbeitrag um 10 · −1 Nahrung je Sumpf",
    WELL: "+25 Hygiene",
    SEWER: "+20 Hygiene · benötigt Brunnen",
}
# Ausbau senkt den Auslöser um je zehn Punkte.
STORE_CUT, DRAIN_CUT = 10, 10

# Maßnahmen: höchstens eine aktive Gesundheitsmaßnahme je Stadt und Zug.
VORSORGE, NOTHILFE, WEIDE, WACHE, HELP = "vorsorge", "nothilfe", "weide", "wache", "hilfe"
MEASURES = (VORSORGE, NOTHILFE, WEIDE, WACHE)
MEASURE_NAMES = {
    VORSORGE: "Vorsorge", NOTHILFE: "Nothilfe", WEIDE: "Weide ruhen lassen",
    WACHE: "Stadtwache", HELP: "Nachbarschaftshilfe",
}
VORSORGE_COST, VORSORGE_CUT, VORSORGE_TURNS = 4, 35, 4
VORSORGE_NAMES = {
    "pest": "Speicher sichern",
    "malaria": "Schilfgürtel pflegen",
    "cholera": "Brunnen instand setzen",
}
# Nothilfe kostet einen Bauzug und lässt einen weiteren Krisenzug entfallen.
# Nachbarschaftshilfe wirkt wie Nothilfe, ohne den Bauzug zu verbrauchen.
# Die Stadtwache kostet einen Bauzug und fasst den Spion vor dem Ausbruch.
CRISIS_SHORTEN = (NOTHILFE, HELP)
WORK_PAUSE = (NOTHILFE, WACHE)
HELP_COST = 3

# Spionage "Pest einschleppen": einmal je Reich im Krieg ab Runde 15.
SPY_ROUND, SPY_COST, SPY_PEST, SPY_EMBARGO = 15, 8, 60, 5
SPY_TRIGGER = 2 * STEP

# Optionale Reichsvarianten (Identität der Reiche, je höchstens einmal alle 8 Runden pro Reich).
VARIANT_COOLDOWN = 8
NILOMETER_FOOD_COST = 4
SATRAP_HELP_COST = 1
AKADEMIE_VORSORGE_COST = 2
AKADEMIE_SCIENCE_PAUSE = 1
LEHRHAUS_NOTHILFE_COST = 1

class RealmVariant(TypedDict):
    id: str
    name: str
    building: str
    measure: str
    label: str
    detail: str
    cost: int
    resource: str


REALM_VARIANTS: dict[str, RealmVariant] = {
    "A": RealmVariant(
        id="nilometer_nothilfe",
        name="Vorräte des Tempels",
        building="Nilometer",
        measure=NOTHILFE,
        label="Nilometer · Nothilfe 4 Nahrung",
        detail="Kostet 4 gelagerte Nahrung statt des Bauzugs; der Bauauftrag läuft weiter.",
        cost=NILOMETER_FOOD_COST,
        resource="food",
    ),
    "B": RealmVariant(
        id="satrapenpalast_hilfe",
        name="Boten des Königs",
        building="Satrapenpalast",
        measure=HELP,
        label="Satrapenpalast · Hilfe 1 Gold",
        detail="Nachbarschaftshilfe kostet 1 Gold statt 3 Gold bei Annahme.",
        cost=SATRAP_HELP_COST,
        resource="gold",
    ),
    "C": RealmVariant(
        id="akademie_vorsorge",
        name="Register der Akademie",
        building="Akademie",
        measure=VORSORGE,
        label="Akademie · Vorsorge 2 Gold",
        detail="Vorsorge kostet 2 Gold statt 4 Gold; dafür entfällt in diesem Zug 1 Wissen der Akademie.",
        cost=AKADEMIE_VORSORGE_COST,
        resource="gold",
    ),
    "D": RealmVariant(
        id="lehrhaus_nothilfe",
        name="Ordnung des Lehrhauses",
        building="Lehrhaus",
        measure=NOTHILFE,
        label="Lehrhaus · Nothilfe 1 Gold",
        detail="Kostet 1 Gold statt des Bauzugs; der Bauauftrag läuft weiter (ohne Gold bleibt der Bauzug).",
        cost=LEHRHAUS_NOTHILFE_COST,
        resource="gold",
    ),
}
