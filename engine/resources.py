"""Version 6: deposits, renewable access and city supply. No mutation during queries."""
from collections import Counter
from random import Random

from engine import network

FOOD = {
    "Weizen": ("FARM", "IRRIGATION"), "Gerste": ("FARM", "IRRIGATION"),
    "Rinder": ("PASTURE",), "Schafe": ("PASTURE",),
    "Fische": ("FISHERY",), "Datteln": ("ORCHARD",),
}
STRATEGIC = {
    "Kupfer": ("MINE",), "Zinn": ("MINE",), "Eisen": ("MINE",),
    "Pferde": ("PASTURE",), "Holz": ("LUMBER_CAMP",), "Stein": ("QUARRY",),
}
LUXURY = {
    "Salz": ("QUARRY", "TRADING_POST"), "Gold": ("MINE",),
    "Weihrauch": ("WORKS", "TRADING_POST"), "Edelsteine": ("MINE",),
    "Seide": ("WORKS",), "Papyrus": ("WORKS",), "Zedernholz": ("LUMBER_CAMP",),
}
CATALOG = {**FOOD, **STRATEGIC, **LUXURY}
EXTRA = {"PASTURE": (1, 1, 0, 0), "ORCHARD": (1, 0, 1, 0),
         "FISHERY": (2, 0, 0, 0), "WORKS": (0, 1, 1, 0)}
HABITAT = {
    "Aue": ("Weizen", "Gerste", "Rinder", "Pferde", "Schafe", "Seide"),
    "Forst": ("Holz", "Zedernholz", "Seide"),
    "Hügel": ("Stein", "Eisen", "Kupfer", "Zinn", "Edelsteine", "Schafe", "Gold"),
    "Wüste": ("Weihrauch", "Datteln", "Stein", "Gold", "Edelsteine"),
    "Fluss": ("Fische", "Papyrus", "Datteln", "Weizen"),
    "Salzpfanne": ("Salz",),
}


def generate(w, starts, budget):
    from engine.game import neighbors
    rng = Random(w["seed"] * 65537 + 6)
    result = {}
    reserved = set(starts)
    for center in starts:
        ring = list(neighbors(w, center))
        reserved.update(ring)
        for p in ring:
            terrain = w["tiles"][p]
            if terrain == "Aue" and p not in w.get("ruins", ()):
                result[p] = rng.choice(("Gerste", "Weizen"))
            elif terrain in ("Forst", "Salzpfanne"):
                result[p] = HABITAT[terrain][0]
    # Place scarce habitats first, then scatter additional deposits.
    pool = {p: HABITAT[t] for p, t in enumerate(w["tiles"]) if p not in reserved and t in HABITAT}
    candidates = {name: [p for p, names in pool.items() if name in names] for name in CATALOG}
    for name in sorted(CATALOG, key=lambda n: len(candidates[n])):
        free = [p for p in candidates[name] if p not in result]
        if free:
            result[rng.choice(free)] = name
        elif name not in result.values():
            return None
    # Include the opening deposits in each quota. Fill the more restricted
    # strategic habitats first, drawing from each available site at most once.
    for category in (STRATEGIC, FOOD, LUXURY):
        needed = budget - sum(name in category for name in result.values())
        sites = [p for p, names in pool.items() if p not in result
                 and any(name in category for name in names)]
        if len(sites) < needed:
            return None
        for p in rng.sample(sites, needed):
            result[p] = rng.choice([name for name in pool[p] if name in category])
    return {str(p): result[p] for p in sorted(result)}


def resource(w, p):
    return w.get("resources", {}).get(str(p))


def extra_builds(w, p):
    if w.get("economy_version") != 6:
        return ()
    result = [kind for kind in CATALOG.get(resource(w, p), ()) if kind in EXTRA]
    if w["tiles"][p] in ("Aue", "Hügel") and "ORCHARD" not in result:
        result.append("ORCHARD")
    return tuple(result)


def domestic(w, c, center=None):
    """Collect domestic goods on the national network or in one local district."""
    from engine.game import borders, improvement_at
    if w.get("economy_version") != 6:
        return {}
    if center is not None:
        centers = {center}
    elif w.get("network_version") == 1:
        centers = {w["cities"][key]["p"] for key in network.home_network(w, c)}
    else:
        centers = None  # pre-network games share goods across all cities
    land = borders(w)
    result = Counter()
    city_tiles = set()
    for town in w.get("cities", {}).values():
        p = town["p"]
        city_tiles.add(p)
        if town["c"] == c and (centers is None or p in centers):
            name = resource(w, p)
            if name in CATALOG:
                result[name] += 1
    for key in w.get("improvements", ()):
        p = int(key)
        if p in city_tiles:
            continue
        town, owner = land.get(p, (None, None))
        if owner == c and (centers is None or town in centers):
            name = resource(w, p)
            if improvement_at(w, p) in CATALOG.get(name, ()):
                result[name] += 1
    return dict(result)


def luxury(w, c, center=None):
    from engine.contracts import supply
    return min(3, len(LUXURY.keys() & supply(w, c, center).keys())) if w.get("economy_version") == 6 else 0


def bonus(w, town):
    """Reusable supply, not a stockpile. One output bonus per category and city."""
    from engine.contracts import supply
    from engine.game import borders, improvement_at, road_at
    from rules.antike import WONDERS
    c = town["c"]
    goods = supply(w, c, town["p"])
    tech = w["civs"][c]["tech"]
    project = town.get("build")
    buildings = town.get("buildings", ())
    food = int(bool(FOOD.keys() & goods.keys()))
    gold = int(bool(LUXURY.keys() & goods.keys()) and "Markt" in buildings)
    science = int(("Archiv" in tech and "Papyrus" in goods) or
                  ("Maurer" in tech and "Kupfer" in goods and "Zinn" in goods))
    work = int(any(ore in goods and project in projects for ore, projects in (
        ("Pferde", ("Reiter", "Streitwagen", "Königsbote")),
        ("Holz", ("Katapult", "Schütze", "Kornspeicher")),
        ("Stein", ("Stadtmauer", "Aquädukt", "Lehrhaus")),
        ("Eisen", ("Wache", "Unsterbliche", "Makkabäer")),
        ("Kupfer", ("Schleuderer", "Armbrustschütze", "Wache")),
        ("Zinn", ("Streitwagen", "Katapult", "Wache")),
    )))
    local = [(p, improvement_at(w, p)) for p, (center, _) in borders(w).items() if center == town["p"]]
    if c == "A":
        food += int(any(k == "IRRIGATION" for _, k in local))
        science += int("Papyrus" in goods and "Nilometer" in buildings)
        work += int("Stein" in goods and project in WONDERS)
    elif c == "B":
        if w.get("network_version") == 1:
            linked = any(str(town["p"]) in (route["from"], route["to"])
                         for route in network.connections(w, c))
        else:
            linked = any(road_at(w, p) for p, _ in local)
        gold += int(linked and ("Pferde" in goods or "Satrapenpalast" in buildings))
    elif c == "C":
        work += int(any(k == "WORKS" for _, k in local))
        gold += int("Seide" in goods and "Akademie" in buildings)
    elif c == "D":
        food += int(any(k == "ORCHARD" or (k == "FARM" and w["tiles"][p] == "Hügel") for p, k in local))
        gold += int("Stein" in goods and "Lehrhaus" in buildings)
    return [food, work, gold, science]


def city_supply(w, town):
    from engine.game import borders, income
    local = domestic(w, town["c"], town["p"])
    food = income(w, town)[0]
    terrain = Counter(w["tiles"][p] for p, (center, _) in borders(w).items() if center == town["p"])
    health = int(bool(FOOD.keys() & local.keys())) + int("Aquädukt" in town.get("buildings", ()))
    if w.get("culture_version") == 7:
        from engine.culture import effects
        health += effects(w, town)["health"]
    return dict(resources=sorted(local), terrain=dict(terrain), food=food, health=health,
                bonus=bonus(w, town))


def view(w, c, visible):
    from engine.game import legal, tile_yields, owned, apply
    from engine.contracts import supply
    from copy import deepcopy
    if w.get("economy_version") != 6:
        return {}
    deposits = {p: resource(w, p) for p in sorted(visible) if resource(w, p)}
    roads = {int(p): entry for p, entry in w.get("roads", {}).items() if int(p) in visible}
    # Do not expose a road just beyond sight through a neighbor's yield.
    observed = dict(w, roads={str(p): entry for p, entry in roads.items()},
                    improvements={int(p): imp for p, imp in w["improvements"].items()
                                  if int(p) in visible})
    yields = {p: tile_yields(observed, p) for p in sorted(visible)}
    previews = {}
    for action in legal(w, c):
        if action["type"] == "BUILD":
            unit = action["unit"]
            preview = deepcopy(observed)
            apply(preview, c, action)
            previews.setdefault(unit, {})[action["improvement"]] = tile_yields(preview, w["units"][unit]["p"])
    deals = w.get("contracts", [])
    if w.get("network_version") == 1:
        deals = [d for d in deals if network.connected(w, d["seller"], d["buyer"])]
    return dict(resources=deposits, resourceWorks=CATALOG, supply=supply(w, c), roads=roads,
                luxury=luxury(w, c), buildPreview=previews, tileYields=yields,
                citySupply={k: city_supply(w, town) for k, town in owned(w, c, "cities").items()},
                contracts=[d for d in deals if c in (d["seller"], d["buyer"])])
