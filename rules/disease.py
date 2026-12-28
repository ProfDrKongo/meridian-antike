"""Version 1: Risikoleisten, Schwellen und Erträge der Seuchenmechanik.

Reine Daten und Regeln ohne Zeit, Zufall oder Zugriff auf Spielzustände.
Die Leisten sind sprachneutral benannt; ``NAMES`` liefert die Anzeigenamen.
"""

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

# Hygiene = Basis - Abzug je Einwohner + Brunnen + Abwasserkanal, 0 bis 100.
HYGIENE_BASE, HYGIENE_LIMIT = 80, (0, 100)
HYGIENE_POP = 10
WELL, WELL_HYGIENE = "Brunnen", 25
SEWER, SEWER_HYGIENE = "Abwasserkanal", 20

# Cholera: unter 50 Hygiene +10, unter 30 insgesamt +20.
CHOLERA_WATCH, CHOLERA_CRITICAL = 50, 30
