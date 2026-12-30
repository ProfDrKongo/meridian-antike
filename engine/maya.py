"""Rules specific to the Maya seat. Save the tuning together with its starting city."""
from rules.catalog import UNITS

WOODLAND = ("Forst", "Sumpf")
COVER = (*WOODLAND, "Hügel")
CAVALRY = ("Reiter", "Streitwagen")


def traits(capital):
    return dict(id="maya", version=1, capital=capital, calendarPeriod=4,
                distantAfter=6, administrationFrom=4, tropicalPopulation=3,
                tradeGoods={"Stein": "Obsidian", "Edelsteine": "Jade"})


def core(w):
    towns = [t["p"] for t in w["cities"].values() if t["c"] == "E"]
    capital = w["civs"]["E"]["traits"]["capital"]
    return capital if capital in towns else min(towns, default=None)


def extra_upkeep(w, town):
    from engine.game import distance_on
    if town["c"] != "E":
        return 0
    settings = w["civs"]["E"]["traits"]
    towns = sum(t["c"] == "E" for t in w["cities"].values())
    return int(towns >= settings["administrationFrom"]
               and distance_on(w, town["p"], core(w)) > settings["distantAfter"])


def damage_modifier(w, attacker, defender):
    attack = attacker["k"]
    bonus = int(attack == "Holkan" and w["tiles"][attacker["p"]] in COVER)
    if defender.get("k") != "Holkan":
        return bonus
    covered = w["tiles"][defender["p"]] in COVER
    if attack in CAVALRY:
        return bonus + int(not covered)
    return bonus - int(covered and UNITS[attack][3] == 1)
