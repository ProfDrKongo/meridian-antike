"""Reichsspezifische Werte. Die Engine wertet keine Persona-Gewichte aus."""
from rules.catalog import TECH, UNITS

SPECIAL = {
    "A": dict(tech="Wagenbau", unit="Streitwagen", building="Nilometer",
              effect="+2 Arbeit mit Aue im Stadtgebiet"),
    "B": dict(tech="Reichsstraße", unit="Unsterbliche", building="Satrapenpalast",
              effect="+2 Gold pro Runde"),
    "C": dict(tech="Mechanik", unit="Armbrustschütze", building="Akademie",
              effect="+1 Wissen pro Runde"),
}

# work, gold, required tech
BUILDINGS = {
    "Nilometer": [12,4,"Wagenbau"],
    "Satrapenpalast": [12,4,"Reichsstraße"],
    "Akademie": [12,4,"Mechanik"],
}

def costs(c,k):
    work,gold,*rest = UNITS[k]
    if c=="A" and k=="Schütze":
        gold+=1
    if c=="B" and k=="Siedler":
        work-=6
        gold+=1
    if c=="C":
        work+={"Schütze":-3,"Siedler":3}.get(k,0)
    return [work,gold,*rest]

def catalog(c):
    foreign_units = {special["unit"] for side,special in SPECIAL.items() if side!=c}
    return {k:costs(c,k) for k in UNITS if k not in foreign_units}

def tech_catalog(c):
    foreign_tech = {special["tech"] for side,special in SPECIAL.items() if side!=c}
    return {k:tech for k,tech in TECH.items() if k not in foreign_tech}

def city_hp(c):
    return {"A":14,"B":10,"C":12}[c]
