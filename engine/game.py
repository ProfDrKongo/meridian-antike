from engine import outcomes, maya, resources, contracts, culture as civic, disease as sickness, naval
from rules.maps import MAP_SIZES
from rules.antike import (
    BASIC_BUILDINGS, BUILDINGS, CIV_IDS, CLASSIC_CIV_IDS, SPECIAL, TRADE_COOLDOWN, WONDERS,
    unique_buildings_for, build_work, catalog, costs, city_hp, next_city_name, rush_gold, tech_catalog,
)
import json
from collections import Counter
from functools import lru_cache
from copy import deepcopy
from pathlib import Path
from random import Random
from typing import Any, TypedDict
from difficulty import CONFIG_SHA256, DEFAULT_LEVEL, DEFAULT_RULES, get_level_config, make_civ_rules
from rules.catalog import DELTA_BONUS, RUIN_YIELD, YIELDS, UNITS, TECH, END, N, LAND_TERRAINS, IMPASSABLE, IMPROVEMENTS, WATER_TERRAINS, canonical_terrain, is_water_unit

CELLS = range(N*N)
MAX_HP = 8
BASE_HEAL = 1
UPKEEP = {
    "Wache": 1, "Bote": 0, "Siedler": 0, "Bauarbeiter": 0, "Han-Pionier": 0,
    "Flussbarke": 0, "Galeere": 1, "Großtransporter": 1, "Kriegsgaleone": 2,
}
OVERSEAS_FREE_RADIUS = 2
DIPLOMACY_ACTION_TYPES = frozenset({
    *contracts.ACTIONS, "DIPLOMACY", "GREET", "GIFT", "OPEN_BORDERS", "TRADE_PACT",
    "MAKE_PEACE", "DECLARE_WAR", "FLATTER", "INSULT",
})
ECONOMY_POLICIES = {
    "BALANCED": "Ausgewogen",
    "MERCANTILISM": "Merkantilismus",
    "WAR_ECONOMY": "Kriegswirtschaft",
}
CIVILIAN_UNITS = frozenset({
    "Bote", "Siedler", "Bauarbeiter", "Nil-Bote", "Königsbote", "Han-Pionier", "Flussbarke",
})

def distance(a,b):
    return abs(a%N-b%N)+abs(a//N-b//N)

def nearby(p,r):
    return [q for q in CELLS if distance(p,q)<=r]

def distance_on(w, a, b):
    grid = w.get("grid")
    if not grid or grid["layout"] != "odd-r":
        return distance(a, b)
    ar, ac = divmod(a, grid["width"])
    br, bc = divmod(b, grid["width"])
    # Subtract half the row number to convert offset columns to axial columns.
    dq = (ac - ar // 2) - (bc - br // 2)
    dr = ar - br
    return max(abs(dq), abs(dr), abs(dq + dr))

def neighbors(w, p):
    grid = w.get("grid")
    if not grid or grid["layout"] != "odd-r":
        return [q for q in nearby(p, 1) if p != q]
    return list(_hex_disk(grid["width"], grid["height"], p, 1, False))


@lru_cache(maxsize=16384)
def _hex_disk(width, height, p, radius, include_center=True):
    """Immutable geometry only. Enumerate clipped axial rows in cell order."""
    row, col = divmod(p, width)
    cells = []
    axial = col - row // 2
    for r in range(max(0, row-radius), min(height, row+radius+1)):
        dr = r - row
        center = axial + r // 2
        left = max(0, center + max(-radius, -radius-dr))
        right = min(width-1, center + min(radius, radius-dr))
        cells.extend(range(r*width + left, r*width + right + 1))
    if not include_center:
        cells.remove(p)
    return tuple(cells)


def nearby_on(w, p, radius):
    grid = w.get("grid")
    if grid and grid["layout"] == "odd-r":
        return list(_hex_disk(grid["width"], grid["height"], p, radius))
    if radius == 1:
        return sorted([p, *neighbors(w, p)])
    return [q for q in range(len(w["tiles"])) if distance_on(w, p, q) <= radius]

def unit_hp(kind):
    if kind in ("Bauarbeiter", "Han-Pionier"):
        return 6
    if kind in ("Holkan", "Makkabäer"):
        return 9
    if kind == "Unsterbliche":
        return 10
    if is_water_unit(kind):
        return int(naval.ship_spec(kind).get("hp", MAX_HP))
    return MAX_HP

def unit_max_hp(unit):
    """Bonuses are fixed at recruitment, including after a change of city owner."""
    return unit_hp(unit["k"]) + unit.get("bonus_hp", 0)


def has_wonder(w, c, name):
    return w.get("wonders_built", {}).get(name, {}).get("civ") == c


def is_wonder_item(w, name):
    return bool(name and (name in WONDERS or (civic.enabled(w) and name in civic.WONDERS)))

def city_max_hp(w, town):
    limit = city_hp(town["c"])
    if "Stadtmauer" in town.get("buildings", ()):
        limit += 6
    if has_wonder(w, town["c"], "Große Mauer"):
        limit += 4
    return limit + (civic.defense(town) if civic.enabled(w) else 0)

def spawn(w,c,p,k,bonus_hp=0):
    if is_water_unit(k) and not unit_can_enter(w, c, k, p):
        raise ValueError("Schiffe benötigen befahrbares Wasser oder einen eigenen/verbündeten Hafen.")
    w["civs"][c]["serial"] += 1
    unit: dict[str, Any] = dict(c=c,p=p,k=k,hp=unit_hp(k)+bonus_hp,used=False,fortified=False)
    if is_water_unit(k) and naval.ship_capacity(w, c, k) > 0:
        unit["cargo_ids"] = []
    if bonus_hp:
        unit["bonus_hp"] = bonus_hp
    w["units"][c+str(w["civs"][c]["serial"])] = unit

def spawn_barbarian(w,p,k="Wache"):
    w["barb_serial"] = w.get("barb_serial", 0) + 1
    w["units"]["X" + str(w["barb_serial"])] = dict(
        c="X",p=p,k=k,hp=unit_hp(k),used=False,fortified=False
    )

def city(w,c,p):
    used = {t.get("name") for t in w["cities"].values() if t.get("name")}
    w["cities"][str(p)] = dict(c=c,p=p,name=next_city_name(c,used),hp=city_hp(c),
                               pop=1,food=0,work=0,build=None,buildings=[],wonders=[])
    if sickness.enabled(w):
        w["cities"][str(p)]["disease"] = sickness.initial()

def remember(w, c):
    if c in w["civs"]:
        w["civs"][c]["explored"] = sorted(set(w["civs"][c].get("explored", ())) | sight(w, c))

def production_cost(c,k):
    """Work requirement plus legacy gold reference of a build order.

    Only the work element is charged; starting or continuing an order never
    deducts gold. The second element stays as balance reference for callers
    that display the rules tables."""
    if k in civic.WONDERS:
        return civic.WONDERS[k][:2]
    if k in civic.BUILDINGS:
        return civic.BUILDINGS[k][:2]
    if k in WONDERS:
        return WONDERS[k][:2]
    if k in BUILDINGS:
        return BUILDINGS[k][:2]
    if k in sickness.BUILDINGS:
        return sickness.BUILDINGS[k][:2]
    return costs(c,k)[:2]

def build_cost(w, c, k):
    """Arbeitskosten eines Bauauftrags in dieser Partie.

    Gesundheitsbauten gelten nur mit Seuchen; ohne Kulturspiel kostet der
    Brunnen dort 10 Arbeit statt der 12 des Kulturprojekts.
    """
    if (sickness.enabled(w) and not civic.enabled(w) and k in sickness.BUILDINGS
            and k not in BUILDINGS and k not in WONDERS):
        return sickness.BUILDINGS[k][0]
    return production_cost(c, k)[0]

def city_work_remaining(w, c, town):
    """Missing work on a city's active build order (0 without an order)."""
    item = town.get("build")
    if not item:
        return 0
    return max(0, build_cost(w, c, item) - town.get("work", 0))

def initial_world(seed, tiles) -> dict[str, Any]:
    return dict(seed=seed,tiles=tiles,round=1,active="A",combat_version=2,research_version=2,
             units={},cities={},civs={},improvements={},wars=[],offers=[],trades={},winner=None,
             rules=deepcopy(DEFAULT_RULES),barb_serial=0,war_peace={},
             diplomacy={},diplomacy_queue=[],diplomacy_event_serial=0,wonders_built={},
             economy_events={})


def _set_difficulty(w, difficulty, human_player, level_config, civ_models=None):
    if human_player in w["civs"]:
        order = sorted(w["civs"])
        first = order.index(human_player)
        w["turn_order"] = order[first:] + order[:first]
        w["active"] = human_player
    w["difficulty"] = difficulty
    w["civ_rules"] = make_civ_rules(difficulty, w["civs"], human_player)
    if civ_models is None:
        w["civ_models"] = {}
    elif not isinstance(civ_models, dict):
        raise ValueError("civ_models must be a mapping of civilization IDs to model names")
    else:
        unknown_civs = [civ for civ in civ_models if civ not in w["civs"]]
        if unknown_civs:
            raise ValueError(f"unknown civilizations in civ_models: {unknown_civs!r}")
        if any(not isinstance(model, str) or not model.strip()
               for model in civ_models.values()):
            raise ValueError("civ_models values must be non-empty model names")
        w["civ_models"] = deepcopy(civ_models)
    w["difficulty_snapshot"] = {
        "schema_version": 1,
        "level": difficulty,
        "config_sha256": CONFIG_SHA256,
        "civ_rules": deepcopy(w["civ_rules"]),
        "pacing": deepcopy(level_config["pacing"]),
    }

def place_civilization(w, c, p, scout=None):
    w["civs"][c] = dict(serial=0,gold=10,science=0,tech=[],goal=None,known=[],
                        lastActions=[],explored=[],economy_policy="BALANCED",
                        economy_policy_changed_round=0,
                        deficit_streak=0, deficit_rounds=0, bankruptcy_level=0,
                        last_bankruptcy_action="", economy_notice="")
    w.setdefault("economy_events", {})[c] = dict(trade=0, loot=0)
    if c == "E":
        w["civs"][c]["traits"] = maya.traits(p)
    city(w,c,p)
    spawn(w,c,p,"Wache")
    occupied = {u["p"] for u in w["units"].values()}
    nbrs = neighbors(w, p)
    if scout is None or scout not in range(len(w["tiles"])) or not passable(w, scout) or scout in occupied:
        scout = next((q for q in sorted(nbrs) if q not in occupied and passable(w, q)), p)
    spawn(w,c,scout,"Bote")
    # Prefer the opposite side of the opening ring, without consuming RNG.
    occupied = {u["p"] for u in w["units"].values()}
    field = next((q for q in sorted(nbrs, key=lambda q: q != p - 1)
                  if q not in occupied and passable(w, q)), p)
    spawn(w,c,field,"Bauarbeiter")

def start_ring(w, rng, terrain, center, cells):
    # The second floodplain carries a site instead of a second grain deposit.
    ring = ["Aue", "Forst", "Salzpfanne", None] + ["Wüste"] * (len(cells) - 4)
    rng.shuffle(ring)
    terrain[center] = "Aue"
    for q, kind in zip(cells, ring):
        if kind is None:
            w["ruins"].append(q)
            kind = "Aue"
        terrain[q] = kind


def _set_max_rounds(w, max_rounds):
    if max_rounds is None:
        return
    if not isinstance(max_rounds, int) or isinstance(max_rounds, bool) or max_rounds < 1:
        raise ValueError("max_rounds muss eine positive Ganzzahl sein")
    w["max_rounds"] = max_rounds


def new(seed,starts=(10,16,67),difficulty=DEFAULT_LEVEL,human_player: str | None = "A",civ_models=None, *, max_rounds: int | None = None):
    level_config = get_level_config(difficulty)
    rng = Random(seed)
    w = initial_world(seed, rng.choices(LAND_TERRAINS,k=N*N))
    # Same starting yields. Keep the rest of the map seed-dependent.
    w["ruins"] = []
    for p in starts:
        start_ring(w, rng, w["tiles"], p, [p-N, p-1, p+1, p+N])
    civ_ids = CIV_IDS[:len(starts)]
    for c,p in zip(civ_ids,starts):
        place_civilization(w, c, p, p + 1)
    for c in civ_ids:
        remember(w, c)
    _set_difficulty(w, difficulty, human_player, level_config, civ_models)
    _set_max_rounds(w, max_rounds)
    ensure_diplomacy(w)
    return w

def hex_map(w, rng, starts):
    width, height = w["grid"]["width"], w["grid"]["height"]
    cells = range(width * height)
    terrain = rng.choices(LAND_TERRAINS, weights=(4, 4, 2, 2), k=len(cells))
    west = east = 1
    for row in range(height):
        west = max(1, min(2, west + rng.choice((-1, 0, 0, 1))))
        east = max(1, min(2, east + rng.choice((-1, 0, 0, 1))))
        for col in range(width):
            if row == 0 or col < west or col >= width - east:
                terrain[row * width + col] = "Meer"

    for feature, col, row, radius in (("Gebirge", 4, 7, 2), ("Gebirge", 13, 7, 1),
                                      ("Wüste", 7, 5, 2), ("Wüste", 12, 10, 2)):
        # Scale the four biome centres relative to the original 17 × 13 map.
        col = round(col * (width - 1) / 16)
        row = round(row * (height - 1) / 12)
        radius = round(radius * width / 17)
        center = (row + rng.randint(-1, 1)) * width + col + rng.randint(-1, 1)
        for p in cells:
            if terrain[p] != "Meer" and distance_on(w, center, p) <= radius:
                terrain[p] = feature

    # On each row a river step can stay in its column or follow the offset diagonal.
    # Trace upstream from a guaranteed mouth on the northern coastline.
    river_left = min(width // 2 + 2, width - 7)
    river_right = min(width - 6, river_left + width // 10)
    col = river_left
    mouth = width + col
    for row in range(1, height):
        terrain[row * width + col] = "Fluss"
        col = max(river_left, min(river_right, col + rng.choice((0, 1 if row % 2 else -1))))

    # Keep the original science and food budget of each opening ring.
    w["ruins"] = []
    for p in starts:
        start_ring(w, rng, terrain, p, neighbors(w, p))

    start_area = {cell for start in starts for cell in (start, *neighbors(w, start))}
    salt_sources = [
        p for p in cells
        if terrain[p] == "Salzpfanne" and p not in start_area
    ]
    deserts = [
        p for p in cells
        if terrain[p] == "Wüste" and p not in start_area
    ]
    placement_rng = Random(w["seed"] * 10000 + len(cells))
    salt_targets = []
    for radius in (2, 3):
        dry_basins = [
            p for p in cells
            if p not in start_area
            and p not in salt_targets
            and terrain[p] not in ("Meer", "Gebirge", "Wüste", "Fluss", "Salzpfanne")
            and any(distance_on(w, p, desert) <= radius for desert in deserts)
        ]
        needed = len(salt_sources) - len(salt_targets)
        salt_targets.extend(placement_rng.sample(dry_basins, min(needed, len(dry_basins))))
        if len(salt_targets) == len(salt_sources):
            break
    for source in salt_sources[len(salt_targets):]:
        terrain[source] = "Aue"
    for source, target in zip(salt_sources, salt_targets):
        terrain[source], terrain[target] = terrain[target], terrain[source]
    # Foothills use the existing mountains as anchors. Preserve start rings,
    # waterways and salt deposits without advancing the map generator's RNG.
    candidates = [p for p in cells if p not in start_area and terrain[p] in ("Aue", "Forst", "Hügel")]
    # Grow woods and floodplains from neighbouring patches, leaving the opening
    # rings and the scarce hill habitats intact.
    previous = terrain.copy()
    for p in candidates:
        if previous[p] not in ("Forst", "Aue"):
            continue
        adjacent = [previous[q] for q in neighbors(w, p)]
        for kind in ("Forst", "Aue"):
            if adjacent.count(kind) >= 3 and adjacent.count(previous[p]) <= 1:
                terrain[p] = kind
    placement_rng.shuffle(candidates)
    slopes = {p: sum(terrain[q] == "Gebirge" for q in neighbors(w,p)) for p in candidates}
    candidates.sort(key=slopes.__getitem__, reverse=True)
    for p in candidates[:min(len(cells) // 22, max(5, sum(bool(v) for v in slopes.values())))]:
        terrain[p] = "Hügel"
    if terrain[mouth] != "Fluss" or not any(terrain[q] == "Meer" for q in neighbors(w, mouth)):
        raise ValueError("Flussmündung ohne Meeresanschluss")
    w["delta"] = [mouth]
    return terrain

def _generate_configured_resources(w, starts, budget):
    result = resources.generate(w, starts, budget)
    if result is not None:
        return result
    rng = Random(w["seed"] * 65537 + 19)
    fallback = {}
    reserved = set(starts)
    for center in starts:
        ring = neighbors(w, center)
        reserved.update(ring)
        for q in ring:
            t = w["tiles"][q]
            if t == "Aue":
                fallback[q] = rng.choice(("Gerste", "Weizen"))
            elif t in ("Forst", "Salzpfanne"):
                fallback[q] = resources.HABITAT[t][0]
    pool = {
        p: resources.HABITAT[t]
        for p, t in enumerate(w["tiles"])
        if p not in reserved and t in resources.HABITAT
    }
    for name in sorted(resources.CATALOG):
        free = [p for p, names in pool.items() if name in names and p not in fallback]
        if free and name not in fallback.values():
            fallback[rng.choice(free)] = name
    for category in (resources.STRATEGIC, resources.FOOD, resources.LUXURY):
        needed = max(0, budget - sum(name in category for name in fallback.values()))
        sites = [
            p for p, names in pool.items()
            if p not in fallback and any(name in category for name in names)
        ]
        if sites and needed > 0:
            for p in rng.sample(sites, min(needed, len(sites))):
                opts = [name for name in pool[p] if name in category]
                fallback[p] = rng.choice(opts)
    return {str(p): name for p, name in fallback.items()}


def new_hex(seed,difficulty=DEFAULT_LEVEL,human_player: str | None = "A",civ_models=None, *, culture=False, culture_victory=False, disease=False, map_size="medium", max_rounds: int | None = None, network=False, map_config: dict | None = None, include_maya: bool = False, signal_victory: bool = True):
    level_config = get_level_config(difficulty)
    include_maya = include_maya or human_player == "E"
    if map_config is not None or map_size == "tiny" or include_maya:
        from engine.mapgen import RESOURCE_MULTIPLIERS, generate_configured_map, normalize_map_config
        from rules.maps import ALL_MAP_SIZES
        cfg = normalize_map_config(map_config, seed=seed, size=map_size)
        w = initial_world(cfg["seed"], [])
        w["signal_victory"] = signal_victory
        if network:
            w["network_version"] = 1
        generated = generate_configured_map(cfg, player=human_player or "A", include_maya=include_maya)
        w["map_size"] = cfg["size"]
        w["map_config"] = cfg
        w["grid"] = generated["grid"]
        w["tiles"] = generated["tiles"]
        w["delta"] = generated["delta"]
        w["ruins"] = generated["ruins"]
        spec = ALL_MAP_SIZES[cfg["size"]]
        budget = max(4, int(round(spec.deposits_per_category * RESOURCE_MULTIPLIERS[cfg["resources"]])))
        starts = generated["starts"]
        w["active"] = generated["civ_ids"][0]
        w["resources"] = _generate_configured_resources(w, starts, budget)
        w["marine_resources"] = resources.generate_marine_resources(
            w, density=RESOURCE_MULTIPLIERS[cfg["resources"]]
        )
        wetlands = sickness.wetland_sites(w, starts)
        for c, p in zip(generated["civ_ids"], starts):
            place_civilization(w, c, p)
        for c in generated["civ_ids"]:
            remember(w, c)
        _set_difficulty(w, difficulty, human_player, level_config, civ_models)
        ensure_diplomacy(w)
        w.update(economy_version=6, contracts=[], roads={})
        if culture or culture_victory:
            w.update(culture_version=7, culture_victory=culture_victory, culture_events=[])
        if disease:
            sickness.initialize(w, wetlands[:spec.swamps])
        _set_max_rounds(w, max_rounds)
        return w
    rng = Random(seed)
    w = initial_world(seed, [])
    w["signal_victory"] = signal_victory
    if map_size not in MAP_SIZES:
        raise ValueError("Unbekannte Kartengröße")
    size = MAP_SIZES[map_size]
    if network:
        w["network_version"] = 1
    w["map_size"] = map_size
    w["grid"] = dict(width=size.width, height=size.height, layout="odd-r")
    starts = size.starts
    # Validate the same terrain and goods even when the disease option is off.
    for _ in range(100):
        w["tiles"] = hex_map(w, rng, starts)
        land = {p for p, terrain in enumerate(w["tiles"]) if terrain not in IMPASSABLE}
        open_land = [starts[0]]
        land.remove(starts[0])
        while open_land:
            p = open_land.pop()
            for q in neighbors(w, p):
                if q in land:
                    land.remove(q)
                    open_land.append(q)
        if land:
            continue
        deposits = resources.generate(w, starts, size.deposits_per_category)
        if deposits is None:
            continue
        w["resources"] = deposits
        wetlands = sickness.wetland_sites(w, starts)
        if len(wetlands) >= size.swamps:
            break
    else:
        raise ValueError("Keine zusammenhängende Karte mit ausreichenden Rohstoffen")
    w["marine_resources"] = resources.generate_marine_resources(w)
    for c, p in zip(CLASSIC_CIV_IDS, starts):
        place_civilization(w, c, p, p + 1)
    for c in CLASSIC_CIV_IDS:
        remember(w, c)
    _set_difficulty(w, difficulty, human_player, level_config, civ_models)
    ensure_diplomacy(w)
    w.update(economy_version=6, contracts=[], roads={})
    if culture or culture_victory:
        w.update(culture_version=7, culture_victory=culture_victory, culture_events=[])
    if disease:
        sickness.initialize(w, wetlands[:size.swamps])
    _set_max_rounds(w, max_rounds)
    return w

def passable(w, p):
    """Land movement, spawning and founding. Naval movement uses unit_can_enter."""
    return w["tiles"][p] not in IMPASSABLE


def water_tile(w, p):
    """Return True for navigable river and sea tiles."""
    return canonical_terrain(w["tiles"][p]) in WATER_TERRAINS


def city_has_water_access(w, town):
    """Return True when a city stands on or directly borders a river or sea tile."""
    if not town:
        return False
    pos = town["p"]
    return water_tile(w, pos) or any(water_tile(w, q) for q in neighbors(w, pos))


def unit_can_enter(w, c, unit_kind, q):
    """Check domain-specific terrain legality for land and water units.

    Hard land-tile lock: ships may NEVER enter regular land tiles. The only
    land exception is an own or allied (open-borders, non-war) coastal/river
    city acting as a port. Non-ocean ships are also barred from deep sea.
    """
    if type(q) is not int or not 0 <= q < len(w["tiles"]):
        return False
    if is_water_unit(unit_kind):
        town = w["cities"].get(str(q))
        if town:
            return naval.is_allied_port_city(w, c, q)
        if not water_tile(w, q):
            return False
        if naval.is_deep_sea(w, q) and not naval.is_ocean_capable(unit_kind):
            return False
        return True
    return passable(w, q)


def normalize_naval_units(w):
    """Keep pre-naval saves playable without revealing or occupying foreign tiles."""
    for town in w["cities"].values():
        if not (is_water_unit(town.get("build")) or any(map(is_water_unit, town.get("queue", ())))):
            continue
        if not city_has_water_access(w, town):
            # Old inland scouts still finish as scouts. Retain all invested work.
            if is_water_unit(town.get("build")):
                town["build"] = "Bote"
            if town.get("queue"):
                town["queue"] = ["Bote" if is_water_unit(k) else k for k in town["queue"]]
    for unit in w["units"].values():
        c, p, k = unit["c"], unit["p"], unit["k"]
        if not is_water_unit(k) or unit_can_enter(w, c, k, p):
            continue
        occupied = {u["p"] for u in w["units"].values() if u["c"] != c}
        owned_towns = [t for t in owned(w, c, "cities").values() if t["p"] not in occupied]
        ports = [t["p"] for t in owned_towns if city_has_water_access(w, t)]
        # Prefer home ports, then a legal neighboring anchorage if borders
        # closed while this fleet was visiting a foreign port.
        if not ports and (water_tile(w, p) or str(p) in w["cities"]):
            ports = [q for q in neighbors(w, p) if q not in occupied and unit_can_enter(w, c, k, q)]
        if ports:
            unit["p"] = min(ports, key=lambda q: (distance_on(w, p, q), q))
            unit["fortified"] = False
            naval.sync_cargo_positions(w, unit)
        else:
            # Legacy 9x9 maps have no rivers or sea.
            unit["k"] = "Bote"
            if owned_towns and (p in occupied or str(p) in w["cities"] or not passable(w, p)):
                unit["p"] = min((t["p"] for t in owned_towns), key=lambda q: (distance_on(w, p, q), q))
                unit["fortified"] = False
            unit["hp"] = min(unit_max_hp(unit), unit["hp"])
            for cid in unit.pop("cargo_ids", []):
                if cid in w["units"]:
                    w["units"][cid].pop("loaded_in", None)
                    w["units"][cid]["p"] = unit["p"]


def ruin_at(w, p, terrain):
    return terrain == "Ruinen" or (terrain == "Aue" and p in w.get("ruins", ()))


def terrain_features(w, known):
    """Static overlays for discovered cells only. Unmarked sea is deep water."""
    cells = sorted(known)
    tiles = w["tiles"]
    return dict(
        delta=[p for p in w.get("delta", ()) if p in known and tiles[p] == "Fluss"],
        coast=[p for p in cells if tiles[p] == "Meer"
               and any(tiles[q] != "Meer" for q in neighbors(w, p))],
        ruins=[p for p in cells if ruin_at(w, p, canonical_terrain(tiles[p]))],
    )

def owned(w,c,key):
    return {i:o for i,o in w[key].items() if o["c"]==c}

def borders(w):
    grid = w.get("grid") or {}
    culture = civic.enabled(w)
    towns = tuple((t["p"], t["c"], tuple(t.get("domain", ())) if culture else ())
                  for t in w["cities"].values())
    return dict(_claims(grid.get("layout"), grid.get("width"), grid.get("height"), towns))


@lru_cache(maxsize=256)
def _claims(layout, width, height, towns):
    claims = {}
    for center, owner, domain in towns:
        ring = _hex_disk(width, height, center, 1) if layout == "odd-r" else nearby(center, 1)
        for p in ring:
            claim = (int(p != center), center, owner)
            claims[p] = min(claim, claims.get(p, claim))
        for p in domain:
            claim = (2, center, owner)
            claims[p] = min(claim, claims.get(p, claim))
    return tuple((p, claims[p][1:]) for p in sorted(claims))


def sight(w,c):
    seen = {p for p,(_,owner) in borders(w).items() if owner==c}
    for key in ("units","cities"):
        for o in owned(w,c,key).values():
            if key == "units" and o.get("loaded_in"):
                continue
            kind = o.get("k")
            if is_water_unit(kind):
                radius = int(naval.ship_spec(kind).get("sight", 3))
                # Ägypten (A): +1 Sichtweite an Küsten und Flüssen
                if c == "A" and naval.water_class(w, o["p"]) in ("river", "coast"):
                    radius += 1
            elif kind in ("Bote", "Königsbote"):
                radius = 4 if c == "B" else 3
            else:
                radius = 2
            seen.update(nearby_on(w,o["p"],radius))
    return seen

def contacts(w,c):
    """Visible or adjacent territory, towns and units establish permanent mutual contact."""
    seen = sight(w,c)
    land = borders(w)
    own_adjacent = set()
    for key in ("units","cities"):
        for o in owned(w,c,key).values():
            own_adjacent.add(o["p"])
            own_adjacent.update(neighbors(w, o["p"]))
    reach = seen | own_adjacent
    visible = {o["c"] for key in ("units","cities") for o in w[key].values() if o["p"] in reach}
    visible.update(owner for p, (_, owner) in land.items() if p in reach)
    met_civs = {
        side
        for key, rec in w.get("diplomacy", {}).items()
        if isinstance(rec, dict) and rec.get("met") and c in key.split("|", 1)
        for side in key.split("|", 1)
        if side != c
    }
    return sorted(((visible | set(w["civs"][c]["known"]) | met_civs) & set(w["civs"])) - {c})

def pair(a,b):
    return "".join(sorted((a,b)))

def diplomacy_pair_key(a, b):
    return "|".join(sorted((a, b)))

def _diplomacy_defaults():
    return dict(met=False, met_round=0, status="PEACE", relation=0,
                open_borders=False, trade_until=0, cooldown_until=0,
                truce_until=0, last_summary="")

def _diplomacy_status(w, a, b, record):
    if pair(a, b) in w.get("wars", ()):
        return "WAR"
    if record.get("truce_until", 0) >= w.get("round", 1) and record.get("truce_until", 0) > 0:
        return "TRUCE"
    return "PEACE"

def ensure_diplomacy(w, legacy=False):
    """Backfill JSON-safe pair records without changing legacy contact history."""
    diplomacy = w.setdefault("diplomacy", {})
    w.setdefault("diplomacy_queue", [])
    w.setdefault("diplomacy_event_serial", 0)
    known = set()
    if legacy and not diplomacy:
        for civ in sorted(w.get("civs", {})):
            known.update(
                (diplomacy_pair_key(civ, other), w.get("round", 1))
                for other in contacts(w, civ)
            )
    for index, a in enumerate(sorted(w.get("civs", {}))):
        for b in sorted(w["civs"])[index + 1:]:
            key = diplomacy_pair_key(a, b)
            record = diplomacy.setdefault(key, _diplomacy_defaults())
            defaults = _diplomacy_defaults()
            for field, value in defaults.items():
                record.setdefault(field, value)
            if (key, w.get("round", 1)) in known:
                record["met"] = True
                record["met_round"] = w.get("round", 1)
            record["relation"] = max(-100, min(100, int(record["relation"])))
            record["open_borders"] = bool(record["open_borders"])
            record["status"] = _diplomacy_status(w, a, b, record)
    if isinstance(w["diplomacy_queue"], list):
        w["diplomacy_event_serial"] = max(
            [w["diplomacy_event_serial"], *(
                event.get("id", 0) for event in w["diplomacy_queue"]
                if isinstance(event, dict) and isinstance(event.get("id"), int)
            )]
        )
    return diplomacy

def _diplomacy_record(w, a, b):
    ensure_diplomacy(w)
    return w["diplomacy"][diplomacy_pair_key(a, b)]

def _queue_diplomacy_event(w, recipient, event_type, other_civ, **details):
    if recipient not in w.get("civs", {}) or other_civ not in w.get("civs", {}):
        return
    w["diplomacy_event_serial"] = w.get("diplomacy_event_serial", 0) + 1
    w.setdefault("diplomacy_queue", []).append(dict(
        id=w["diplomacy_event_serial"], recipient=recipient, type=event_type,
        other_civ=other_civ, round=w.get("round", 1), **details,
    ))

def register_diplomacy_contacts(w, civ):
    """Record first contact deterministically and queue it for the human player."""
    ensure_diplomacy(w)
    player = w.get("player")
    for other in contacts(w, civ):
        record = _diplomacy_record(w, civ, other)
        if record["met"]:
            continue
        record.update(met=True, met_round=w.get("round", 1))
        for left, right in ((civ, other), (other, civ)):
            known = w["civs"][left]["known"]
            if right not in known:
                known.append(right)
                known.sort()
        if player in (civ, other):
            _queue_diplomacy_event(
                w, player, "FIRST_CONTACT", other if civ == player else civ
            )

def refresh_diplomacy_statuses(w):
    for key, record in w.get("diplomacy", {}).items():
        a, b = key.split("|", 1)
        if a in w.get("civs", {}) and b in w.get("civs", {}):
            record["status"] = _diplomacy_status(w, a, b, record)

def diplomacy_view(w, civ):
    ensure_diplomacy(w, legacy="diplomacy" not in w)
    contacts_now = set(contacts(w, civ))
    records = {}
    for key, record in w.get("diplomacy", {}).items():
        sides = key.split("|", 1)
        if civ in sides and any(side in contacts_now for side in sides):
            copy = deepcopy(record)
            if not copy["met"]:
                copy["met"] = True
                copy["met_round"] = copy["met_round"] or w.get("round", 1)
            records[key] = copy
    queue = [
        deepcopy(event) for event in w.get("diplomacy_queue", ())
        if event.get("recipient") == civ
    ]
    return records, queue

def _update_diplomacy(w, a, b, relation_delta=0, summary=None, **fields):
    record = _diplomacy_record(w, a, b)
    record["met"] = True
    if not record["met_round"]:
        record["met_round"] = w.get("round", 1)
    record["relation"] = max(-100, min(100, record["relation"] + relation_delta))
    record.update(fields)
    if fields.get("open_borders") is False:
        normalize_naval_units(w)
    record["status"] = _diplomacy_status(w, a, b, record)
    if summary is not None:
        record["last_summary"] = str(summary)[:200]
    return record

def _apply_diplomacy_offer(w, c, other, mode):
    link = pair(c, other)
    incoming = [other, c, mode]
    if mode == "TRADE" and w.get("network_version"):
        from engine.network import connected
        if not connected(w, c, other):
            raise ValueError("Keine durchgehende Straße oder Hafenverbindung.")
    if mode == "WAR":
        if w.get("network_version"):
            record = _diplomacy_record(w, c, other)
            if (record.get("pact_until", 0) >= w["round"] or record["trade_until"] > w["round"]
                    or any(d["active"] and pair(d["buyer"], d["seller"]) == link
                           for d in w.get("contracts", ()))):
                breaches = record.setdefault("breaches", {})
                breaches[c] = breaches.get(c, 0) + 1
            record.update(war_since=w["round"], pact_until=0, trade_until=0)
            w.get("trades", {}).pop(link, None)
        if link not in w["wars"]:
            w["wars"].append(link)
        contracts.cleanup(w)
        w["offers"] = [offer for offer in w["offers"] if pair(*offer[:2]) != link]
        _update_diplomacy(w, c, other, -20, "Krieg erklärt.", open_borders=False).pop("tribute_due", None)
        if other == w.get("player") and c != other:
            _queue_diplomacy_event(w, other, "INBOUND_REQUEST", c, request="DECLARE_WAR")
        return
    if mode == "REJECT":
        incoming_trade = [other, c, "TRADE"]
        if incoming_trade not in w["offers"]:
            raise ValueError("Kein offenes Angebot zum Ablehnen")
        w["offers"].remove(incoming_trade)
        _update_diplomacy(w, c, other, -2, "Ein Angebot wurde abgelehnt.")
        return
    if incoming in w["offers"]:
        w["offers"].remove(incoming)
        if mode == "PEACE":
            _diplomacy_record(w, c, other).pop("tribute_due", None)
            w["wars"].remove(link)
            _diplomacy_record(w, c, other).pop("war_since", None)
            w.setdefault("war_peace", {})[link] = w["round"]
            _update_diplomacy(
                w, c, other, 5, "Waffenstillstand vereinbart.",
                truce_until=w["round"] + 1,
                cooldown_until=w["round"] + _rule_value(w, "war_cooldown"),
            )
        elif mode == "TRADE":
            for side in (c, other):
                w["civs"][side]["gold"] += 3
                _record_economy_receipt(w, side, "trade", 3)
            until = w["round"] + TRADE_COOLDOWN
            w.setdefault("trades", {})[link] = until
            _update_diplomacy(
                w, c, other, 3, "Handelsabkommen geschlossen.", trade_until=until
            )
        return
    w["offers"].append([c, other, mode])
    summary = "Friedensangebot gesendet." if mode == "PEACE" else "Handelsangebot gesendet."
    _update_diplomacy(w, c, other, summary=summary)
    if other == w.get("player") and c != other:
        _queue_diplomacy_event(w, other, "INBOUND_REQUEST", c, request=mode)


def apply_diplomacy_chat_outcome(world, player, other, relation_delta=0,
                                 triggered_action=None, summary=None):
    """Apply a deterministic diplomacy-chat consequence without mutating input world."""
    w = deepcopy(world)
    ensure_diplomacy(w)
    delta = max(-20, min(10, int(relation_delta or 0)))
    link = pair(player, other)
    applied_action = None

    if delta != 0 or summary:
        record = _update_diplomacy(w, player, other, delta, summary=summary)
    else:
        record = _diplomacy_record(w, player, other)
        record["met"] = True
        if not record["met_round"]:
            record["met_round"] = w.get("round", 1)
    for left, right in ((player, other), (other, player)):
        if right not in w["civs"][left]["known"]:
            w["civs"][left]["known"].append(right)
            w["civs"][left]["known"].sort()
    if record["relation"] <= -10 and record.get("open_borders"):
        record["open_borders"] = False
        normalize_naval_units(w)

    if triggered_action == "DECLARE_WAR" and link not in w["wars"]:
        _apply_diplomacy_offer(w, other, player, "WAR")
        applied_action = "DECLARE_WAR"
    elif triggered_action == "DEMAND_TRIBUTE":
        record["tribute_due"] = 3
    elif triggered_action == "MAKE_PEACE" and link in w["wars"]:
        if [other, player, "PEACE"] not in w["offers"]:
            w["offers"].append([other, player, "PEACE"])
    elif triggered_action == "OFFER_TRADE" and link not in w["wars"]:
        if [other, player, "TRADE"] not in w["offers"]:
            w["offers"].append([other, player, "TRADE"])

    return w, applied_action


def resolve_diplomacy_proposal(world, player, other, action_kind, accept):
    """Deterministically accept or decline an AI chat demand/offer."""
    if action_kind not in ("DEMAND_TRIBUTE", "OFFER_TRADE", "MAKE_PEACE"):
        raise ValueError("Unbekannte Diplomatieanfrage")
    w = deepcopy(world)
    ensure_diplomacy(w)
    link = pair(player, other)
    record = _diplomacy_record(w, player, other)

    amount = 0
    if action_kind == "DEMAND_TRIBUTE":
        amount = record.pop("tribute_due", 0)
        if not amount:
            raise ValueError("Keine offene Tributforderung.")
    else:
        mode = "TRADE" if action_kind == "OFFER_TRADE" else "PEACE"
        incoming = [other, player, mode]
        if incoming not in w["offers"]:
            raise ValueError("Kein passendes offenes Angebot.")
        if not accept:
            w["offers"].remove(incoming)

    if accept:
        if action_kind == "DEMAND_TRIBUTE":
            if w["civs"][player]["gold"] < amount:
                raise ValueError("Nicht genug Gold für den geforderten Tribut.")
            w["civs"][player]["gold"] -= amount
            w["civs"][other]["gold"] += amount
            _recover_if_solvent(w, other)
            if link in w["wars"]:
                if [other, player, "PEACE"] not in w["offers"]:
                    w["offers"].append([other, player, "PEACE"])
                _apply_diplomacy_offer(w, player, other, "PEACE")
                return w, "ACCEPTED", f"{amount} Gold Reparation gezahlt. Der Waffenstillstand gilt."
            _update_diplomacy(w, player, other, 6, f"Tribut von {amount} Gold geleistet.")
            return w, "ACCEPTED", f"Euer Tribut von {amount} Gold wurde angenommen. Unsere Geduld ist vorerst gewahrt."
        if action_kind == "OFFER_TRADE":
            if link in w["wars"]:
                raise ValueError("Im Krieg kann kein Handelsabkommen geschlossen werden.")
            if w["round"] < max(record["trade_until"], w.get("trades", {}).get(link, 0)):
                raise ValueError("Die Handelspause läuft noch.")
            _apply_diplomacy_offer(w, player, other, "TRADE")
            return w, "ACCEPTED", "Das Handelsabkommen ist besiegelt. Beide Reiche erhalten sofort +3 Gold."
        if action_kind == "MAKE_PEACE":
            if link not in w["wars"]:
                raise ValueError("Es besteht derzeit kein Krieg mit diesem Reich.")
            _apply_diplomacy_offer(w, player, other, "PEACE")
            return w, "ACCEPTED", "Die Waffen ruhen. Unser Friedensvertrag ist in Kraft."

    penalty = -8 if action_kind == "DEMAND_TRIBUTE" else -5
    record = _update_diplomacy(w, player, other, penalty, "Forderung oder Angebot im Gespräch abgelehnt.")
    if link not in w["wars"] and record["relation"] <= -25:
        _apply_diplomacy_offer(w, other, player, "WAR")
        return w, "DECLARE_WAR", f"Eure Ablehnung ist der letzte Affront, {_RULER_NAMES.get(player, player)}! {_RULER_NAMES.get(other, other)} ruft die Heere — es herrscht Krieg!"
    return w, "DECLINED", f"{_RULER_NAMES.get(other, other)} vernimmt Eure Ablehnung, {_RULER_NAMES.get(player, player)}. Dies wird unser Verhältnis belasten."


_PERSONAS = json.loads(
    (Path(__file__).resolve().parent.parent / "rules" / "personas.json").read_text(encoding="utf-8")
)

# Ruler names come from the same personas.json source as the API profiles and the
# Ollama prompts, so chat replies and diplomacy buttons never diverge.
_RULER_NAMES = {
    civ: profile.get("leader", profile.get("name", civ))
    for civ, profile in _PERSONAS.items()
}

# Courtyard address and formal title share one source so the displayed ruler
# names never diverge between chat replies and diplomacy buttons.
_RULER_TITLES = _RULER_NAMES


def execute_diplomacy_interaction(world, player, other, action_kind):
    """Deterministically execute a direct diplomacy button click with real consequences."""
    valid = (
        "FLATTER", "INSULT", "GREET", "GIFT", "OPEN_BORDERS",
        "TRADE_PACT", "NON_AGGRESSION", "DEMAND_TRIBUTE", "MAKE_PEACE", "DECLARE_WAR", "REJECT",
    )
    if action_kind not in valid:
        raise ValueError(f"Unbekannte Diplomatieaktion: {action_kind}")
    w = deepcopy(world)
    ensure_diplomacy(w)
    link = pair(player, other)
    at_war = link in w["wars"]
    record = _diplomacy_record(w, player, other)
    record["met"] = True
    if not record["met_round"]:
        record["met_round"] = w.get("round", 1)
    for left, right in ((player, other), (other, player)):
        if right not in w["civs"][left]["known"]:
            w["civs"][left]["known"].append(right)
            w["civs"][left]["known"].sort()

    title = _RULER_TITLES.get(other, other)
    player_name = _RULER_NAMES.get(player, player)
    my_units = sum(u["c"] == player for u in w.get("units", {}).values())
    their_units = sum(u["c"] == other for u in w.get("units", {}).values())
    before_rel = record["relation"]
    triggered = None
    demand_text = None
    outcome = "APPLIED"

    from engine.relations import accepts
    if action_kind == "NON_AGGRESSION":
        if not w.get("network_version") or at_war or record.get("pact_until", 0) >= w["round"]:
            raise ValueError("Nichtangriffspakt derzeit nicht möglich.")
        if accepts(w, other, player, "PACT"):
            until = w["round"] + 5
            reply = f"{title} stimmt einem Nichtangriffspakt bis einschließlich Runde {until} zu."
            _update_diplomacy(w, player, other, 3, reply, pact_until=until)
        else:
            outcome = "REFUSED"
            reply = f"{title} lehnt den Pakt ab. Es fehlt an Vertrauen."
    elif action_kind == "FLATTER":
        if record.get("flattered_round") == w["round"]:
            _update_diplomacy(w, player, other, -2, "Übertriebene Schmeichelei durchschaut.")
            reply = f"{title} hebt die Hand: „{player_name}, hohle Lobeshymnen hörten wir in dieser Runde schon genug. Beweist Eure Freundschaft durch Taten oder Gold!“"
            outcome = "REBUFFED"
        else:
            gain = 3 if before_rel <= -30 else (8 if before_rel >= 10 else 6)
            record["flattered_round"] = w["round"]
            _update_diplomacy(w, player, other, gain, "Hofschmeichelei wohlwollend aufgenommen.")
            if at_war:
                reply = f"{title} nickt kühl: „Selbst im Krieg erkennt Ihr unsere Größe an, {player_name}. Vielleicht ist Frieden doch nicht unmöglich.“"
            elif (record["relation"] >= 16
                  and w["round"] >= max(record.get("trade_until", 0), w.get("trades", {}).get(link, 0))
                  and (not w.get("network_version") or accepts(w, other, player, "TRADE"))):
                triggered = "OFFER_TRADE"
                demand_text = "Handelsabkommen: Beide Reiche erhalten sofort +3 Gold."
                if [other, player, "TRADE"] not in w["offers"]:
                    w["offers"].append([other, player, "TRADE"])
                reply = f"{title} lächelt wohlwollend: „Eure ehrenvollen Worte ehren auch Euch, {player_name}. Lasst uns dies mit einem Handelsabkommen (+3 Gold für beide) krönen!“"
            else:
                reply = f"{title} nimmt Eure Ehrerbietung wohlwollend entgegen, {player_name}. Unsere Höfe rücken näher zusammen."

    elif action_kind == "INSULT":
        had_borders = bool(record.get("open_borders"))
        w["offers"] = [o for o in w["offers"] if not (o[0] == player and o[1] == other)]
        _update_diplomacy(w, player, other, -15, "Schwere Beleidigung am Hof.", open_borders=False)
        border_note = " Unsere Grenzen sind für Euch ab sofort geschlossen!" if had_borders else ""
        if not at_war and record["relation"] <= -25:
            _apply_diplomacy_offer(w, other, player, "WAR")
            triggered = "DECLARE_WAR"
            outcome = "DECLARE_WAR"
            reply = f"{title} springt zornig auf: „Genug dieser Unverschämtheit, {player_name}!{border_note} Unsere Heere marschieren — es herrscht Krieg!“"
        elif not at_war and record["relation"] <= -12:
            triggered = "DEMAND_TRIBUTE"
            demand_text = "Genugtuung: 3 Gold Tribut zahlen, sonst droht Krieg."
            reply = f"{title} funkelt Euch an: „Für diesen Frevel, {player_name}, fordern wir sofort 3 Gold Wiedergutmachung!{border_note}“"
        else:
            reply = f"{title} verengt die Augen: „Hütet Eure Zunge, {player_name}! Noch eine solche Schmähung und Ihr werdet es bereuen.{border_note}“"

    elif action_kind == "GREET":
        if w["round"] < record.get("cooldown_until", 0):
            raise ValueError("Offizielle Begrüßung wurde kürzlich bereits ausgetauscht.")
        _update_diplomacy(
            w, player, other, 3, "Offizielle Grüße ausgetauscht.",
            cooldown_until=w["round"] + 1,
        )
        reply = f"{title} erwidert Euren Gruß, {player_name}, in feierlichem Zeremoniell."

    elif action_kind == "GIFT":
        if w["civs"][player]["gold"] < 3:
            raise ValueError("Mindestens 3 Gold für ein Staatsgeschenk erforderlich.")
        w["civs"][player]["gold"] -= 3
        w["civs"][other]["gold"] += 3
        _recover_if_solvent(w, other)
        record.pop("flattered_round", None)
        _update_diplomacy(w, player, other, 8, "Staatsgeschenk von 3 Gold überreicht.")
        reply = f"{title} nimmt die 3 Gold dankend an: „Großzügigkeit schafft wahres Vertrauen, {player_name}.“"

    elif action_kind == "OPEN_BORDERS":
        if at_war:
            raise ValueError("Im Krieg können keine offenen Grenzen vereinbart werden.")
        if record.get("open_borders"):
            raise ValueError("Die Grenzen zwischen unseren Reichen sind bereits geöffnet.")
        if record["relation"] < -5:
            _update_diplomacy(w, player, other, -1, "Offene Grenzen wegen Misstrauens abgelehnt.")
            outcome = "REFUSED"
            reply = f"{title} schüttelt den Kopf: „Solange Misstrauen herrscht, {player_name} (Beziehung {before_rel}, benötigt mindestens −5), bleiben unsere Grenzposten verschlossen.“"
        else:
            _update_diplomacy(w, player, other, 4, "Offene Grenzen vereinbart.", open_borders=True)
            reply = f"{title} besiegelt das Abkommen: „Unsere Grenzen stehen Euren Einheiten und Gesandten ab sofort offen, {player_name}.“"

    elif action_kind == "TRADE_PACT":
        if at_war:
            raise ValueError("Im Krieg ist kein Handelsabkommen möglich.")
        trade_until = max(record.get("trade_until", 0), w.get("trades", {}).get(link, 0))
        if w["round"] < trade_until:
            raise ValueError(f"Handelskarawanen ruhen noch bis Runde {trade_until}.")
        incoming_trade = [other, player, "TRADE"] in w["offers"]
        if w.get("network_version") and not accepts(w, other, player, "TRADE") and not incoming_trade:
            outcome = "REFUSED"
            reply = f"{title} lehnt ab. Prüft die Handelsverbindung und das Verhältnis der Reiche."
        elif not w.get("network_version") and record["relation"] < -10 and not incoming_trade:
            _update_diplomacy(w, player, other, -1, "Handelsabkommen wegen schlechter Beziehung abgelehnt.")
            outcome = "REFUSED"
            reply = f"{title} lehnt ab: „Verbessert zuerst unser Verhältnis, {player_name} (aktuell {before_rel}, benötigt mindestens −10), bevor wir Karawanen senden.“"
        else:
            if not incoming_trade:
                w["offers"].append([other, player, "TRADE"])
            _apply_diplomacy_offer(w, player, other, "TRADE")
            reply = f"{title} hebt den Kelch: „Das Handelsabkommen ist geschlossen, {player_name}! Beide Schatzkammern erhalten sofort +3 Gold.“"

    elif action_kind == "DEMAND_TRIBUTE":
        if at_war:
            raise ValueError("Im offenen Krieg werden Tribute auf dem Schlachtfeld entschieden.")
        if my_units > their_units and w["civs"][other]["gold"] >= 1:
            amount = min(3, w["civs"][other]["gold"])
            w["civs"][other]["gold"] -= amount
            w["civs"][player]["gold"] += amount
            _record_economy_receipt(w, player, "loot", amount)
            _update_diplomacy(w, player, other, -10, f"{amount} Gold Tribut erpresst.")
            if record["relation"] <= -10:
                record["open_borders"] = False
                normalize_naval_units(w)
            reply = f"{title} knirscht mit den Zähnen: „Angesichts Eurer Übermacht zahlen wir {amount} Gold, {player_name} — doch vergessen werden wir diese Demütigung nie!“"
        else:
            _update_diplomacy(w, player, other, -12, "Tributforderung empört zurückgewiesen.", open_borders=False)
            if record["relation"] <= -25:
                _apply_diplomacy_offer(w, other, player, "WAR")
                triggered = "DECLARE_WAR"
                outcome = "DECLARE_WAR"
                reply = f"{title} lacht verächtlich: „Tribut an Euch, {player_name}?! Holt ihn Euch doch mit dem Schwert — es herrscht Krieg!“"
            else:
                outcome = "REFUSED"
                reply = f"{title} weist Eure Forderung empört zurück: „Kein einziges Goldstück werdet Ihr von uns erpressen, {player_name}!“"

    elif action_kind == "MAKE_PEACE":
        if not at_war:
            raise ValueError("Es herrscht derzeit kein Krieg mit diesem Reich.")
        incoming_peace = [other, player, "PEACE"] in w["offers"]
        willing = (accepts(w, other, player, "PEACE") if w.get("network_version")
                   else record["relation"] >= -45 or my_units >= their_units)
        if incoming_peace or willing:
            if not incoming_peace:
                w["offers"].append([other, player, "PEACE"])
            _apply_diplomacy_offer(w, player, other, "PEACE")
            reply = f"{title} senkt das Banner: „Genug Blut ist geflossen, {player_name}. Der Waffenstillstand gilt ab sofort.“"
        else:
            triggered = "DEMAND_TRIBUTE"
            demand_text = "Friedensbedingung: 3 Gold Reparation zahlen."
            outcome = "REFUSED"
            reply = f"{title} blickt streng: „Unsere Heere sind im Vorteil, {player_name}. Zahlt 3 Gold Tribut als Reparation, wenn Ihr Frieden wollt!“"

    elif action_kind == "DECLARE_WAR":
        if at_war:
            raise ValueError("Ihr befindet Euch bereits im Krieg mit diesem Reich.")
        last_peace = w.get("war_peace", {}).get(link)
        if (_diplomacy_status(w, player, other, record) == "TRUCE" or
                w["round"] < record["cooldown_until"] or
                (last_peace is not None and w["round"] < last_peace + _rule_value(w, "war_cooldown"))):
            raise ValueError("Der Waffenstillstand bindet Euch noch in dieser Runde.")
        _apply_diplomacy_offer(w, player, other, "WAR")
        triggered = "DECLARE_WAR"
        outcome = "DECLARE_WAR"
        reply = f"{title} zieht die Klinge: „So sei es, {player_name}! Mögen die Götter entscheiden, wessen Reich diesen Krieg übersteht!“"

    elif action_kind == "REJECT":
        _apply_diplomacy_offer(w, player, other, "REJECT")
        reply = f"{title} nimmt Eure Ablehnung kühl zur Kenntnis, {player_name}."

    else:
        raise ValueError("Unbekannte Diplomatieaktion")

    if triggered == "DEMAND_TRIBUTE":
        record["tribute_due"] = 3
    delta = record["relation"] - before_rel
    return w, dict(
        reply=reply,
        relation_delta=delta,
        outcome=outcome,
        triggered_action=triggered,
        demand_text=demand_text,
    )

def _rule_value(w,key):
    return w.get("rules",{}).get(key,DEFAULT_RULES[key])

def is_city_tile(w, p):
    return str(p) in w.get("cities", {})

def improvement_entry(w, p):
    entries = w.get("improvements", {})
    return entries.get(p, entries.get(str(p)))

def improvement_at(w, p):
    entry = improvement_entry(w, p)
    return entry.get("kind") if isinstance(entry, dict) and not entry.get("pillaged") else None

def road_at(w, p):
    roads = w.get("roads", {})
    entry = roads.get(p, roads.get(str(p)))
    if isinstance(entry, dict):
        return not entry.get("pillaged")
    return improvement_at(w, p) == "ROAD"

def _fresh_water_near(w, p):
    for q in nearby_on(w, p, 1):
        terrain = canonical_terrain(w["tiles"][q])
        if terrain in ("Fluss", "Meer") or improvement_at(w, q) == "IRRIGATION":
            return True
    return False


def terrain_yields(w, p):
    terrain = canonical_terrain(w["tiles"][p])
    if ruin_at(w, p, terrain):
        return RUIN_YIELD
    if terrain == "Fluss" and p in w.get("delta", ()):
        return [a + b for a, b in zip(YIELDS[terrain], DELTA_BONUS)]
    return YIELDS[terrain]


def tile_yields(w, p):
    """Tile production before city, faction and happiness modifiers."""
    result = list(terrain_yields(w, p))
    kind = improvement_at(w, p)
    if kind is None and w.get("economy_version") == 6 and is_city_tile(w, p):
        deposit = resources.resource(w, p)
        if deposit in resources.DEPOSIT_WORKS:
            kind = resources.DEPOSIT_WORKS[deposit][0]
    if kind == "FARM":
        result[0] += 1
        result[1] += 1
    elif kind == "MINE":
        result[1] += 1
        result[2] += 1
    elif kind == "IRRIGATION":
        result[0] += 2
    elif kind == "QUARRY":
        stone = resources.resource(w, p) in resources.BUILDING_STONE
        result[1] += 2 if stone else 1
        result[2] += 0 if stone else 1
    elif kind == "LUMBER_CAMP":
        result[1] += 2
    elif kind == "TRADING_POST":
        result[2] += 2
    terrain = canonical_terrain(w["tiles"][p])
    mres = resources.marine_resource(w, p) if terrain == "Meer" else None
    if mres and mres in resources.MARINE_BASE_YIELDS:
        result = [a + b for a, b in zip(result, resources.MARINE_BASE_YIELDS[mres])]
        if kind in resources.MARINE_IMPROVED_BONUS:
            result = [a + b for a, b in zip(result, resources.MARINE_IMPROVED_BONUS[kind])]
    elif w.get("economy_version") == 6 and kind in resources.EXTRA:
        result = [a + b for a, b in zip(result, resources.EXTRA[kind])]
    if kind == "ROAD" or road_at(w, p):
        linked = any(road_at(w, q) for q in neighbors(w, p))
        result[2] += 1 + int(linked)
    return result


def tile_work_parts(w, p):
    """Split one tile's work yield into terrain and improvement parts.

    The sum always equals ``tile_yields(w, p)[1]`` because the improvement
    part is derived from that same function.
    """
    terrain = terrain_yields(w, p)[1]
    return terrain, tile_yields(w, p)[1] - terrain


def road_trade_routes(w, c):
    """Return sorted, JSON-safe active trade routes formed by unbroken ROAD chains."""
    from engine.network import connections
    routes = []
    for edge in connections(w, c):
        city_a = w["cities"][edge["from"]]
        city_b = w["cities"][edge["to"]]
        other = city_b["c"] if city_a["c"] == c else city_a["c"]
        dist = distance_on(w, city_a["p"], city_b["p"])
        bonus = 1 + (city_a["pop"] + city_b["pop"]) // 2 + dist // 4
        if "Markt" in city_a.get("buildings", ()) or "Satrapenpalast" in city_a.get("buildings", ()):
            bonus += 1
        if "Markt" in city_b.get("buildings", ()) or "Satrapenpalast" in city_b.get("buildings", ()):
            bonus += 1
        if has_wonder(w, c, "Seidenstraßen-Tor"):
            bonus += 1
        if w.get("economy_version") == 6:
            bonus += int(resources.luxury(w, c) > 0)
            bonus += int((c == "B" and other != c) or (c == "D" and dist <= 5))
        if c == "E":
            goods = contracts.supply(w, c, city_a["p"] if city_a["c"] == c else city_b["p"])
            bonus += int(any(goods.get(k, 0) for k in w["civs"][c]["traits"]["tradeGoods"]))
        route = dict(edge, length=dist, gold=int(bonus))
        if not w.get("network_version"):
            route.pop("kind")
        routes.append(route)
    return routes


def _destinations(w, c, unit, occupied, territory=None):
    if territory is None:
        territory = borders(w)
    kind = unit.get("k")
    is_naval = is_water_unit(kind)
    def open_tile(q):
        town = w["cities"].get(str(q))
        if q in occupied or not unit_can_enter(w, c, kind, q):
            return False
        if town and town["c"] != c:
            if is_naval and naval.is_allied_port_city(w, c, q):
                return True
            return False
        owner = territory.get(q, (None, None))[1]
        if owner and owner != c:
            # War opens enemy soil to every domain: land armies may march in and
            # attack; at peace only open borders grant access.
            if pair(c, owner) in w["wars"]:
                return True
            record = w.get("diplomacy", {}).get(diplomacy_pair_key(c, owner), {})
            return bool(record.get("open_borders"))
        return True

    start = unit["p"]
    first = [q for q in neighbors(w, start) if open_tile(q)]
    terrain = canonical_terrain(w["tiles"][start])
    on_road = False if is_naval else unit.get("started_road", road_at(w, start))
    fast = (
        on_road
        or kind in ("Reiter", "Königsbote", "Han-Pionier")
        or (kind == "Streitwagen" and terrain in ("Aue", "Wüste"))
        or (is_naval and (
            terrain in WATER_TERRAINS
            or naval.is_allied_port_city(w, c, start)
        ))
        or (c == "E" and not is_naval and terrain in maya.WOODLAND)
        or (kind == "Schleuderer" and terrain in ("Hügel", "Wüste"))
        or (kind in ("Bote", "Reiter", "Königsbote") and has_wonder(w, c, "Großer Leuchtturm"))
    )
    if not fast:
        return first
    # A multi-step move still needs unobstructed intermediate tiles.
    # Entering an enemy combat unit's control zone spends the remaining
    # movement. Adjacent steps, attacks and retreats are still legal.
    transit = first
    if w.get("combat_version") == 2 and w["wars"]:
        transit = [p for p in first if not naval.in_enemy_zoc(w, c, p)]
    second = {q for mid in transit for q in neighbors(w, mid) if open_tile(q)}
    if kind == "Königsbote" and on_road:
        third = {q for mid in second if w.get("combat_version") != 2 or not naval.in_enemy_zoc(w, c, mid)
                 for q in neighbors(w, mid) if open_tile(q)}
        return sorted(third.union(second, first))
    return sorted(second.union(first))

def _fortified_garrison(w, town):
    return any(
        not unit.get("loaded_in") and unit.get("fortified", False) and unit["c"] == town["c"] and unit["p"] == town["p"]
        for unit in w["units"].values()
    )

def _fortified_in_own_city(w, unit):
    town = w["cities"].get(str(unit["p"]))
    return bool(unit.get("fortified", False) and town and town["c"] == unit["c"])


MAX_STACK_MOVE = 5


def stack_move_destinations(w, c, unit_ids):
    """Return sorted common legal destination tiles for up to MAX_STACK_MOVE own units on one tile."""
    if not isinstance(unit_ids, (list, tuple)) or not (1 <= len(unit_ids) <= MAX_STACK_MOVE):
        return []
    if len(set(unit_ids)) != len(unit_ids):
        return []
    units = []
    start = None
    for uid in unit_ids:
        u = w["units"].get(uid)
        if not u or u["c"] != c or u["used"] or u.get("loaded_in") or u.get("workshop") == "BUILD":
            return []
        if start is None:
            start = u["p"]
        elif u["p"] != start:
            return []
        units.append(u)
    enemy_occupied = {u["p"] for u in w["units"].values() if u["c"] != c}
    common = None
    for u in units:
        dests = set(_destinations(w, c, u, enemy_occupied))
        common = dests if common is None else (common & dests)
        if not common:
            return []
    return sorted(common) if common else []


def is_legal_move_stack(w, c, a):
    if not isinstance(a, dict) or a.get("type") != "MOVE_STACK":
        return False
    if w["winner"] or c != w["active"]:
        return False
    to = a.get("to")
    if isinstance(to, bool) or not isinstance(to, int):
        return False
    return to in stack_move_destinations(w, c, a.get("units"))


def move_block_reason(w, c, a):
    """Return the exact rule that blocks a MOVE/MOVE_STACK order, or None if unknown.

    Used by ActionValidator to name the blocking rule in the error message that
    reaches the UI (HTTP 422 detail), instead of a generic hint.
    """
    if not isinstance(a, dict) or a.get("type") not in ("MOVE", "MOVE_STACK"):
        return None
    if w["winner"] or c != w["active"]:
        return None
    to = a.get("to")
    if type(to) is not int or not 0 <= to < len(w["tiles"]):
        return "Zielfeld liegt außerhalb der Karte."
    ids = a.get("units") if a["type"] == "MOVE_STACK" else [a.get("unit")]
    if not isinstance(ids, (list, tuple)) or not ids or any(type(i) is not str for i in ids):
        return None
    if a["type"] == "MOVE_STACK" and (len(set(ids)) != len(ids) or len(ids) > MAX_STACK_MOVE):
        return f"Ein Stapelzug umfasst 1 bis {MAX_STACK_MOVE} verschiedene eigene Einheiten auf einem Feld."
    land = borders(w)
    enemy_occupied = {v["p"] for v in w["units"].values() if v["c"] != c and not v.get("loaded_in")}
    for uid in ids:
        u = w["units"].get(uid)
        if not u or u["c"] != c:
            return "Die Einheit gehört nicht zum eigenen Reich."
        kind = u["k"]
        if u.get("loaded_in"):
            return "Die Einheit ist an Bord eines Schiffes und zieht mit ihm."
        if u["used"]:
            return "Die Einheit hat in diesem Zug bereits gehandelt."
        town = w["cities"].get(str(to))
        if is_water_unit(kind):
            if town and not naval.is_allied_port_city(w, c, to):
                if town["c"] != c:
                    return "Fremder Hafen: Schiffe laufen nur eigene oder verbündete Häfen an."
                return "Diese Stadt ist kein Hafen (kein Fluss- oder Meerzugang)."
            if not town and not water_tile(w, to):
                return "Wasserfahrzeuge können kein Landfeld betreten."
            if not town and naval.is_deep_sea(w, to) and not naval.is_ocean_capable(kind):
                return "Dieses Schiff ist nicht hochseetüchtig und bleibt in Küstengewässern."
        elif not passable(w, to):
            return f"Unwegsames Gelände ({w['tiles'][to]}): Diese Einheit kann das Feld nicht betreten."
        elif town and town["c"] != c:
            return "Feindliche Stadt: Städte werden nur durch einen Angriff erobert."
        if any(v["c"] != c and v["p"] == to and not v.get("loaded_in") for v in w["units"].values()):
            return "Das Zielfeld ist von einer fremden Einheit besetzt."
        owner = land.get(to, (None, None))[1]
        if owner and owner != c and pair(c, owner) not in w["wars"]:
            record = w.get("diplomacy", {}).get(diplomacy_pair_key(c, owner), {})
            if not record.get("open_borders"):
                return ("Fremdes Hoheitsgebiet: Im Frieden nur mit offenen Grenzen betretbar – "
                        "erst Krieg erklären oder offene Grenzen vereinbaren.")
        if to not in _destinations(w, c, u, enemy_occupied):
            return "Das Zielfeld liegt außerhalb der Bewegungsreichweite."
    return None


def plan_research_path(c, known_techs, current_goal, target, w=None):
    """Return deterministic topological list of unresearched techs ending at ``target``."""
    cat = tech_catalog(c, w)
    if target not in cat:
        raise ValueError(f"Unbekannte Technologie: {target}")
    known = set(known_techs)
    if target in known:
        return []
    visited = set(known)
    order = []

    def visit(node):
        if node in visited:
            return
        visited.add(node)
        for dep in cat[node][1]:
            visit(dep)
        order.append(node)

    visit(target)
    if current_goal and current_goal in order and set(cat[current_goal][1]) <= known:
        order = [current_goal] + [t for t in order if t != current_goal]
    return order


def _advance_research_queue(f, c, w):
    cat = tech_catalog(c, w)
    queue = [t for t in f.get("research_queue", ()) if t not in f["tech"] and t in cat]
    if not f["goal"] and queue and set(cat[queue[0]][1]) <= set(f["tech"]):
        f["goal"] = queue.pop(0)
    if queue:
        f["research_queue"] = queue
    else:
        f.pop("research_queue", None)
        if not f["goal"] or f.get("research_target") in f["tech"]:
            f.pop("research_target", None)


def _is_legal_research_target_for_civ(w, c, a):
    if not isinstance(a, dict) or a.get("type") != "RESEARCH_TARGET":
        return False
    if set(a) != {"type", "tech"} or w.get("winner") or c not in w.get("civs", {}):
        return False
    f = w["civs"][c]
    target = a.get("tech")
    if target is None:
        return bool(f.get("research_queue") or f.get("research_target"))
    if not isinstance(target, str):
        return False
    cat = tech_catalog(c, w)
    if target not in cat or target in f["tech"]:
        return False
    chain = plan_research_path(c, f["tech"], f["goal"], target, w)
    if not chain:
        return False
    current_chain = ([f["goal"]] if f["goal"] else []) + list(f.get("research_queue", ()))
    return chain != current_chain or f.get("research_target") != target


def is_legal_research_target(w, c, a):
    if w["winner"] or c != w["active"]:
        return False
    return _is_legal_research_target_for_civ(w, c, a)


def _can_build_on_tile(w, c, p, land):
    """Allow workers on own tiles and (by default) neutral passable non-city tiles.

    City tiles stay strictly blocked (city-tile resources are auto-developed),
    and foreign territory stays blocked unless ownership changes.
    Set ``w["rules"]["allow_outside_borders"] = False`` to restrict builds to
    own borders again.
    """
    if is_city_tile(w, p) or not passable(w, p):
        return False
    owner = land.get(p, (None, None))[1]
    if owner == c:
        return True
    if owner is None:
        return bool(w.get("rules", {}).get("allow_outside_borders", True))
    return False


def buildable(w, p):
    if is_city_tile(w, p) or not passable(w, p):
        return []
    existing_entry = improvement_entry(w, p)
    # A pillaged facility still occupies its slot until repaired or replaced.
    existing = existing_entry.get("kind") if isinstance(existing_entry, dict) else None
    terrain = canonical_terrain(w["tiles"][p])
    is_pillaged = bool(
        (isinstance(existing_entry, dict) and existing_entry.get("pillaged"))
        or (isinstance(w.get("roads", {}).get(p, w.get("roads", {}).get(str(p))), dict)
            and w.get("roads", {}).get(p, w.get("roads", {}).get(str(p))).get("pillaged"))
    )
    result = []
    modern = w.get("economy_version") == 6
    deposit = resources.resource(w, p)
    works = resources.DEPOSIT_WORKS.get(deposit, ())
    extraction = resources.extraction(deposit, terrain)
    if not modern and not deposit:
        # Legacy square maps support mining on all passable terrain.
        extraction = "QUARRY" if terrain == "Salzpfanne" else "MINE"
    for imp in IMPROVEMENTS:
        if imp in ("MINE", "QUARRY"):
            if imp == extraction and imp != existing:
                result.append(imp)
            continue
        if modern:
            if (imp == "FARM" and "PASTURE" in works) or (imp == "IRRIGATION" and "FISHERY" in works):
                continue
            if imp == "ROAD" and (road_at(w, p) or str(p) in w.get("roads", {})):
                continue
            if imp == "FARM" and terrain not in ("Aue", "Fluss", "Hügel"):
                continue
        if imp in ("FARM", "ROAD"):
            if imp != existing:
                result.append(imp)
        elif imp == "IRRIGATION":
            if imp != existing and terrain in ("Aue", "Fluss", "Wüste") and _fresh_water_near(w, p):
                result.append(imp)
        elif imp == "LUMBER_CAMP":
            if imp != existing and terrain == "Forst":
                result.append(imp)
        elif imp == "TRADING_POST":
            if imp != existing and passable(w, p):
                result.append(imp)
        elif imp == "DRAIN_MARSH":
            if terrain == "Salzpfanne":
                result.append(imp)
        elif imp == "CLEAR_FOREST":
            if terrain == "Forst":
                result.append(imp)
        elif imp == "REPAIR":
            if is_pillaged:
                result.append(imp)
    result.extend(imp for imp in resources.extra_builds(w, p) if imp != existing)
    return result


def _target_error(w, c, attacker, group, target, occupied):
    if target["c"] == c:
        return "Eigene Einheiten und Städte können nicht angegriffen werden."
    if pair(c, target["c"]) not in w["wars"]:
        return "Kein Krieg mit dem Zielreich. Zuerst Krieg erklären."
    if target.get("loaded_in"):
        return "Das Ziel ist an Bord. Greife das Schiff an."
    reach = UNITS[attacker["k"]][3]
    distance = distance_on(w, attacker["p"], target["p"])
    if distance > reach:
        return f"Ziel außerhalb der Reichweite ({distance} Felder, Reichweite {reach})."
    if is_water_unit(attacker["k"]) and not is_water_unit(target.get("k")):
        if not naval.coastal_bombard_power(attacker["k"]):
            return "Dieses Schiff kann keine Landziele beschießen."
        if not city_has_water_access(w, target):
            return "Der Küstenbeschuss erreicht nur Ziele am Wasser."
    if group == "cities" and target["p"] in occupied and not _fortified_garrison(w, target):
        return "Die Garnison sperrt den Stadtangriff. Zuerst die Verteidiger angreifen."
    return None


def attack_error(w, c, a):
    """Explain a rejected order without disclosing unrelated units or buildings."""
    if w.get("winner") or c != w["active"]:
        return "Dieses Reich ist nicht am Zug."
    uid, ref = a.get("unit"), a.get("target")
    u = w["units"].get(uid) if isinstance(uid, str) else None
    if not u or u["c"] != c:
        return "Angreifer fehlt oder gehört nicht zum eigenen Reich."
    if u.get("loaded_in"):
        return "Die Einheit ist an Bord. Zuerst anlanden."
    if u.get("used"):
        return "Die Einheit hat in diesem Zug bereits gehandelt."
    if not UNITS[u["k"]][3]:
        return "Diese Einheit kann nicht angreifen."
    group, _, key = ref.partition(":") if isinstance(ref, str) else ("", "", "")
    if group not in ("units", "cities") or key not in w[group]:
        return "Ungültiges Angriffsziel. Einheit oder Stadt ist nicht mehr vorhanden."
    occupied = {v["p"] for v in w["units"].values() if not v.get("loaded_in")}
    return _target_error(w, c, u, group, w[group][key], occupied)


def attack_damage(w, c, a):
    """Damage of a legal attack, before clamping to remaining HP. No RNG or mutations."""
    u = w["units"][a["unit"]]
    key, j = a["target"].split(":")
    v = w[key][j]
    damage = UNITS[u["k"]][2] + maya.damage_modifier(w, u, v)
    if is_water_unit(u["k"]):
        spec = naval.ship_spec(u["k"])
        if key == "units" and is_water_unit(v["k"]):
            if naval.ship_spec(v["k"]).get("light"):
                damage += int(spec.get("ram_bonus", 0))
            # Persien (B): Kriegs- & Flankendoktrin (+2 Ramm-/Flankenschaden im Seekampf)
            if c == "B":
                damage += 2
        else:
            if spec.get("coastal_bombard", 0) > 0:
                damage = int(spec["coastal_bombard"])
            # Persien (B): +1 Bonus gegen blockierte oder küstennahe Ziele
            if c == "B":
                damage += 1
    if u["k"] == "Katapult" and key == "cities":
        damage += 2
    if u["k"] == "Armbrustschütze":
        damage += 1
    if u["k"] == "Schleuderer" and (
        canonical_terrain(w["tiles"][u["p"]]) == "Hügel"
        or canonical_terrain(w["tiles"][v["p"]]) == "Hügel"
    ):
        damage += 1
    if u["k"] == "Makkabäer" and (
        canonical_terrain(w["tiles"][u["p"]]) == "Hügel"
        or borders(w).get(u["p"], (None, None))[1] == c
    ):
        damage += 1
    if has_wonder(w, c, "Terrakotta-Armee"):
        damage += 1
    reduction = 0
    if w.get("grid") and key=="units" and w["tiles"][v["p"]]=="Forst":
        reduction += 1
    if key == "units" and is_water_unit(v["k"]) and resources.marine_resource(w, v["p"]) == "Korallenriffe":
        reduction += 1
    if key == "units" and v.get("fortified", False):
        reduction += 2 if _fortified_in_own_city(w, v) else 1
    elif key == "cities":
        if _fortified_garrison(w, v):
            reduction += 2
        if "Stadtmauer" in v.get("buildings", ()):
            reduction += 2
        if has_wonder(w, v["c"], "Große Mauer"):
            reduction += 2
    # Legacy frames retain their original numerical rules during audit replay.
    if w.get("combat_version") == 2 and w.get("grid"):
        start, end = u["p"], v["p"]
        source, terrain = w["tiles"][start], w["tiles"][end]
        if not is_water_unit(u["k"]) and UNITS[u["k"]][3] == 1:
            if key == "units" and terrain == "Hügel" and source != "Hügel" and v["k"] != "Holkan":
                reduction += 1
            if u["k"] in maya.CAVALRY and (terrain in ("Sumpf", "Fluss") or source in ("Sumpf", "Fluss")):
                reduction += 1
            # One bonus at most. Only support from a different, non-adjacent
            # approach counts. Stacking, civilian escorts and cargo cannot flank.
            if any(other["c"] == c and not other.get("loaded_in") and other["k"] not in CIVILIAN_UNITS
                   and not is_water_unit(other["k"]) and UNITS[other["k"]][3] == 1
                   and distance_on(w, other["p"], end) == 1 and distance_on(w, other["p"], start) > 1
                   for other in w["units"].values()):
                damage += 1
        if key == "units" and is_water_unit(v["k"]):
            port = w["cities"].get(str(end))
            if (port and port["c"] == v["c"] and "Hafen" in port["buildings"]
                    and not port.get("harbor_pillaged") and not naval.is_city_blockaded(w, port)):
                reduction += 1
        if key == "cities" and "Stadtmauer" in v["buildings"] and v["hp"] <= city_max_hp(w, v) // 2:
            reduction -= 2  # A breached wall no longer absorbs subsequent blows.
    return max(1, damage - reduction)



def _evacuate_garrison(w, town):
    """Withdraw surviving defenders one legal step or remove an encircled unit."""
    side, pos = town["c"], town["p"]
    blocked = {u["p"] for u in w["units"].values() if u["c"] != side and not u.get("loaded_in")}
    blocked.add(pos)
    adjacent = set(neighbors(w, pos))
    land = borders(w)
    for uid, u in sorted(owned(w, side, "units").items()):
        if u["p"] != pos or u.get("loaded_in"):
            continue
        choices = adjacent.intersection(_destinations(w, side, u, blocked))
        if not choices:
            naval.destroy_unit_and_cargo(w, uid)
            continue
        def safety(p):
            return naval.in_enemy_zoc(w, side, p), land.get(p, (None, None))[1] != side, p
        u.update(p=min(choices, key=safety), fortified=False, used=True)
        naval.sync_cargo_positions(w, u)


def _capture_city(w, c, v):
    b = v["c"]
    modern = w.get("combat_version") == 2
    if modern:
        _evacuate_garrison(w, v)
        _update_diplomacy(w, c, b, -5, f"{v['name']} wurde von {c} erobert.")
    v.update(c=c,hp=6,build=None,work=0,buildings=[],captured=True)
    v.pop("disease_measure", None)
    v.pop("disease_science_pause", None)
    v.pop("disease_no_work_pause", None)
    if civic.enabled(w):
        v.update(queue=[], queueWork=[], specialists=[], culture=0, domain=[], festival_until=0)
    if modern or civic.enabled(w):
        for wonder in v.get("wonders", ()):
            if wonder in w.get("wonders_built", {}):
                w["wonders_built"][wonder]["civ"] = c
    # Losing the Great Wall also lowers the limit in other cities.
    for town in owned(w, b, "cities").values():
        town["hp"] = min(town["hp"], city_max_hp(w, town))
    for unit in w["units"].values():
        if unit["p"] == v["p"]:
            unit["fortified"] = False
    if not owned(w,b,"cities"):
        del w["civs"][b]
        w["units"] = {i:x for i,x in w["units"].items() if x["c"]!=b}
        w["wars"] = [x for x in w["wars"] if b not in x]
        w["offers"] = [x for x in w["offers"] if b not in x]
        if "trades" in w:
            w["trades"] = {x: r for x, r in w["trades"].items() if b not in x}
    normalize_naval_units(w)


def legal(w,c):
    if w["winner"] or c!=w["active"]:
        return []
    modern = civic.enabled(w)
    opts: list[dict] = [END] + contracts.options(w, c)
    if modern:
        opts.extend(civic.orders(w, c))
    opts.extend(sickness.options(w, c))
    f = w["civs"][c]
    land = borders(w)
    occupied = {u["p"] for u in w["units"].values() if not u.get("loaded_in")}
    enemy_occupied = {u["p"] for u in w["units"].values() if u["c"] != c and not u.get("loaded_in")}
    own_ships = {
        uid: u for uid, u in owned(w, c, "units").items()
        if is_water_unit(u["k"]) and naval.ship_capacity(w, c, u["k"]) > 0
    }
    if f.get("economy_policy_changed_round", 0) != w["round"]:
        for policy in ECONOMY_POLICIES:
            if policy != f.get("economy_policy", "BALANCED"):
                opts.append(dict(type="ECONOMY_POLICY", policy=policy))
    for i,u in owned(w,c,"units").items():
        opts.append(dict(type="DISBAND", unit=i))
        if u.get("loaded_in"):
            if not u["used"]:
                for q in naval.disembark_targets(w, c, u["loaded_in"]):
                    opts.append(dict(type="DISEMBARK", unit=i, to=q))
            continue
        if is_water_unit(u["k"]) and naval.ship_cargo_ids(u):
            cargo = [cid for cid in naval.ship_cargo_ids(u) if cid in w["units"]]
            if cargo and all(not w["units"][cid]["used"] for cid in cargo):
                for q in naval.disembark_targets(w, c, i):
                    opts.append(dict(type="DISEMBARK_ALL", ship=i, to=q))
        if u.get("fortified", False):
            opts.append(dict(type="UNFORTIFY",unit=i))
        if u["used"]:
            continue
        p = u["p"]
        if not u.get("fortified", False):
            opts.append(dict(type="FORTIFY",unit=i))
        remaining = u.get("workshop")
        if (u["k"] in ("Bauarbeiter", "Han-Pionier")
                and (not UNITS[u["k"]][4] or UNITS[u["k"]][4] in f["tech"])
                and remaining != "MOVE" and _can_build_on_tile(w, c, p, land)):
            for imp in buildable(w, p):
                opts.append(dict(type="BUILD", unit=i, improvement=imp))
        if is_water_unit(u["k"]) and u["k"] in ("Flussbarke", "Nil-Bote", "Großtransporter"):
            mbuilds = resources.marine_builds(w, p)
            if mbuilds and improvement_at(w, p) is None:
                owner = land.get(p, (None, None))[1]
                if owner in (None, c):
                    for imp in mbuilds:
                        opts.append(dict(type="BUILD", unit=i, improvement=imp))
        if not is_water_unit(u["k"]) and remaining != "BUILD":
            for ship_id, ship_u in own_ships.items():
                if naval.can_embark(w, c, i, ship_id)[0]:
                    opts.append(dict(type="EMBARK", unit=i, ship=ship_id))
        if remaining != "BUILD":
            for q in _destinations(w, c, u, enemy_occupied, land):
                opts.append(dict(type="MOVE",unit=i,to=q))
        # Founding consumes only this settler. Borders include all city centers.
        if u["k"] == "Siedler" and p not in land and passable(w, p):
            opts.append(dict(type="FOUND_CITY",unit=i))
        if UNITS[u["k"]][3] and w["wars"]:
            for key in ("units", "cities"):
                for j, v in w[key].items():
                    if not _target_error(w, c, u, key, v, occupied):
                        opts.append(dict(type="ATTACK", unit=i, target=key+":"+j))
    unit_catalog = catalog(c)
    unique = unique_buildings_for(c)
    wonders_built = w.get("wonders_built", {})
    wonders = WONDERS | civic.WONDERS if modern else WONDERS
    buildings = BASIC_BUILDINGS | civic.BUILDINGS if modern else BASIC_BUILDINGS
    if sickness.enabled(w):
        # Gesundheitsbauten ergänzen den normalen Produktionsplatz.
        buildings = {**sickness.BUILDINGS, **buildings}
    wonders_in_progress = {name for t in owned(w,c,"cities").values()
                           for name in [t["build"], *t.get("queue", ())] if name in wonders}
    for j,t in owned(w,c,"cities").items():
        if t["build"]:
            remaining = city_work_remaining(w, c, t)
            if remaining and not is_wonder_item(w, t["build"]) and f["gold"] >= 0 and f["gold"] >= rush_gold(remaining):
                opts.append(dict(type="RUSH_BUY", city=j))
            if not modern or len(t.get("queue", ())) >= 4:
                continue
        order = "QUEUE" if t["build"] else "PRODUCE"
        # Regular build orders cost city work only; gold is never a prerequisite.
        for k,(_,_gold,_,_,need) in unit_catalog.items():
            if is_water_unit(k) and not city_has_water_access(w, t):
                continue
            if not need or need in f["tech"]:
                opts.append(dict(type=order,city=j,item=k))
        for bname,(_bwork,_bgold,btech) in {**buildings, **unique}.items():
            if bname == "Hafen" and not naval.harbor_site(w, t):
                continue
            if (bname not in t.get("buildings",())
                    and bname != t["build"] and bname not in t.get("queue", ())
                    and (not modern or civic.permitted(w, t, bname))
                    and (not sickness.enabled(w) or sickness.permitted(t, bname))
                    and (not btech or btech in f["tech"])):
                opts.append(dict(type=order,city=j,item=bname))
        for wname,(_wwork,_wgold,wtech) in wonders.items():
            if (wname not in wonders_built and wname not in wonders_in_progress
                    and (not modern or civic.permitted(w, t, wname))
                    and (not wtech or wtech in f["tech"])):
                opts.append(dict(type=order,city=j,item=wname))
    for k,(_,deps) in tech_catalog(c, w).items():
        if not f["goal"] and k not in f["tech"] and set(deps)<=set(f["tech"]):
            opts.append(dict(type="RESEARCH",tech=k))
    from engine.network import connected
    for b in contacts(w,c):
        link = pair(c,b)
        can_trade = connected(w, c, b)
        record = w.get("diplomacy", {}).get(diplomacy_pair_key(c,b), _diplomacy_defaults())
        outgoing = {offer[2] for offer in w["offers"] if offer[:2] == [c,b]}
        incoming = {offer[2] for offer in w["offers"] if offer[:2] == [b,c]}
        if w["round"] >= record.get("cooldown_until", 0):
            opts.append(dict(type="GREET", other=b))
        if f["gold"] >= 3:
            opts.append(dict(type="GIFT", other=b))
        if link not in w["wars"]:
            if not record.get("open_borders") and record.get("relation", 0) >= -5:
                opts.append(dict(type="OPEN_BORDERS", other=b))
            trade_until = max(record.get("trade_until", 0), w.get("trades", {}).get(link, 0))
            if (can_trade and w["round"] >= trade_until and record.get("relation", 0) >= -10
                    and not ({"TRADE", "TRADE_PACT"} & (outgoing | incoming))):
                opts.append(dict(type="TRADE_PACT", other=b))
        elif "PEACE" not in outgoing:
            opts.append(dict(type="MAKE_PEACE", other=b))
        last_peace = w.get("war_peace", {}).get(link)
        war_ready = (
            last_peace is None or w["round"] >= last_peace + _rule_value(w, "war_cooldown")
        ) and w["round"] >= record.get("cooldown_until", 0) and w["round"] > record.get("truce_until", 0)
        if link not in w["wars"] and war_ready:
            opts.append(dict(type="DECLARE_WAR", other=b))

        if link in w["wars"]:
            modes = ["PEACE"]
        else:
            modes = []
            if war_ready:
                modes.append("WAR")
            if can_trade and w["round"] >= max(record.get("trade_until", 0), w.get("trades",{}).get(link,0)):
                modes.append("TRADE")
        for mode in modes:
            if [c,b,mode] not in w["offers"]:
                opts.append(dict(type="DIPLOMACY",other=b,mode=mode))
        if [b,c,"TRADE"] in w["offers"]:
            opts.append(dict(type="DIPLOMACY",other=b,mode="REJECT"))
    return opts

def _happiness_mult(w, civ=None, center=None):
    happy = _rule_value(w,"happiness_offset")
    if civ is not None:
        happy += resources.luxury(w, civ, center)
        happy += w.get("civ_rules", {}).get(civ, {}).get("player", {}).get("happiness_offset", 0)
    if happy < -3:
        return 0.5
    if happy < 0:
        return 0.75
    if happy >= 5:
        return 1.25
    return 1.0

def income(w,t, *, base=False):
    c = t["c"]
    tech = w["civs"][c]["tech"]
    buildings = t.get("buildings",())
    result = [0,t["pop"],int("Gilde" in tech)*2,1+2*int("Archiv" in tech)]
    has_floodplain = False
    has_sea = False
    has_highland = False
    causeway = False
    for p,(center,_) in borders(w).items():
        if center==t["p"]:
            terrain = canonical_terrain(w["tiles"][p])
            result = [a+b for a,b in zip(result,tile_yields(w,p))]
            has_floodplain |= terrain in ("Aue", "Fluss")
            has_sea |= terrain == "Meer"
            has_highland |= terrain in ("Hügel", "Gebirge")
            if c == "E" and terrain in maya.WOODLAND and road_at(w, p):
                causeway = True
    if c == "E":
        result[3] += int(t["p"] == maya.core(w))
        result[0] += int(causeway)
        if "Observatorium" in buildings:
            result[3] += 2
            result[0] += int(w["round"] % w["civs"][c]["traits"]["calendarPeriod"] == 0)
    paused = sickness.pasture_pause(w, t)
    drained = sickness.drain_food(w, t)
    if paused or drained:
        # Ruhende Weide: Verzicht auf den Weidebonus. Entwässerung: der Sumpf
        # liefert dauerhaft einen Nahrungspunkt weniger.
        result[0] = max(0, result[0] - paused - drained)
        result[1] -= paused
    if c=="A" and has_floodplain:
        result[0]+=2
    if c=="D" and has_highland:
        result[2]+=1
        result[3]+=1
    if "Kornspeicher" in buildings:
        result[0] += 2 + int("keramik" in tech)
    if "Observatorium" in buildings and "mathematik" in tech:
        result[3] += 1
    project = t.get("build")
    if project == "Wache" and "ehrenkodex" in tech:
        result[1] += 1
    if project == "Streitwagen" and "rad" in tech:
        result[1] += 1
    if project == "Katapult" and "mathematik" in tech:
        result[1] += 1
    if project in ("Katapult", "Wache") and "eisenverarbeitung" in tech:
        result[1] += 1
    if project == "Stadtmauer" and "bauwesen" in tech:
        result[1] += 2
    if "Aquädukt" in buildings:
        result[0]+=3
    if "Bibliothek" in buildings:
        result[3] += 2 + int("literatur" in tech)
    if "Markt" in buildings:
        result[2] += 2 + int("waehrung" in tech)
    if "Hafen" in buildings:
        harbor_gold = (3 if c == "D" else 2) + int("kartenanfertigung" in tech)
        if naval.is_city_blockaded(w, t) or t.get("harbor_pillaged"):
            harbor_gold = 0
        result[2] += harbor_gold
        if not t.get("harbor_pillaged") and is_water_unit(t.get("build")):
            result[1] += 3
    if "Nilometer" in buildings and has_floodplain:
        result[1]+=2
        result[3]+=1
    if "Optik" in tech and has_sea:
        result[2]+=2
    if "Satrapenpalast" in buildings:
        result[2]+=2
    if "Akademie" in buildings:
        result[3]+=1
    if "Lehrhaus" in buildings:
        result[2]+=1
        result[3]+=1
        if has_highland:
            result[1]+=1
    if has_wonder(w, c, "Große Pyramiden"):
        result[0]+=2
        result[1]+=1
    if has_wonder(w, c, "Hängende Gärten"):
        result[0]+=2
    if has_wonder(w, c, "Großer Leuchtturm") and has_sea:
        result[2]+=2
    if has_wonder(w, c, "Seidenstraßen-Tor"):
        result[2]+=2
    if w.get("economy_version") == 6:
        result = [a + b for a, b in zip(result, resources.bonus(w, t))]
    mult = _happiness_mult(w, c, t['p'])
    result = [result[0]] + [int(value * mult) for value in result[1:]]
    policy = w["civs"][c].get("economy_policy", "BALANCED")
    if policy == "MERCANTILISM":
        result[0] = max(0, result[0] - 1)
        result[2] += 1
    elif policy == "WAR_ECONOMY":
        result[1] += 1
    if base:
        return result
    if civic.enabled(w):
        return civic.adjust(w, t, result)
    return sickness.adjust(w, t, result)


def work_breakdown(w, t):
    """Deterministic, JSON-safe breakdown of ``income(w, t)[1]``.

    Mirrors the work path of :func:`income` exactly: population, terrain
    fields, tile improvements (farm, mine, quarry, lumber camp and the
    resource extras added by economy_version 6), city buildings (Nilometer
    on floodplain, Lehrhaus on highland), the Große Pyramiden wonder, the
    project-dependent resource supply bonus, the happiness multiplier and
    the WAR_ECONOMY policy. ``total`` therefore keeps matching the work
    used by :func:`finish` to advance city build orders.
    """
    c = t["c"]
    buildings = t.get("buildings", ())
    work_terrain = 0
    work_improvements = 0
    has_floodplain = False
    has_highland = False
    for p, (center, _) in borders(w).items():
        if center != t["p"]:
            continue
        terrain_work, improvement_work = tile_work_parts(w, p)
        work_terrain += terrain_work
        work_improvements += improvement_work
        terrain = canonical_terrain(w["tiles"][p])
        has_floodplain |= terrain in ("Aue", "Fluss")
        has_highland |= terrain in ("Hügel", "Gebirge")
    work_buildings = 0
    if "Hafen" in buildings and not t.get("harbor_pillaged") and is_water_unit(t.get("build")):
        work_buildings += 3
    if "Nilometer" in buildings and has_floodplain:
        work_buildings += 2
    if "Lehrhaus" in buildings and has_highland:
        work_buildings += 1
    work_wonders = 1 if has_wonder(w, c, "Große Pyramiden") else 0
    work_supply = 0
    if w.get("economy_version") == 6:
        work_supply = resources.bonus(w, t)[1]
    subtotal = (t["pop"] + work_terrain + work_improvements
                + work_buildings + work_wonders + work_supply)
    mult = _happiness_mult(w, c, t['p'])
    scaled = int(subtotal * mult)
    policy = int(w["civs"][c].get("economy_policy", "BALANCED") == "WAR_ECONOMY")
    local = income(w, t)[1] - scaled - policy if civic.enabled(w) else 0
    disease_loss = 0
    if sickness.enabled(w):
        healthy = income(w, dict(t, disease=sickness.initial()))[1]
        disease_loss = income(w, t)[1] - healthy
        local -= disease_loss if civic.enabled(w) else 0
    total = scaled + policy + local + disease_loss
    return dict(
        **({"civic": local} if civic.enabled(w) else {}),
        **({"disease": int(disease_loss)} if sickness.enabled(w) else {}),
        population=int(t["pop"]),
        terrain=int(work_terrain),
        improvements=int(work_improvements),
        buildings=int(work_buildings),
        wonders=int(work_wonders),
        supply=int(work_supply),
        subtotal=int(subtotal),
        happiness_mult=mult,
        scaled=int(scaled),
        policy=policy,
        total=int(total),
    )


def _overseas(w, c, unit, territory, cities):
    if territory.get(unit["p"], (None, None))[1] == c:
        return False
    return unit["k"] not in CIVILIAN_UNITS and all(
        distance_on(w, unit["p"], town["p"]) > OVERSEAS_FREE_RADIUS
        for town in cities.values()
    )


def _economy_upkeep(w, c):
    civ = w["civs"][c]
    policy = civ.get("economy_policy", "BALANCED")
    cities = owned(w, c, "cities")
    territory = borders(w)
    suspended = civ.get("bankruptcy_level", 0) >= 2 and civ["gold"] < 0
    buildings = 0 if suspended else sum(civic.upkeep(w, t) for t in cities.values())
    scale = _rule_value(w, "upkeep_mult") if _rule_value(w, "upkeep_enabled") else 0
    units_civil = 0
    units_military = 0
    units_overseas = 0
    top_units = []
    for unit_id, unit in owned(w, c, "units").items():
        base = UPKEEP.get(unit["k"], 1)
        if unit["k"] in CIVILIAN_UNITS:
            units_civil += base
        else:
            base += int(policy == "WAR_ECONOMY")
            units_military += base
        overseas = _overseas(w, c, unit, territory, cities)
        surcharge = 0 if suspended else int(overseas)
        units_overseas += surcharge
        top_units.append(dict(
            id=unit_id, name=unit["k"],
            upkeep=int(round((base + surcharge) * scale)),
            overseas=bool(overseas),
        ))
    diplomacy = sum(
        1 for key, record in w.get("diplomacy", {}).items()
        if c in key.split("|", 1) and record.get("open_borders")
    )
    if civic.enabled(w) and units_military:
        units_military = max(0, units_military + civic.government(w, c)[2])
    values = {
        "buildings": int(round(buildings * scale)),
        "units_civil": int(round(units_civil * scale)),
        "units_military": int(round(units_military * scale)),
        "units_overseas": int(round(units_overseas * scale)),
        "diplomacy": int(round(diplomacy * scale)),
    }
    top_cities = [
        dict(id=city_id, name=town.get("name", city_id),
             upkeep=0 if suspended else int(round(civic.upkeep(w, town) * scale)))
        for city_id, town in cities.items()
    ]
    return values, top_cities, top_units


class EconomySummary(TypedDict):
    treasury: int
    income: dict[str, int]
    upkeep: dict[str, int]
    net_per_turn: int
    road_trade_income: int
    road_routes: list[dict]
    top_cost_cities: list[dict]
    top_cost_units: list[dict]
    deficit_streak: int
    deficit_rounds: int
    bankruptcy_level: int
    last_bankruptcy_action: str
    gold_locked: bool
    notice: str


def economy_summary(w, c) -> EconomySummary:
    """Return the deterministic, JSON-safe treasury forecast for one civilization."""
    civ = w["civs"][c]
    cities = owned(w, c, "cities")
    city_gold = sum(income(w, town)[2] for town in cities.values())
    happiness = _happiness_mult(w, c)
    building_gold_raw = sum(
        2 * sum(building in town.get("buildings", ())
                for building in ("Markt", "Satrapenpalast"))
        + int("Lehrhaus" in town.get("buildings", ()))
        for town in cities.values()
    )
    wonder_gold_raw = 0
    for town in cities.values():
        if "Großer Leuchtturm" in town.get("wonders", ()):
            wonder_gold_raw += 2
        elif has_wonder(w, c, "Großer Leuchtturm"):
            has_sea = any(
                center == town["p"] and canonical_terrain(w["tiles"][p]) == "Meer"
                for p, (center, _) in borders(w).items()
            )
            wonder_gold_raw += 2 * int(has_sea)
        if "Seidenstraßen-Tor" in town.get("wonders", ()) or has_wonder(w, c, "Seidenstraßen-Tor"):
            wonder_gold_raw += 2
    wonder_global = 4 * int(has_wonder(w, c, "Apadana von Persepolis"))
    road_routes = road_trade_routes(w, c)
    road_trade_income = sum(route["gold"] for route in road_routes)
    trade_policy_raw = len(cities) * int(civ.get("economy_policy") == "MERCANTILISM")
    building_income = int(building_gold_raw * happiness)
    if civic.enabled(w):
        building_income += sum(civic.PROJECTS[b][-1].get("gold", 0)
                               for t in cities.values() for b in t["buildings"] if b in civic.PROJECTS)
    wonder_income = int(wonder_gold_raw * happiness) + wonder_global
    trade_events = w.get("economy_events", {}).get(c, {}).get("trade", 0)
    loot = w.get("economy_events", {}).get(c, {}).get("loot", 0)
    trade_income = trade_policy_raw + trade_events + road_trade_income
    tiles_income = city_gold - building_income - trade_policy_raw - int(wonder_gold_raw * happiness)
    income_parts = dict(
        tiles=tiles_income, buildings=building_income, trade=trade_income,
        wonders=wonder_income, loot=loot,
    )
    income_parts["total"] = sum(income_parts.values())
    upkeep_parts, top_cities, top_units = _economy_upkeep(w, c)
    upkeep_parts["total"] = sum(upkeep_parts.values())
    for values in (top_cities, top_units):
        values.sort(key=lambda item: (-item["upkeep"], item["id"]))
    return EconomySummary(
        treasury=int(civ.get("gold", 0)),
        income=income_parts,
        upkeep=upkeep_parts,
        net_per_turn=income_parts["total"] - upkeep_parts["total"],
        road_trade_income=road_trade_income,
        road_routes=road_routes,
        top_cost_cities=top_cities[:5],
        top_cost_units=top_units[:5],
        deficit_streak=int(civ.get("deficit_streak", 0)),
        deficit_rounds=int(civ.get("deficit_rounds", 0)),
        bankruptcy_level=int(civ.get("bankruptcy_level", 0)),
        last_bankruptcy_action=civ.get("last_bankruptcy_action", ""),
        gold_locked=int(civ.get("gold", 0)) < 0,
        notice=civ.get("economy_notice", ""),
    )


def _bankruptcy_disband_candidate(w, c):
    """Select the highest-priority expendable military unit to disband at Stage 3.

    Priority: overseas (outside own borders) before home garrison, highest upkeep,
    then deterministic unit ID. Never selects civilian units (Siedler/Bauarbeiter)
    or the last remaining military defender of the realm's cities.
    """
    territory = borders(w)
    cities = owned(w, c, "cities")
    city_tiles = {t["p"] for t in cities.values()}
    military = [
        (uid, u) for uid, u in owned(w, c, "units").items()
        if u["k"] not in CIVILIAN_UNITS
    ]
    if len(military) <= 1:
        # Letzte eigene Verteidigungseinheit niemals automatisch auflösen.
        return None
    defenders = Counter(u["p"] for _, u in military if u["p"] in city_tiles)
    candidates = []
    for uid, u in military:
        in_city = u["p"] in city_tiles
        if in_city and defenders[u["p"]] <= 1:
            continue
        overseas = _overseas(w, c, u, territory, cities)
        cost = UPKEEP.get(u["k"], 1) + overseas
        candidates.append((overseas, cost, -int(in_city), uid, u))
    if not candidates:
        return None
    # Sort descending by overseas, cost, not-in-city; ascending by uid for determinism.
    candidates.sort(key=lambda item: (-item[0], -item[1], -item[2], item[3]))
    return candidates[0][3], candidates[0][4]


def economy_advisor(w, c):
    """City rows and treasury projection for the advisor modal.

    Read-only companion of economy_summary built from the same helpers, so the
    UI shows exactly these numbers instead of recomputing income or upkeep.
    """
    summary = economy_summary(w, c)
    _, city_rows, _ = _economy_upkeep(w, c)
    upkeep_by_city = {row["id"]: row["upkeep"] for row in city_rows}
    cities = []
    for city_id, town in owned(w, c, "cities").items():
        project = town.get("build")
        remaining = city_work_remaining(w, c, town)
        city_income = income(w, town)
        gold_income = city_income[2]
        work_per_turn = city_income[1]
        upkeep = upkeep_by_city.get(city_id, 0)
        cities.append(dict(
            id=city_id, name=town.get("name", city_id),
            population=int(town.get("pop", 0)),
            gold_income=gold_income, upkeep=upkeep, balance=gold_income - upkeep,
            project=project, work_remaining=remaining,
            work_per_turn=work_per_turn,
            work_factors=work_breakdown(w, town),
            rounds_remaining=(remaining + work_per_turn - 1) // work_per_turn
            if project and remaining > 0 and work_per_turn > 0 else 0,
            rush_cost=0 if is_wonder_item(w, project) else (rush_gold(remaining) if project else 0),
        ))
    cities.sort(key=lambda item: (-item["upkeep"], -item["gold_income"], item["id"]))
    net = summary["net_per_turn"]
    rounds_to_zero = 0
    if net < 0 and summary["treasury"] > 0:
        rounds_to_zero = (summary["treasury"] + -net - 1) // -net
    return dict(cities=cities, rounds_to_zero=rounds_to_zero)


def _reset_deficit(faction):
    faction.update(deficit_rounds=0, deficit_streak=0, bankruptcy_level=0,
                   last_bankruptcy_action="", economy_notice="")


def _recover_if_solvent(w, c):
    faction = w["civs"][c]
    if faction["gold"] >= 0 and (
            faction.get("bankruptcy_level") or faction.get("deficit_streak") or faction.get("deficit_rounds")):
        _reset_deficit(faction)


def _record_economy_receipt(w, c, kind, amount):
    _recover_if_solvent(w, c)
    events = w.setdefault("economy_events", {}).setdefault(c, dict(trade=0, loot=0))
    events[kind] = events.get(kind, 0) + amount


def _complete_city_project(w, c, city_id, town):
    item = town.get("build")
    if not item or town["work"] < build_cost(w, c, item):
        return False
    if item in WONDERS or item in civic.WONDERS:
        built = w.setdefault("wonders_built", {})
        if item not in built:
            built[item] = dict(civ=c, city=city_id, round=w["round"])
            town.setdefault("wonders", []).append(item)
            if item == "Große Mauer":
                for own_city in owned(w, c, "cities").values():
                    own_city["hp"] = min(city_max_hp(w, own_city), own_city["hp"] + 4)
            if civic.enabled(w):
                civic.monument(w, c, item)
            for other_city in w["cities"].values():
                if other_city is not town and other_city.get("build") == item:
                    # The rival loses the invested work; no gold changes hands
                    # because build orders are paid with work only.
                    other_city.update(build=None, work=0)
                    civic.advance(other_city)
        town.update(build=None, work=0)
        return True
    if item == "Hafen" and not naval.harbor_site(w, town):
        return False
    if item in BUILDINGS or item in civic.BUILDINGS or item in sickness.BUILDINGS:
        town.setdefault("buildings", []).append(item)
        if item in civic.PROJECTS:
            town["hp"] += civic.PROJECTS[item][-1].get("defense", 0)
        if item == "Stadtmauer":
            town["hp"] = min(city_max_hp(w, town), town["hp"] + 6)
        town.update(build=None, work=0)
        return True
    if is_water_unit(item):
        if not city_has_water_access(w, town):
            return False
        bonus_hp = 2 if "Kaserne" in town.get("buildings", ()) else 0
        bonus_hp += int("Arsenal" in town.get("buildings", ()))
        land = borders(w)
        water_adj = [p for p in neighbors(w, town["p"]) if water_tile(w, p) and unit_can_enter(w, c, item, p)
                     and land.get(p, (None, None))[1] == c]
        free_water = [p for p in water_adj if not any(unit["p"] == p for unit in w["units"].values())]
        safe_water = [p for p in water_adj if not any(unit["p"] == p and unit["c"] != c for unit in w["units"].values())]
        spawn_at = free_water[0] if free_water else (safe_water[0] if safe_water else None)
        if spawn_at is None and not any(unit["p"] == town["p"] and unit["c"] != c for unit in w["units"].values()):
            spawn_at = town["p"]
        if spawn_at is None:
            return False
        spawn(w, c, spawn_at, item, bonus_hp=bonus_hp)
        town.update(build=None, work=0)
        return True
    for p in nearby_on(w, town["p"], 1):
        if not passable(w, p):
            continue
        if any(unit["p"] == p for unit in w["units"].values()):
            continue
        if borders(w).get(p, (None, None))[1] != c:
            continue
        bonus_hp = 2 if "Kaserne" in town.get("buildings", ()) else 0
        bonus_hp += int("Arsenal" in town.get("buildings", ()))
        spawn(w, c, p, item, bonus_hp=bonus_hp)
        town.update(build=None, work=0)
        return True
    return False

ROUND_LIMIT: int | None = None


def _signal_victory(faction):
    return "Signal" in faction["tech"]


def finish(w,c):
    turn = w["round"]
    _finish(w, c)
    outcomes.record(w, c, turn)


def _finish(w, c):
    _recover_if_solvent(w, c)
    f = w["civs"][c]
    f["economy_notice"] = ""
    ledger = economy_summary(w, c)
    science_earned = 3 if has_wonder(w, c, "Große Bibliothek") else 0
    f["known"] = contacts(w,c)
    land = borders(w)
    bonus_heal = (
        int(round(BASE_HEAL * _rule_value(w,"heal_mult")))
        if _rule_value(w,"bonus_heal_enabled") else 0
    )
    sunk_ids = []
    for uid, u in list(owned(w, c, "units").items()):
        if uid not in w["units"]:
            continue
        limit = unit_max_hp(u)
        u["hp"] = min(limit, max(0, u["hp"]))
        worked = u.pop("workshop", None)
        u.pop("started_road", None)
        if not u["used"] and not worked and u["hp"] < limit and not u.get("loaded_in"):
            heal = 2 if land.get(u["p"], (None, None))[1] == c else 1
            if u["k"] == "Unsterbliche":
                heal += 1
            if has_wonder(w, c, "Hängende Gärten"):
                heal += 1
            heal += naval.harbor_repair_bonus(w, c, u)
            u["hp"] = min(limit, u["hp"] + heal)
        elif is_water_unit(u["k"]) and u["hp"] < limit:
            h_bonus = naval.harbor_repair_bonus(w, c, u)
            if h_bonus > 0:
                u["hp"] = min(limit, u["hp"] + h_bonus)
        if bonus_heal > 0 and u["hp"] < limit:
            u["hp"] = min(limit, u["hp"] + bonus_heal)
        storm = naval.storm_attrition_damage(w, c, u)
        if storm > 0:
            u["hp"] -= storm
            if u["hp"] <= 0:
                sunk_ids.append(uid)
                continue
        u["used"] = False
    for uid in sunk_ids:
        naval.destroy_unit_and_cargo(w, uid)
    if has_wonder(w, c, "Große Bibliothek"):
        science_earned = 3
    if has_wonder(w, c, "Großer Leuchtturm"):
        f["gold"] += 1
    road_bonus = ledger.get("road_trade_income", 0)
    if road_bonus > 0:
        f["gold"] += road_bonus
    if has_wonder(w, c, "Apadana von Persepolis"):
        f["gold"] += 4
        for other in contacts(w, c):
            _update_diplomacy(w, c, other, 1)
    for city_id, t in owned(w,c,"cities").items():
        measure = t.pop("disease_measure", None)
        max_hp = city_max_hp(w, t)
        t["hp"] = min(max_hp, max(0, t["hp"]))
        if not t.pop("captured", False) and t["hp"] < max_hp:
            t["hp"] = min(max_hp, t["hp"] + 1)
        food,work,gold,science = income(w,t)
        t.pop("disease_science_pause", None)
        no_work_pause = t.pop("disease_no_work_pause", False)
        f["gold"] += gold
        science_earned += science
        if civic.enabled(w):
            civic.grow(w, t, food)
        else:
            t["food"] += food
        if t["food"]>=12*t["pop"]:
            t["food"] -= 12*t["pop"]
            t["pop"] += 1
        # Krankheit vor der Baufertigstellung: neue Bauten wirken ab dem Folgezug.
        sickness.tick(w, t, measure)
        k = t["build"]
        if k:
            # Every round adds the city's full work yield: population, fertile
            # tiles, mines, quarries and lumber camps shorten the build time.
            # Nothilfe und Stadtwache verbrauchen den Bauzug; der Auftrag bleibt.
            if not (not no_work_pause and sickness.pauses_work(measure)):
                t["work"] += work
                if _complete_city_project(w, c, city_id, t):
                    civic.advance(t)
    sickness.prune_offers(w)
    f["gold"] -= ledger["upkeep"]["total"]
    if c == "C" and w["round"] % 4 == 0:
        science_earned += 1
    if f["gold"] < 0:
        deficit_rounds = int(f.get("deficit_rounds", 0)) + 1
        f["deficit_rounds"] = deficit_rounds
        f["deficit_streak"] = deficit_rounds
        if deficit_rounds == 1:
            f["bankruptcy_level"] = 1
            science_earned = max(0, (science_earned * 3) // 4)
            f["last_bankruptcy_action"] = "Stufe 1: Forschung −25 %, Gold-Ausgaben gesperrt."
            f["economy_notice"] = (
                "Defizit (Stufe 1, Runde 1): Forschung −25 %, Gold-Ausgaben "
                "(Beschleunigen, Spionage, Geschenke) sind gesperrt."
            )
        elif deficit_rounds <= 3:
            f["bankruptcy_level"] = 2
            science_earned = max(0, science_earned // 2)
            f["last_bankruptcy_action"] = (
                f"Stufe 2 (Runde {deficit_rounds}): Forschung −50 %, optionaler "
                "Gebäude-/Auslands-Unterhalt ruht."
            )
            f["economy_notice"] = (
                f"Anhaltendes Defizit (Stufe 2, Runde {deficit_rounds}): Forschung −50 %, "
                "optionaler Gebäude- und Auslands-Unterhalt ruht."
            )
        else:
            f["bankruptcy_level"] = 3
            science_earned = max(0, science_earned // 2)
            picked = _bankruptcy_disband_candidate(w, c)
            if picked is not None:
                uid, unit = picked
                naval.destroy_unit_and_cargo(w, uid)
                action_text = f"{unit['k']} ({uid}) wegen Zahlungsunfähigkeit aufgelöst."
            else:
                action_text = "Keine überzählige Militäreinheit zur Auflösung vorhanden."
            f["last_bankruptcy_action"] = f"Stufe 3 (Runde {deficit_rounds}): {action_text}"
            f["economy_notice"] = (
                f"Staatsbankrott (Stufe 3, Runde {deficit_rounds}): Forschung −50 %. {action_text}"
            )
    else:
        _reset_deficit(f)
    f["science"] += science_earned
    w.setdefault("economy_events", {})[c] = dict(trade=0, loot=0)
    remember(w, c)
    register_diplomacy_contacts(w, c)
    k = f["goal"]
    if k and k not in TECH:
        f["goal"] = None
        _advance_research_queue(f, c, w)
    elif k and f["science"]>=TECH[k][0]:
        f["science"] -= TECH[k][0]
        f["goal"] = None
        f["tech"].append(k)
        _advance_research_queue(f, c, w)
    if not w.get("sandbox_continue"):
        if (outcomes.enabled(w, "signal") and _signal_victory(f)) or len(w["civs"]) == 1:
            w["winner"] = c
            return
    if civic.enabled(w):
        civic.end_turn(w, c)
        if w.get("sandbox_continue"):
            w["winner"] = None
            w["victory_reason"] = None
        elif w["winner"]:
            return
    # Frames without an explicit order retain the historical alphabetical cycle.
    order = [side for side in w.get("turn_order", ()) if side in w["civs"]]
    if len(set(order)) != len(w["civs"]) or len(order) != len(w["civs"]):
        order = sorted(w["civs"])
    w["active"] = order[(order.index(c)+1)%len(order)]
    if w["active"]==order[0]:
        limit = w.get("max_rounds")
        if limit is None:
            limit = ROUND_LIMIT
        if limit is not None and w["round"] >= limit and not w.get("sandbox_continue"):
            w["winner"] = "Remis"
        else:
            barb_rate = _rule_value(w,"barb_rate")
            rng = Random(w["seed"] * 10000 + w["round"])
            if barb_rate > 0 and rng.random() < barb_rate:
                land = borders(w)
                occupied = ({u["p"] for u in w["units"].values()} |
                            {t["p"] for t in w["cities"].values()})
                candidates = [
                    p for p in range(len(w["tiles"]))
                    if p not in land and p not in occupied and passable(w,p)
                ]
                if candidates:
                    spawn_barbarian(w,rng.choice(candidates))
                    for civ in sorted(w["civs"]):
                        link = pair(civ,"X")
                        if link not in w["wars"]:
                            w["wars"].append(link)
            w["round"] += 1
            contracts.cleanup(w)
            if "trades" in w:
                w["trades"] = {x: r for x, r in w["trades"].items() if r > w["round"]}
            refresh_diplomacy_statuses(w)

def apply(w,c,a):
    k = a["type"]
    f = w["civs"][c]
    if k=="END_TURN":
        finish(w,c)
    elif k in civic.ACTIONS:
        civic.apply(w, c, a)
    elif k in contracts.ACTIONS:
        contracts.apply(w, c, a)
    elif k=="RESEARCH":
        f["goal"] = a["tech"]
        if f.get("research_queue") or f.get("research_target"):
            f.pop("research_queue", None)
            f.pop("research_target", None)
    elif k == "RESEARCH_TARGET":
        target = a["tech"]
        if target is None:
            f.pop("research_queue", None)
            f.pop("research_target", None)
        else:
            chain = plan_research_path(c, f["tech"], f["goal"], target, w)
            f["goal"] = chain[0]
            if len(chain) > 1:
                f["research_queue"] = chain[1:]
                f["research_target"] = target
            else:
                f.pop("research_queue", None)
                f.pop("research_target", None)
    elif k == "ECONOMY_POLICY":
        f["economy_policy"] = a["policy"]
        f["economy_policy_changed_round"] = w["round"]
    elif k == "RUSH_BUY":
        town = w["cities"][a["city"]]
        remaining = city_work_remaining(w, c, town)
        w["civs"][c]["gold"] -= rush_gold(remaining)
        town["work"] += remaining
        if _complete_city_project(w, c, a["city"], town):
            civic.advance(town)
    elif k in ("FORTIFY", "UNFORTIFY"):
        u = w["units"][a["unit"]]
        u["fortified"] = k == "FORTIFY"
        if k == "FORTIFY":
            u["used"] = True
    elif k == "DISBAND":
        naval.destroy_unit_and_cargo(w, a["unit"])
    elif k == "EMBARK":
        naval.apply_embark(w, c, a["unit"], a["ship"])
    elif k == "DISEMBARK":
        naval.apply_disembark(w, c, a["unit"], a["to"])
    elif k == "DISEMBARK_ALL":
        naval.apply_disembark_all(w, c, a["ship"], a["to"])
    elif k == "MOVE_STACK":
        dest = a["to"]
        for uid in a["units"]:
            u = w["units"][uid]
            u["used"] = True
            u["fortified"] = False
            u["p"] = dest
            if is_water_unit(u["k"]):
                naval.sync_cargo_positions(w, u)
            if (u["k"] in ("Bauarbeiter", "Han-Pionier") and not u.get("workshop")
                    and not is_city_tile(w, u["p"])
                    and any(distance_on(w, u["p"], t["p"]) <= (2 if u["k"] == "Han-Pionier" else 1)
                            for t in owned(w, c, "cities").values())
                    and _can_build_on_tile(w, c, u["p"], borders(w))
                    and bool(buildable(w, u["p"]))):
                u["workshop"] = "BUILD"
                u["used"] = False
    elif k=="PRODUCE":
        # Build orders are paid with the city's work over the following turns.
        w["cities"][a["city"]]["build"] = a["item"]
    elif k=="DIPLOMACY":
        _apply_diplomacy_offer(w, c, a["other"], a["mode"])
    elif k=="GREET":
        _update_diplomacy(
            w, c, a["other"], 3, "Die Herrscher tauschten Grüße aus.",
            cooldown_until=w["round"] + 1,
        )
    elif k=="FLATTER":
        rec = _diplomacy_record(w, c, a["other"])
        if rec.get("flattered_round") == w["round"]:
            _update_diplomacy(w, c, a["other"], -2, "Übertriebene Schmeichelei durchschaut.")
        else:
            rec["flattered_round"] = w["round"]
            _update_diplomacy(w, c, a["other"], 6, "Schmeichelei am Hof.")
    elif k=="INSULT":
        rec = _update_diplomacy(w, c, a["other"], -15, "Beleidigung ausgesprochen.", open_borders=False)
        if pair(c, a["other"]) not in w["wars"] and rec["relation"] <= -25:
            _apply_diplomacy_offer(w, a["other"], c, "WAR")
    elif k=="GIFT":
        f["gold"] -= 3
        w["civs"][a["other"]]["gold"] += 3
        _recover_if_solvent(w, a["other"])
        _update_diplomacy(w, c, a["other"], 8, "Ein Geschenk von 3 Gold wurde übergeben.")
    elif k=="OPEN_BORDERS":
        _update_diplomacy(
            w, c, a["other"], 4, "Die Grenzen wurden geöffnet.", open_borders=True
        )
    elif k=="TRADE_PACT":
        _apply_diplomacy_offer(w, c, a["other"], "TRADE")
    elif k=="MAKE_PEACE":
        _apply_diplomacy_offer(w, c, a["other"], "PEACE")
    elif k=="DECLARE_WAR":
        _apply_diplomacy_offer(w, c, a["other"], "WAR")
    elif k in sickness.ACTIONS:
        sickness.apply(w, c, a)
    else:
        u = w["units"][a["unit"]]
        u["used"] = True
        u["fortified"] = False
        if k in ("MOVE", "BUILD"):
            if k == "MOVE":
                u["p"] = a["to"]
                if is_water_unit(u["k"]):
                    naval.sync_cargo_positions(w, u)
            else:
                imp = a["improvement"]
                pos = u["p"]
                u["started_road"] = road_at(w, pos)
                improvements = w.setdefault("improvements", {})
                if w.get("economy_version") == 6 and imp in ("CLEAR_FOREST", "DRAIN_MARSH"):
                    w["resources"].pop(str(pos), None)
                if imp == "CLEAR_FOREST":
                    w["tiles"][pos] = "Aue"
                    improvements.pop(pos, None)
                    improvements.pop(str(pos), None)
                    own_cities = list(owned(w, c, "cities").values())
                    if own_cities:
                        nearest = min(own_cities, key=lambda t: (distance_on(w, pos, t["p"]), t["p"]))
                        if nearest.get("build"):
                            nearest["work"] = nearest.get("work", 0) + 6
                elif imp == "DRAIN_MARSH":
                    w["tiles"][pos] = "Aue"
                    improvements.pop(pos, None)
                    improvements.pop(str(pos), None)
                elif imp == "REPAIR":
                    entry = improvement_entry(w, pos)
                    if isinstance(entry, dict) and entry.get("pillaged"):
                        entry["pillaged"] = False
                    roads = w.get("roads", {})
                    r_entry = roads.get(pos, roads.get(str(pos)))
                    if isinstance(r_entry, dict) and r_entry.get("pillaged"):
                        r_entry["pillaged"] = False
                elif imp == "ROAD":
                    if w.get("economy_version") != 6:
                        improvements.pop(str(pos), None)
                        improvements[pos] = dict(kind="ROAD", built_round=w["round"])
                    w.setdefault("roads", {})[str(pos)] = dict(civ=c, built_round=w["round"], pillaged=False)
                else:
                    improvements.pop(str(pos), None)
                    improvements[pos] = dict(kind=imp, built_round=w["round"])
            # Workshop: only the complementary action may follow. These flags
            # exist only in previews / within the turn, never in saved frames.
            if (u["k"] in ("Bauarbeiter", "Han-Pionier") and not u.get("workshop")
                    and not is_city_tile(w, u["p"])
                    and any(distance_on(w, u["p"], t["p"]) <= (2 if u["k"] == "Han-Pionier" else 1)
                            for t in owned(w, c, "cities").values())):
                if k == "MOVE":
                    if _can_build_on_tile(w, c, u["p"], borders(w)) and buildable(w, u["p"]):
                        u["workshop"] = "BUILD"
                        u["used"] = False
                elif _destinations(w, c, u, {other["p"] for other in w["units"].values() if other["c"] != c}):
                    u["workshop"] = "MOVE"
                    u["used"] = False
        elif k=="FOUND_CITY":
            pos = u["p"]
            improvements = w.get("improvements")
            if isinstance(improvements, dict):
                improvements.pop(pos, None)
                improvements.pop(str(pos), None)
            city(w,c,pos)
            del w["units"][a["unit"]]
        else:
            key,j = a["target"].split(":")
            v = w[key][j]
            damage = attack_damage(w, c, a)
            v["hp"] -= damage
            if v["hp"]<=0:
                if key=="units":
                    if v["c"]=="X":
                        f["gold"] += 3
                        _record_economy_receipt(w, c, "loot", 3)
                    naval.destroy_unit_and_cargo(w, j)
                else:
                    _capture_city(w, c, v)
    contracts.cleanup(w)
    remember(w, c)
    if k != "END_TURN":
        for side in sorted(w["civs"]):
            w["civs"][side]["known"] = contacts(w, side)
            register_diplomacy_contacts(w, side)

ADMIN_ACTION_TYPES = frozenset({
    "PRODUCE", "QUEUE", "PRIORITY", "CANCEL",
    "RESEARCH", "RESEARCH_TARGET", "SPECIALIST",
})


def legal_admin(w, c):
    """Legal civic management orders for realm ``c`` even during another realm's turn.

    Allows immediate city production changes, queue/priority/cancel, specialist
    reassignment, and research switching (preserving accumulated science).
    Never includes unit moves, attacks, founding, building, diplomacy, or END_TURN.
    """
    if w.get("winner") or c not in w.get("civs", {}):
        return []
    f = w["civs"][c]
    modern = civic.enabled(w)
    opts = []
    if modern:
        for order in civic.orders(w, c):
            if order["type"] in ("PRIORITY", "CANCEL", "SPECIALIST"):
                opts.append(order)
    unit_catalog = catalog(c)
    unique = unique_buildings_for(c)
    wonders_built = w.get("wonders_built", {})
    wonders = WONDERS | civic.WONDERS if modern else WONDERS
    buildings = BASIC_BUILDINGS | civic.BUILDINGS if modern else BASIC_BUILDINGS
    if sickness.enabled(w):
        buildings = {**sickness.BUILDINGS, **buildings}
    wonders_in_progress = {
        name for t in owned(w, c, "cities").values()
        for name in [t["build"], *t.get("queue", ())] if name in wonders
    }
    for j, t in owned(w, c, "cities").items():
        queued = list(t.get("queue", ()))
        can_queue = modern and bool(t["build"]) and len(queued) < 4
        candidates = []
        for k, (_, _gold, _, _, need) in unit_catalog.items():
            if is_water_unit(k) and not city_has_water_access(w, t):
                continue
            if not need or need in f["tech"]:
                candidates.append(k)
        for bname, (_bwork, _bgold, btech) in {**buildings, **unique}.items():
            if bname == "Hafen" and not naval.harbor_site(w, t):
                continue
            if (bname not in t.get("buildings", ())
                    and (not modern or civic.permitted(w, t, bname))
                    and (not sickness.enabled(w) or sickness.permitted(t, bname))
                    and (not btech or btech in f["tech"])):
                candidates.append(bname)
        for wname, (_wwork, _wgold, wtech) in wonders.items():
            if (wname not in wonders_built
                    and (wname not in wonders_in_progress or wname == t["build"])
                    and (not modern or civic.permitted(w, t, wname))
                    and (not wtech or wtech in f["tech"])):
                candidates.append(wname)
        for item in candidates:
            if item != t["build"] and (item in unit_catalog or item not in queued):
                opts.append(dict(type="PRODUCE", city=j, item=item))
            if can_queue and item != t["build"] and item not in queued:
                opts.append(dict(type="QUEUE", city=j, item=item))
    for k, (_, deps) in tech_catalog(c, w).items():
        if k not in f["tech"] and set(deps) <= set(f["tech"]) and k != f["goal"]:
            opts.append(dict(type="RESEARCH", tech=k))
    return opts


def execute_civic_management(world, player, actions):
    """Apply validated civic management orders for ``player`` without ending any turn.

    Works identically during the player's own turn and during foreign/AI turns.
    Preserves ``w["active"]``, ``w["round"]``, unit flags, and accumulated ``science``.
    """
    if not isinstance(actions, list) or not (1 <= len(actions) <= 4):
        raise ValueError("1–4 Verwaltungsbefehle erforderlich")
    if world.get("winner"):
        raise ValueError("Partie ist bereits beendet")
    if player not in world.get("civs", {}):
        raise ValueError(f"Unbekanntes Reich: {player}")
    w = deepcopy(world)
    saved_active = w["active"]
    w["active"] = player
    try:
        for idx, a in enumerate(actions, 1):
            if not isinstance(a, dict) or a.get("type") not in ADMIN_ACTION_TYPES:
                raise ValueError(f"Aktion {idx} ist im Verwaltungsmodus nicht erlaubt: {a!r}")
            if any(type(a[key]) is not int for key in ("index", "delta", "to") if key in a):
                raise ValueError("Ganzzahl erwartet")
            if a["type"] == "PRODUCE":
                cid = a.get("city")
                item = a.get("item")
                own_cities = owned(w, player, "cities")
                if cid in own_cities:
                    town = own_cities[cid]
                    if town.get("build") == item:
                        # Idempotent re-selection of the already active persisted build.
                        continue
                    queued = list(town.get("queue", ()))
                    if civic.enabled(w) and item in queued:
                        promote = dict(type="PRIORITY", city=cid, index=queued.index(item) + 1)
                        if promote in legal_admin(w, player):
                            apply(w, player, promote)
                            continue
            if a not in legal_admin(w, player) and not _is_legal_research_target_for_civ(w, player, a):
                raise ValueError(f"Verwaltungsaktion {idx} {a!s} illegal."[:240])
            if a["type"] == "PRODUCE":
                town = w["cities"][a["city"]]
                if town.get("build") and town["build"] != a["item"]:
                    town["work"] = 0
            apply(w, player, a)
    finally:
        w["active"] = saved_active
    return w


class ActionValidator:
    @staticmethod
    def run(world,c,actions,complete=True):
        if not actions or len(actions)>9 or (complete and actions[-1]!=END):
            raise ValueError("1–9 Aktionen, END_TURN zuletzt")
        w = deepcopy(world)
        talked = set()
        for n,a in enumerate(actions,1):
            if isinstance(a, dict) and any(type(a[key]) is not int for key in ("index", "delta", "to") if key in a):
                raise ValueError("Ganzzahl erwartet")
            if isinstance(a, dict) and a.get("type") == "EMBARK":
                ok, reason = naval.can_embark(w, c, a.get("unit", ""), a.get("ship", ""))
                if not ok:
                    raise ValueError(reason)
            if isinstance(a, dict) and a.get("type") == "BUILD":
                unit = w["units"].get(a.get("unit"))
                if unit and unit["c"] == c and a.get("improvement") in ("MINE", "QUARRY") and w.get("economy_version") == 6:
                    p = unit["p"]
                    deposit = resources.resource(w, p)
                    works = resources.DEPOSIT_WORKS.get(deposit, ())
                    if deposit and a["improvement"] not in works and ("MINE" in works or "QUARRY" in works):
                        required = "Steinbruch" if "QUARRY" in works else "Bergwerk"
                        raise ValueError(f"{deposit} wird hier mit einem {required} erschlossen.")
                if unit and is_city_tile(w, unit["p"]):
                    raise ValueError(
                        "Auf einem Stadtfeld sind keine Bautrupp-Modernisierungen möglich; "
                        "Ressourcen dort sind automatisch erschlossen."
                    )
            if (a not in legal(w,c) and not is_legal_move_stack(w, c, a)
                    and not is_legal_research_target(w, c, a)) or (a==END and n!=len(actions)):
                reason = (attack_error(w, c, a) if isinstance(a, dict) and a.get("type") == "ATTACK"
                          else move_block_reason(w, c, a))
                if reason:
                    raise ValueError(f"Aktion {n} {a!s} illegal: {reason}"[:320])
                raise ValueError(f"Aktion {n} {a!s} illegal. Prüfe Belegung, Gold, Reichweite und Verbrauch. Streiche sie."[:320])
            if a["type"] in DIPLOMACY_ACTION_TYPES:
                if a["other"] in talked:
                    raise ValueError("Nur ein Kontakt je Nachbar pro Zug")
                talked.add(a["other"])
            for side in w["civs"]:
                w["civs"][side]["known"] = contacts(w,side)
            if complete and a==END and c in w["civs"]:
                w["civs"][c]["lastActions"] = deepcopy(actions[:-1])
            apply(w,c,a)
        return w
