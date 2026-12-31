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
# Imported maps may specify marble. Keep seeded generation and its RNG unchanged.
DEPOSIT_WORKS = {**CATALOG, "Marmor": ("QUARRY",)}
BUILDING_STONE = frozenset(("Stein", "Marmor"))


def extraction(deposit, terrain):
    """Choose one extraction method, preferring the deposit over bare terrain."""
    works = DEPOSIT_WORKS.get(deposit, ())
    if "MINE" in works or "QUARRY" in works:
        return works[0]
    if terrain == "Salzpfanne":
        return "QUARRY"
    if terrain in ("Hügel", "Ruinen", "Wüste") and "WORKS" not in works:
        return "MINE"
    return None


EXTRA = {"PASTURE": (1, 1, 0, 0), "ORCHARD": (1, 0, 1, 0),
         "FISHERY": (2, 0, 0, 0), "WORKS": (0, 1, 1, 0)}

# The land generator requires every CATALOG resource on land. Seed sea deposits independently.
MARINE_FOOD = {
    "Fischschwarm": ("FISHERY",),
    "Korallenriffe": ("FISHERY",),
    "Thunfisch": ("FISHERY",),
}
MARINE_LUXURY = {
    "Perlenbänke": ("PEARL_DIVER",),
    "Meersalz": ("SALT_WORKS",),
}
MARINE_CATALOG = {**MARINE_FOOD, **MARINE_LUXURY}
# Base yields on coastal water tiles with a marine deposit (food, work, gold, science).
MARINE_BASE_YIELDS = {
    "Fischschwarm": (2, 0, 0, 0),
    "Perlenbänke": (0, 0, 2, 0),
    "Korallenriffe": (1, 0, 0, 1),
    "Thunfisch": (2, 1, 0, 0),
    "Meersalz": (0, 0, 2, 0),
}
MARINE_IMPROVED_BONUS = {
    "FISHERY": (1, 0, 0, 0),
    "PEARL_DIVER": (0, 0, 1, 0),
    "SALT_WORKS": (0, 0, 1, 0),
}
MARINE_RESOURCE_LIST = tuple(MARINE_BASE_YIELDS)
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
    return w.get("resources", {}).get(str(p)) or w.get("marine_resources", {}).get(str(p))


def marine_resource(w, p):
    return w.get("marine_resources", {}).get(str(p))


def generate_marine_resources(w, density: float = 1.0):
    """Deterministically populate coastal sea tiles with marine resources."""
    from engine.naval import is_coastal_water
    rng = Random(int(w.get("seed", 19)) * 7919 + 41)
    coastal = [p for p in range(len(w["tiles"])) if is_coastal_water(w, p)]
    if not coastal:
        return {}
    rng.shuffle(coastal)
    target = min(len(coastal), max(len(MARINE_RESOURCE_LIST), round(len(coastal) * 0.24 * density)))
    chosen = coastal[:target]
    result = {}
    for idx, p in enumerate(chosen):
        if idx < len(MARINE_RESOURCE_LIST):
            name = MARINE_RESOURCE_LIST[idx]
        else:
            name = rng.choice(MARINE_RESOURCE_LIST)
        result[str(p)] = name
    return {str(p): result[str(p)] for p in sorted(int(k) for k in result)}


def marine_builds(w, p):
    name = marine_resource(w, p)
    if not name:
        return ()
    return MARINE_CATALOG.get(name, ())


def extra_builds(w, p):
    if w.get("economy_version") != 6:
        return ()
    result = [kind for kind in CATALOG.get(resource(w, p), ()) if kind in EXTRA]
    if w["tiles"][p] in ("Aue", "Hügel") and "ORCHARD" not in result:
        result.append("ORCHARD")
    return tuple(result)


def domestic(w, c, center=None):
    """Collect domestic goods on the national network or in one local district."""
    from engine.game import borders, improvement_at, improvement_entry
    from engine.naval import is_city_blockaded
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
            if name in DEPOSIT_WORKS:
                result[name] += 1
    for key in w.get("improvements", ()):
        p = int(key)
        if p in city_tiles:
            continue
        town, owner = land.get(p, (None, None))
        if owner == c and (centers is None or town in centers):
            name = resource(w, p)
            if improvement_at(w, p) in DEPOSIT_WORKS.get(name, ()):
                result[name] += 1
    # Count each deposit once, even if a fishing boat and a port both serve it.
    ports = {town["p"] for town in w["cities"].values()
             if town["c"] == c and "Hafen" in town.get("buildings", ())
             and not town.get("harbor_pillaged") and not is_city_blockaded(w, town)}
    for key, name in w.get("marine_resources", {}).items():
        p = int(key)
        local, owner = land.get(p, (None, None))
        if owner != c or (centers is not None and local not in centers) or w["tiles"][p] != "Meer":
            continue
        entry = improvement_entry(w, p)
        if isinstance(entry, dict) and entry.get("pillaged"):
            continue
        if local in ports or improvement_at(w, p) in MARINE_CATALOG.get(name, ()):
            result[name] += 1
    return dict(result)


def luxury(w, c, center=None):
    from engine.contracts import supply
    lux_keys = LUXURY.keys() | MARINE_LUXURY.keys()
    return min(3, len(lux_keys & supply(w, c, center).keys())) if w.get("economy_version") == 6 else 0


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
    food = int(bool((FOOD.keys() | MARINE_FOOD.keys()) & goods.keys()))
    gold = int(bool((LUXURY.keys() | MARINE_LUXURY.keys()) & goods.keys()) and "Markt" in buildings)
    science = int(("Archiv" in tech and "Papyrus" in goods) or
                  ("Maurer" in tech and "Kupfer" in goods and "Zinn" in goods))
    work = int(any(ore in goods and project in projects for ore, projects in (
        ("Pferde", ("Reiter", "Streitwagen", "Königsbote")),
        ("Holz", ("Katapult", "Schütze", "Kornspeicher")),
        ("Stein", ("Stadtmauer", "Aquädukt", "Lehrhaus")),
        ("Marmor", ("Stadtmauer", "Aquädukt", "Lehrhaus")),
        ("Eisen", ("Wache", "Unsterbliche", "Makkabäer")),
        ("Kupfer", ("Schleuderer", "Armbrustschütze", "Wache")),
        ("Zinn", ("Streitwagen", "Katapult", "Wache")),
    )))
    local = [(p, improvement_at(w, p)) for p, (center, _) in borders(w).items() if center == town["p"]]
    if c == "A":
        food += int(any(k == "IRRIGATION" for _, k in local))
        science += int("Papyrus" in goods and "Nilometer" in buildings)
        work += int(bool(BUILDING_STONE.intersection(goods)) and project in WONDERS)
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
    health = int(bool((FOOD.keys() | MARINE_FOOD.keys()) & local.keys())) + int("Aquädukt" in town.get("buildings", ()))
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
    # Worked deposits are already known locally, including pre-research mines.
    from engine.game import improvement_at
    reveal = {"Eisen": "eisenverarbeitung", "Pferde": "rad"} if w.get("research_version") else {}
    known = w["civs"][c]["tech"]
    centers = {town["p"] for town in w["cities"].values()}
    deposits = {}
    for p in sorted(visible):
        good = resource(w, p)
        if not good:
            continue
        if good in reveal and reveal[good] not in known and p not in centers:
            if improvement_at(w, p) not in DEPOSIT_WORKS[good]:
                continue
        deposits[p] = good
    marine_deposits = {p: marine_resource(w, p) for p in sorted(visible) if marine_resource(w, p)}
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
    return dict(resources=deposits, marineResources=marine_deposits,
                resourceWorks={**DEPOSIT_WORKS, **MARINE_CATALOG}, supply=supply(w, c), roads=roads,
                luxury=luxury(w, c), buildPreview=previews, tileYields=yields,
                citySupply={k: city_supply(w, town) for k, town in owned(w, c, "cities").items()},
                contracts=[d for d in deals if c in (d["seller"], d["buyer"])])
