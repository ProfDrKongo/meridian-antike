"""Reichsspezifische Werte. Die Engine wertet keine Persona-Gewichte aus."""
from rules.catalog import UNITS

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
    return {k:costs(c,k) for k in UNITS}

def city_hp(c):
    return {"A":14,"B":10,"C":12}[c]
