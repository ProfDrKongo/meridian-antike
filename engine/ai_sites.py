"""Choose safe, productive sites using only currently visible cells."""
from collections import deque

from engine import resources
from engine.game import (
    CIVILIAN_UNITS, borders, distance_on, neighbors, owned, pair, passable, sight, terrain_yields,
)
from rules.catalog import UNITS


def _site_value(w, p, visible, land, towns):
    # A town works its centre and unclaimed neighbours. Do not count yields
    # already contributing to an existing town or deposits behind the fog.
    ring = [q for q in (p, *neighbors(w, p)) if q in visible and q not in land]
    food = work = deposits = 0
    terrain = set()
    for q in ring:
        terrain.add(w["tiles"][q])
        f, h, *_ = terrain_yields(w, q)
        food += f
        work += h
        deposit = resources.resource(w, q)
        if deposit:
            # Centre deposits are available immediately, without worker turns.
            deposits += (7 if deposit in resources.STRATEGIC else 4) + (9 if q == p else 0)
    distance = min((distance_on(w, p, t) for t in towns), default=3)
    spacing = -10 if distance < 3 else -3 * max(0, distance - 4)
    water = 6 * ("Fluss" in terrain) + 3 * ("Meer" in terrain)
    return 2 * min(food, 10) + min(work, 10) + water + deposits + spacing


def _unsafe_cells(w, c, visible):
    guards = [u["p"] for u in owned(w, c, "units").values() if not u.get("loaded_in") and u["k"] not in CIVILIAN_UNITS]
    unsafe = set()
    for u in w["units"].values():
        if u.get("loaded_in") or u["p"] not in visible or (u["c"] != "X" and pair(c, u["c"]) not in w["wars"]):
            continue
        reach = UNITS[u["k"]][3]
        if not reach:
            continue
        for p in visible:
            distance = distance_on(w, p, u["p"])
            if distance <= reach or (distance == reach + 1 and not any(
                    distance_on(w, p, g) <= 1 for g in guards)):
                unsafe.add(p)
    return unsafe


def settler_action(w, c, options):
    """Return one legal founding or movement option, without modifying the world."""
    settlers = {i: u["p"] for i, u in owned(w, c, "units").items()
                if not u.get("loaded_in") and u["k"] == "Siedler" and not u["used"]}
    if not settlers:
        return None
    visible = sight(w, c)
    land = borders(w)
    towns = [t["p"] for t in owned(w, c, "cities").values()]
    unsafe = _unsafe_cells(w, c, visible)
    occupied = {u["p"] for u in w["units"].values() if u["p"] in visible}
    blocked = {u["p"] for u in w["units"].values() if u["p"] in visible and u["c"] != c}
    for uid, start in sorted(settlers.items()):
        orders = [a for a in options if a.get("unit") == uid]
        found = next((a for a in orders if a["type"] == "FOUND_CITY"), None)
        moves = {a["to"]: a for a in orders if a["type"] == "MOVE" and a["to"] != start
                 and a["to"] in visible and a["to"] not in unsafe}
        if found and start not in unsafe:
            # Commit once clear of the parent's working ring. Chasing every
            # newly revealed resource can otherwise delay founding indefinitely.
            if all(distance_on(w, start, t) >= 3 for t in towns):
                return found

        # Seed the search with legal first hops, including two-tile road moves.
        paths = {q: (1, q) for q in sorted(moves)}
        frontier = deque(paths)
        while frontier:
            p = frontier.popleft()
            steps, first = paths[p]
            for q in neighbors(w, p):
                if q == start or q in paths or q not in visible or q in blocked or q in unsafe:
                    continue
                if (q in land and land[q][1] != c) or not passable(w, q):
                    continue
                paths[q] = (steps + 1, first)
                frontier.append(q)

        if found and start not in unsafe:
            paths[start] = (0, start)
        sites = [p for p in paths if p == start or (p not in land and p not in occupied)]
        if sites:
            # Progress towards the nearest legal frontier first. Re-scoring
            # distant deposits after every step caused 18 <-> 36 on seed 43.
            # From a legal site, allow only a final step to a wider spacing.
            if start in sites:
                sites = [p for p in sites if p == start or (
                    paths[p][0] == 1 and all(distance_on(w, p, t) >= 3 for t in towns))]
            else:
                nearest = min(paths[p][0] for p in sites)
                sites = [p for p in sites if paths[p][0] == nearest]

            def rank(p):
                turns, _ = paths[p]
                return (6 * turns - _site_value(w, p, visible, land, towns), turns, p)

            best = min(sites, key=rank)
            return found if best == start else moves[paths[best][1]]
        if start in unsafe and moves:
            return moves[min(moves, key=lambda p: (min(
                (distance_on(w, p, t) for t in towns), default=0), p))]
    return None
