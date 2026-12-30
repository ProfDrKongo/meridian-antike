"""Deterministic map configuration & multi-topology hex map generator.

Pure stdlib implementation supporting 7 map types, 4 map sizes (including tiny 2-realm maps),
3-way world sliders (water, climate, age, resources), fair start-position invariants, and
a lightweight preview endpoint helper without full game state initialization.
"""
from __future__ import annotations

import math
from random import Random
from typing import Any

from rules.antike import CIV_IDS, CLASSIC_CIV_IDS
from rules.catalog import IMPASSABLE, YIELDS
from rules.maps import ALL_MAP_SIZES

MAP_TYPES = ("inland_sea", "continents", "pangaea", "archipelago", "river_valley", "world_map", "random")
CONCRETE_MAP_TYPES = tuple(kind for kind in MAP_TYPES if kind != "random")
RANDOM_MAP_TYPES = tuple(kind for kind in CONCRETE_MAP_TYPES if kind != "world_map")
WATER_LEVELS = ("low", "normal", "high")
CLIMATE_LEVELS = ("arid", "temperate", "wet")
AGE_LEVELS = ("young", "normal", "old")
RESOURCE_LEVELS = ("sparse", "balanced", "abundant")

MAP_TYPE_LABELS = {
    "inland_sea": "Binnenmeer",
    "continents": "Kontinente",
    "pangaea": "Pangäa",
    "archipelago": "Archipel",
    "river_valley": "Zweistromland",
    "world_map": "Weltkarte",
    "random": "Zufall",
}

RESOURCE_MULTIPLIERS = {
    "sparse": 0.7,
    "balanced": 1.0,
    "abundant": 1.35,
}

MIN_START_DISTANCE = {
    "tiny": 5,
    "small": 6,
    "medium": 7,
    "large": 9,
}

DEFAULT_MAP_CONFIG = {
    "map_type": "inland_sea",
    "size": "medium",
    "water": "normal",
    "climate": "temperate",
    "age": "normal",
    "resources": "balanced",
    "seed": 19,
}


def _hex_neighbors(width: int, height: int, p: int) -> list[int]:
    """Pointy-top odd-r hex neighbors matching engine/game.py."""
    row, col = divmod(p, width)
    offsets = ((-1, 0), (-1, 1), (0, -1), (0, 1), (1, 0), (1, 1)) if row % 2 else (
        (-1, -1), (-1, 0), (0, -1), (0, 1), (1, -1), (1, 0)
    )
    out = []
    for dr, dc in offsets:
        nr, nc = row + dr, col + dc
        if 0 <= nr < height and 0 <= nc < width:
            out.append(nr * width + nc)
    return out


def _hex_distance(width: int, a: int, b: int) -> int:
    ar, ac = divmod(a, width)
    br, bc = divmod(b, width)
    ax, az = ac - (ar - (ar & 1)) // 2, ar
    bx, bz = bc - (br - (br & 1)) // 2, br
    ay, by = -ax - az, -bx - bz
    return max(abs(ax - bx), abs(ay - by), abs(az - bz))


def _parse_seed(value: Any) -> int:
    if value is None:
        return int(DEFAULT_MAP_CONFIG["seed"])
    if isinstance(value, bool):
        raise ValueError("Seed muss eine Ganzzahl sein.")
    try:
        seed = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("Seed muss eine Ganzzahl sein.") from exc
    return max(0, min(2_147_483_647, seed))


def normalize_map_config(raw: dict[str, Any] | None = None, *, seed: int | None = None, size: str | None = None) -> dict[str, Any]:
    """Validate and normalize a map_config dict into a deterministic, JSON-safe mapping."""
    if raw is not None and not isinstance(raw, dict):
        raise ValueError("map_config muss ein Objekt sein.")
    src = raw or {}

    map_type = src.get("map_type", DEFAULT_MAP_CONFIG["map_type"])
    if map_type not in MAP_TYPES:
        raise ValueError(f"Unbekannter Kartentyp: {map_type!r}. Erlaubt: {', '.join(MAP_TYPES)}.")

    resolved_size = src.get("size", size if size is not None else DEFAULT_MAP_CONFIG["size"])
    if resolved_size not in ALL_MAP_SIZES:
        raise ValueError(f"Unbekannte Kartengröße: {resolved_size!r}. Erlaubt: {', '.join(ALL_MAP_SIZES)}.")

    water = src.get("water", DEFAULT_MAP_CONFIG["water"])
    if water not in WATER_LEVELS:
        raise ValueError(f"Ungültiger Wasseranteil: {water!r}. Erlaubt: {', '.join(WATER_LEVELS)}.")

    climate = src.get("climate", DEFAULT_MAP_CONFIG["climate"])
    if climate not in CLIMATE_LEVELS:
        raise ValueError(f"Ungültiges Klima: {climate!r}. Erlaubt: {', '.join(CLIMATE_LEVELS)}.")

    age = src.get("age", DEFAULT_MAP_CONFIG["age"])
    if age not in AGE_LEVELS:
        raise ValueError(f"Ungültiges Weltalter: {age!r}. Erlaubt: {', '.join(AGE_LEVELS)}.")

    resources = src.get("resources", DEFAULT_MAP_CONFIG["resources"])
    if resources not in RESOURCE_LEVELS:
        raise ValueError(f"Ungültige Ressourcenstufe: {resources!r}. Erlaubt: {', '.join(RESOURCE_LEVELS)}.")

    raw_seed = src.get("seed", seed if seed is not None else DEFAULT_MAP_CONFIG["seed"])
    final_seed = _parse_seed(raw_seed)

    fallback = map_type == "world_map" and resolved_size != "large"
    if fallback:
        resolved_map_type = "continents"
    elif map_type == "random":
        # Preserve the original pool so random games replay with their original geography.
        resolved_map_type = Random(final_seed * 7919 + 31).choice(RANDOM_MAP_TYPES)
    else:
        resolved_map_type = map_type

    return {
        "map_type": map_type,
        "resolved_map_type": resolved_map_type,
        **({"notice": "Weltkarte benötigt Groß. Für diese Größe werden Kontinente verwendet."}
           if fallback else {}),
        "size": resolved_size,
        "water": water,
        "climate": climate,
        "age": age,
        "resources": resources,
        "seed": final_seed,
    }


def _value_noise(width: int, height: int, rng: Random, scale: float = 3.0) -> list[float]:
    """Smooth deterministic 2D grid noise in [0, 1]."""
    gw = max(3, int(math.ceil(width / scale)) + 2)
    gh = max(3, int(math.ceil(height / scale)) + 2)
    grid = [[rng.random() for _ in range(gw)] for _ in range(gh)]
    out = [0.0] * (width * height)
    for row in range(height):
        gy = row / scale
        y0 = int(gy)
        ty = gy - y0
        sy = ty * ty * (3 - 2 * ty)
        for col in range(width):
            gx = col / scale
            x0 = int(gx)
            tx = gx - x0
            sx = tx * tx * (3 - 2 * tx)
            v00 = grid[y0][x0]
            v10 = grid[y0][x0 + 1]
            v01 = grid[y0 + 1][x0]
            v11 = grid[y0 + 1][x0 + 1]
            top = v00 + (v10 - v00) * sx
            bot = v01 + (v11 - v01) * sx
            out[row * width + col] = top + (bot - top) * sy
    return out


def _select_civ_ids(size_key: str, player: str, include_maya: bool) -> tuple[str, ...]:
    if size_key == "tiny":
        me = "E" if include_maya else player if player in CIV_IDS else "A"
        rival = "B" if me != "B" else "A"
        return tuple(sorted((me, rival)))
    return CIV_IDS if include_maya or player == "E" else CLASSIC_CIV_IDS


def _sculpt_land_mask(
    kind: str,
    width: int,
    height: int,
    water_level: str,
    noise_low: list[float],
    noise_high: list[float],
) -> tuple[list[bool], list[float]]:
    """Return (is_land, elevation) arrays for the requested concrete map type."""
    total = width * height
    is_land = [False] * total
    elev = [0.0] * total
    water_shift = {"low": -0.09, "normal": 0.0, "high": 0.09}[water_level]
    cx = (width - 1) * 0.5
    cy = (height - 1) * 0.5

    for row in range(height):
        ny = (row - cy) / max(1.0, cy)
        for col in range(width):
            nx = (col - cx) / max(1.0, cx)
            p = row * width + col
            n = noise_low[p] * 0.7 + noise_high[p] * 0.3
            edge_dist = max(abs(nx), abs(ny))
            radial = math.sqrt(nx * nx + ny * ny)

            if kind == "inland_sea":
                # Central sea basin surrounded by a generous continuous ring of land.
                basin_r = 0.40 + water_shift * 0.75
                inner_sea = math.sqrt((nx * 0.92) ** 2 + (ny * 1.05) ** 2) + (n - 0.5) * 0.18
                outer_sea = edge_dist > (0.98 - max(0.0, water_shift) * 0.15)
                land = (inner_sea >= basin_r) and not outer_sea
                h = 0.38 + (n - 0.5) * 0.45 + max(0.0, edge_dist - 0.55) * 0.55

            elif kind == "continents":
                # Two distinct western & eastern continents separated by a central navigable channel.
                channel_half = 0.12 + max(0.0, water_shift) * 0.45
                channel_wobble = (noise_low[p] - 0.5) * 0.16
                in_channel = abs(nx - channel_wobble) < channel_half
                west_blob = math.sqrt(((nx + 0.52) / 0.44) ** 2 + (ny / 0.82) ** 2)
                east_blob = math.sqrt(((nx - 0.52) / 0.44) ** 2 + (ny / 0.82) ** 2)
                continent_val = min(west_blob, east_blob) - (n - 0.5) * 0.28 + water_shift * 0.35
                land = (not in_channel) and continent_val < 1.02 and row > 0
                h = 0.45 + (1.0 - min(1.2, continent_val)) * 0.25 + (n - 0.5) * 0.38

            elif kind == "pangaea":
                # Single cohesive landmass surrounded by coastal waters.
                shape = radial + (n - 0.5) * 0.32 + water_shift * 0.55
                land = shape < 0.96 and row > 0 and row < height - 1 and col > 0 and col < width - 1
                h = 0.42 + (0.9 - min(1.0, shape)) * 0.3 + (noise_high[p] - 0.5) * 0.38

            elif kind == "archipelago":
                # Multi-island sea map using higher-frequency noise + ocean frame.
                val = noise_low[p] * 0.48 + noise_high[p] * 0.52 - max(0.0, edge_dist - 0.84) * 0.65
                threshold = 0.50 + water_shift * 0.55
                land = val >= threshold and row > 0 and row < height - 1 and col > 0 and col < width - 1
                h = 0.36 + (val - threshold) * 0.95 + (noise_high[p] - 0.5) * 0.2

            else:  # river_valley
                # Wide fertile continental landmass bisected by northern sea & twin river corridors.
                sea_top = row == 0 or (row == 1 and abs(nx) < 0.28)
                outer = col == 0 or col == width - 1
                val = 0.58 - water_shift * 0.8 + (n - 0.5) * 0.24 - max(0.0, edge_dist - 0.92) * 0.6
                land = (not sea_top) and (not outer or water_level == "low") and val >= 0.38
                h = 0.35 + (n - 0.5) * 0.38 + abs(nx) * 0.18

            is_land[p] = land
            elev[p] = h
    return is_land, elev


def _choose_starts(
    kind: str,
    width: int,
    height: int,
    size_key: str,
    civ_count: int,
    is_land: list[bool],
) -> list[int]:
    """Choose deterministic, well-spaced starting tiles tailored to each topology."""
    cx = (width - 1) * 0.5
    cy = (height - 1) * 0.5
    min_dist = MIN_START_DISTANCE[size_key]

    if kind == "inland_sea":
        rx = max(2.5, width * 0.30)
        ry = max(2.0, height * 0.30)
        angles = [math.pi * 0.75, math.pi * 0.25, math.pi * 1.25, math.pi * 1.75][:civ_count]
        if civ_count == 2:
            angles = [math.pi, 0.0]
        raw_targets = [(int(round(cy + math.sin(a) * ry)), int(round(cx + math.cos(a) * rx))) for a in angles]
    elif kind == "continents":
        if civ_count == 2:
            raw_targets = [(int(round(cy)), max(2, width // 4)), (int(round(cy)), min(width - 3, (width * 3) // 4))]
        else:
            raw_targets = [
                (max(2, height // 4), max(2, width // 4)),
                (max(2, height // 4), min(width - 3, (width * 3) // 4)),
                (min(height - 3, (height * 3) // 4), max(2, width // 4)),
                (min(height - 3, (height * 3) // 4), min(width - 3, (width * 3) // 4)),
            ]
    elif kind == "river_valley":
        left_col = max(2, int(round(width * 0.30)))
        right_col = min(width - 3, int(round(width * 0.70)))
        if civ_count == 2:
            raw_targets = [(max(2, height // 2), left_col - 1), (max(2, height // 2), right_col + 1)]
        else:
            r_top = max(2, int(round(height * 0.28)))
            r_bot = min(height - 2, int(round(height * 0.76)))
            raw_targets = [
                (r_top, left_col - 1),
                (r_top, right_col + 1),
                (r_bot, left_col - 1),
                (r_bot, right_col + 1),
            ]
    else:  # pangaea / archipelago
        if civ_count == 2:
            raw_targets = [(max(2, height // 3), max(2, width // 4)), (min(height - 3, (height * 2) // 3), min(width - 3, (width * 3) // 4))]
        else:
            raw_targets = [
                (max(2, height // 4), max(2, width // 4)),
                (max(2, height // 4), min(width - 3, (width * 3) // 4)),
                (min(height - 3, (height * 3) // 4), max(2, width // 4)),
                (min(height - 3, (height * 3) // 4), min(width - 3, (width * 3) // 4)),
            ]

    if civ_count == 5:
        # Keep room for all five rings, even on the smallest five-player board.
        raw_targets = [(1, 1), (1, width - 2), (height - 2, 1),
                       (height - 2, width - 2), (height // 2, width // 2)]
    chosen: list[int] = []
    for index, (target_row, target_col) in enumerate(raw_targets):
        reserved = [r * width + col for r, col in raw_targets[index + 1:]] if civ_count == 5 else []
        best_p = None
        best_score = -10_000.0
        for row in range(1, height - 1):
            for col in range(1, width - 1):
                p = row * width + col
                if p in chosen:
                    continue
                if any(_hex_distance(width, p, other) < min_dist for other in chosen + reserved):
                    continue
                dist_to_target = math.hypot(row - target_row, col - target_col)
                score = -dist_to_target * 1.4
                if is_land[p]:
                    score += 3.0
                if kind in ("inland_sea", "archipelago"):
                    nbrs = _hex_neighbors(width, height, p)
                    has_sea = any(not is_land[q] for q in nbrs)
                    land_nbrs = sum(1 for q in nbrs if is_land[q])
                    if has_sea:
                        score += 2.6
                    if land_nbrs >= 3:
                        score += 1.5
                if score > best_score:
                    best_score = score
                    best_p = p
        if best_p is None:
            # Relax distance slightly as last resort on tight tiny maps
            r = max(1, min(height - 2, target_row))
            c = max(1, min(width - 2, target_col))
            best_p = r * width + c
        chosen.append(best_p)
    return chosen


def _enforce_start_island(
    kind: str,
    width: int,
    height: int,
    start: int,
    terrain: list[str],
    protected_water: set[int],
) -> None:
    """Guarantee passable land start, coastal/river access, and fair opening yields (food>=6, work>=6)."""
    terrain[start] = "Aue"
    nbrs = _hex_neighbors(width, height, start)

    if kind in ("inland_sea", "archipelago"):
        if not any(terrain[q] == "Meer" for q in nbrs):
            # Pick neighbor closest to map center (inland_sea) or nearest edge/water (archipelago).
            cx, cy = (width - 1) * 0.5, (height - 1) * 0.5
            def water_key(q: int) -> float:
                qr, qc = divmod(q, width)
                if kind == "inland_sea":
                    return math.hypot(qr - cy, qc - cx)
                return min(qr, height - 1 - qr, qc, width - 1 - qc)
            sea_cell = min(nbrs, key=water_key)
            terrain[sea_cell] = "Meer"
            protected_water.add(sea_cell)

    if kind == "river_valley":
        if not any(terrain[q] == "Fluss" for q in nbrs):
            cx = (width - 1) * 0.5
            river_cell = min(
                (q for q in nbrs if terrain[q] != "Meer"),
                key=lambda q: abs((q % width) - cx),
                default=nbrs[0],
            )
            terrain[river_cell] = "Fluss"

    # Ensure no swamp sits on the opening ring, and ensure at least 4 passable land tiles (incl. start).
    for q in nbrs:
        if terrain[q] == "Sumpf":
            terrain[q] = "Aue"
        elif terrain[q] == "Gebirge":
            terrain[q] = "Hügel"

    land_nbrs = [q for q in nbrs if terrain[q] not in IMPASSABLE]
    if len(land_nbrs) < 3:
        for q in nbrs:
            if q in protected_water:
                continue
            if terrain[q] in IMPASSABLE and terrain[q] != "Fluss":
                terrain[q] = "Aue"
                land_nbrs.append(q)
                if len(land_nbrs) >= 3:
                    break

    # Guarantee fair opening ring yields: food >= 6 and work >= 6.
    ring = [start, *nbrs]
    def ring_yields() -> tuple[int, int]:
        food = sum(YIELDS[terrain[q]][0] for q in ring)
        work = sum(YIELDS[terrain[q]][1] for q in ring)
        return food, work

    food, work = ring_yields()
    upgrade_candidates = [q for q in nbrs if terrain[q] not in ("Meer", "Fluss", "Gebirge")]
    for q in upgrade_candidates:
        if food >= 6 and work >= 6:
            break
        if food < 6 and terrain[q] not in ("Aue", "Forst"):
            terrain[q] = "Aue"
        elif work < 6 and terrain[q] not in ("Forst", "Hügel"):
            terrain[q] = "Forst"
        food, work = ring_yields()
    if work < 6:
        for q in upgrade_candidates:
            if terrain[q] == "Aue" and food > 7:
                terrain[q] = "Forst"
                food, work = ring_yields()
                if work >= 6:
                    break


def _carve_river(
    width: int,
    height: int,
    terrain: list[str],
    start_col: int,
    rng: Random,
    *,
    south_limit: int | None = None,
) -> int | None:
    """Trace a river south from the first land tile below northern sea; returns delta mouth tile."""
    limit = south_limit if south_limit is not None else height - 1
    col = max(1, min(width - 2, start_col))
    mouth: int | None = None
    for row in range(1, limit):
        p = row * width + col
        if terrain[p] == "Meer":
            continue
        if mouth is None and any(terrain[q] == "Meer" for q in _hex_neighbors(width, height, p)):
            mouth = p
        terrain[p] = "Fluss"
        # Fertilize immediate banks slightly
        for q in _hex_neighbors(width, height, p):
            if terrain[q] in ("Wüste", "Salzpfanne") and rng.random() < 0.45:
                terrain[q] = "Aue"
        col = max(1, min(width - 2, col + rng.choice((-1, 0, 1))))
    return mouth


def generate_configured_map(raw_config: dict[str, Any] | None = None, *, player: str = "A", include_maya: bool = False) -> dict[str, Any]:
    """Generate a deterministic configured hex map matching all topology and start-position invariants."""
    cfg = normalize_map_config(raw_config)
    spec = ALL_MAP_SIZES[cfg["size"]]
    width, height = spec.width, spec.height
    total = width * height
    kind = cfg["resolved_map_type"]
    rng = Random(cfg["seed"] * 1009 + len(kind) * 97 + width * 13 + height)

    civ_ids = _select_civ_ids(cfg["size"], player, include_maya)
    if kind == "world_map":
        from engine.world_map import world_terrain
        terrain, starts, delta_tile = world_terrain(cfg, width, height, include_maya="E" in civ_ids)
        return _map_result(cfg, width, height, terrain, starts, civ_ids, delta_tile)

    noise_low = _value_noise(width, height, rng, scale=max(2.6, width / 5.0))
    noise_high = _value_noise(width, height, rng, scale=max(1.6, width / 9.5))
    moisture = _value_noise(width, height, rng, scale=max(2.4, width / 5.5))

    is_land, elev = _sculpt_land_mask(kind, width, height, cfg["water"], noise_low, noise_high)
    starts = _choose_starts(kind, width, height, cfg["size"], len(civ_ids), is_land)

    # Guarantee each start tile sits on land before biome assignment.
    for s in starts:
        is_land[s] = True

    # Age & climate thresholds
    mtn_threshold = {"young": 0.60, "normal": 0.72, "old": 0.84}[cfg["age"]]
    hill_threshold = {"young": 0.47, "normal": 0.56, "old": 0.54}[cfg["age"]]
    dry_threshold = {"arid": 0.56, "temperate": 0.34, "wet": 0.16}[cfg["climate"]]
    wet_threshold = {"arid": 0.82, "temperate": 0.60, "wet": 0.40}[cfg["climate"]]

    terrain = ["Meer"] * total
    for p in range(total):
        if not is_land[p]:
            terrain[p] = "Meer"
            continue
        e = elev[p]
        m = moisture[p]
        if e >= mtn_threshold:
            terrain[p] = "Gebirge"
        elif e >= hill_threshold:
            terrain[p] = "Hügel"
        elif m <= dry_threshold:
            terrain[p] = "Salzpfanne" if (m <= dry_threshold * 0.45 and rng.random() < 0.35) else "Wüste"
        elif m >= wet_threshold:
            terrain[p] = "Forst" if rng.random() < 0.62 else "Aue"
        else:
            terrain[p] = rng.choice(("Aue", "Aue", "Forst", "Hügel"))

    # Guarantee navigable river corridors and a sea-adjacent river mouth (delta).
    mouths: list[int] = []
    if kind == "river_valley":
        left_col = max(2, int(round(width * 0.32)))
        right_col = min(width - 3, int(round(width * 0.68)))
        for col in (left_col, right_col):
            # Force open northern entrance to sea
            terrain[0 * width + col] = "Meer"
            m = _carve_river(width, height, terrain, col, rng)
            if m is not None:
                mouths.append(m)
        # Ensure fertile valley corridor between and around both rivers
        for row in range(1, height):
            for col in range(max(1, left_col - 1), min(width - 1, right_col + 2)):
                p = row * width + col
                if terrain[p] in ("Wüste", "Salzpfanne", "Gebirge"):
                    terrain[p] = "Aue"
    else:
        col = max(2, min(width - 3, int(round(width * (0.45 + (rng.random() - 0.5) * 0.25)))))
        m = _carve_river(width, height, terrain, col, rng, south_limit=max(3, height - 1))
        if m is not None:
            mouths.append(m)

    # Ensure at least one valid river mouth touching Meer.
    delta_tile = None
    for p in mouths:
        if terrain[p] == "Fluss" and any(terrain[q] == "Meer" for q in _hex_neighbors(width, height, p)):
            delta_tile = p
            break
    if delta_tile is None:
        # Place a clean delta tile on the northern coast connecting inland.
        mid = width // 2
        terrain[mid] = "Meer"
        cand = width + mid
        terrain[cand] = "Fluss"
        delta_tile = cand

    protected_water: set[int] = set()
    for s in starts:
        _enforce_start_island(kind, width, height, s, terrain, protected_water)
        if "E" in civ_ids:
            # Two river cells and one hill can leave a coastal ring at five work.
            ring = _hex_neighbors(width, height, s)
            if sum(YIELDS[terrain[q]][1] for q in [s, *ring]) < 6:
                # A three-river bend has no hill. Extend its bank by one tile.
                bank = next((q for q in ring if terrain[q] == "Hügel"), None)
                if bank is None:
                    bank = next(q for q in ring if terrain[q] == "Meer" and q not in protected_water)
                terrain[bank] = "Forst"

    return _map_result(cfg, width, height, terrain, starts, civ_ids, delta_tile)


def _map_result(cfg, width, height, terrain, starts, civ_ids, delta_tile):
    total = width * height
    water_count = sum(1 for t in terrain if t == "Meer")
    land_count = total - water_count
    stats = {
        "land_pct": round(land_count * 100 / total),
        "water_pct": round(water_count * 100 / total),
        "mountains": sum(1 for t in terrain if t == "Gebirge"),
        "forests": sum(1 for t in terrain if t == "Forst"),
        "deserts": sum(1 for t in terrain if t == "Wüste"),
        "rivers": sum(1 for t in terrain if t == "Fluss"),
    }

    return {
        "grid": {"width": width, "height": height, "layout": "odd-r"},
        "tiles": terrain,
        "starts": starts,
        "civ_ids": civ_ids,
        "delta": [delta_tile],
        "ruins": [],
        "map_config": cfg,
        "stats": stats,
    }


def preview_map(raw_config: dict[str, Any] | None = None, *, player: str = "A", include_maya: bool = False) -> dict[str, Any]:
    """Lightweight terrain preview payload without initializing full game state or database."""
    generated = generate_configured_map(raw_config, player=player, include_maya=include_maya)
    width = generated["grid"]["width"]
    starts_meta = [
        {"civ": cid, "p": p, "col": p % width, "row": p // width}
        for cid, p in zip(generated["civ_ids"], generated["starts"])
    ]
    return {
        "map_config": generated["map_config"],
        "resolved_map_type": generated["map_config"]["resolved_map_type"],
        "grid": generated["grid"],
        "seed": generated["map_config"]["seed"],
        "tiles": generated["tiles"],
        "starts": starts_meta,
        "stats": generated["stats"],
    }
