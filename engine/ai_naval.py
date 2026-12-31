"""One deterministic fleet order from the active realm's legal action list."""
from collections import deque

from engine import resources
from engine.ai_sites import _unsafe_cells
from engine.game import (
    CIVILIAN_UNITS, borders, distance_on, unit_max_hp, improvement_at, neighbors, owned, pair, passable, sight, unit_can_enter,
)
from rules.catalog import is_water_unit


def fleet_project(w, c, mode, kinds, visible):
    """Cap peacetime construction at one gathering vessel and one ocean ferry."""
    sea = [p for p in visible if w["tiles"][p] == "Meer"]
    if not sea:
        return {}
    projects = {}
    if not any(k in kinds for k in ("Galeere", "Kriegsgaleone", "Trireme")) and any(
            u["p"] in visible and is_water_unit(u["k"]) and pair(c, u["c"]) in w["wars"]
            for u in w["units"].values()):
        projects.update(Kriegsgaleone=1, Galeere=2)
    if mode == "ATTACK" and any(c in war for war in w["wars"]) and "Großtransporter" not in kinds:
        if sum(k in ("Holkan", "Schütze", "Wache", "Katapult", "Makkabäer", "Unsterbliche") for k in kinds) >= 3:
            projects["Großtransporter"] = 4
    if mode == "EXPAND" and "Siedler" in kinds and "Großtransporter" not in kinds:
        projects["Großtransporter"] = 3
    if any(resources.marine_resource(w, p) for p in sea):
        if not any(k in kinds for k in ("Flussbarke", "Nil-Bote", "Großtransporter")):
            projects["Flussbarke"] = 4
        if "Hafen" not in kinds and not any("Hafen" in t.get("buildings", ())
                                            for t in owned(w, c, "cities").values()):
            projects["Hafen"] = 5
    return projects


def _route(w, c, ship, moves, visible, land, unsafe, goals):
    """Start with validated two-step moves and search known navigable waters."""
    start = ship["p"]
    paths = {q: moves[q] for q in sorted(moves) if q != start and q not in unsafe}
    queue = deque(paths)
    while queue:
        p = queue.popleft()
        if p in goals:
            return paths[p]
        for q in neighbors(w, p):
            if q == start or q in paths or q not in visible or q in unsafe:
                continue
            if q in land and land[q][1] != c:
                continue
            if unit_can_enter(w, c, ship["k"], q):
                queue.append(q)
                paths[q] = paths[p]
    return None


def _reinforce(w, c, target, fleet, visible, land, unsafe, options):
    """Ferry spare troops only to a visible front across a water barrier."""
    goals = {t["p"] for t in w["cities"].values() if t["p"] in visible
             and (not target or t["c"] == target) and pair(c, t["c"]) in w["wars"]}
    if not goals:
        return None

    def soldier(uid):
        u = w["units"][uid]
        return (u["k"] not in CIVILIAN_UNITS and not is_water_unit(u["k"])
                and u["hp"] * 2 > unit_max_hp(u) and not u.get("fortified"))

    def distance(p):
        return min(distance_on(w, p, q) for q in goals)

    # Work backwards over safe landing beaches, then use validated first hops.
    beaches = {p for p in visible - unsafe if passable(w, p) and 0 < distance(p) <= 2
               and (p not in land or pair(c, land[p][1]) in w["wars"])}
    for uid, ship in sorted(fleet.items()):
        cargo = ship.get("cargo_ids", ())
        if not cargo or not all(soldier(i) for i in cargo):
            continue
        landings = [a for a in options if a["type"] == "DISEMBARK_ALL" and a["ship"] == uid
                    and a["to"] in beaches]
        if landings:
            return min(landings, key=lambda a: (distance(a["to"]), a["to"]))
        moves = {a["to"]: a for a in options if a["type"] == "MOVE" and a["unit"] == uid}
        approaches = {q for p in beaches for q in neighbors(w, p)}
        move = _route(w, c, ship, moves, visible, land, unsafe, approaches)
        if move:
            return move
    if not beaches:
        return None
    for a in options:
        if a["type"] != "EMBARK" or not soldier(a["unit"]):
            continue
        ship = fleet[a["ship"]]
        start = w["units"][a["unit"]]["p"]
        if ship["k"] != "Großtransporter" or ship.get("cargo_ids") or start in unsafe or distance(start) <= 2:
            continue
        if str(start) in w["cities"] and not any(
                i != a["unit"] and u["p"] == start and not u.get("loaded_in")
                and not is_water_unit(u["k"]) and u["k"] not in CIVILIAN_UNITS
                for i, u in owned(w, c, "units").items()):
            continue
        # Do not board when the same landing area can be reached overland.
        reached = {start}
        queue = deque([start])
        while queue and not beaches.intersection(reached):
            for p in neighbors(w, queue.popleft()):
                if p in visible and p not in reached and passable(w, p):
                    reached.add(p)
                    queue.append(p)
        if not beaches.intersection(reached):
            moves = {m["to"]: m for m in options if m["type"] == "MOVE" and m["unit"] == a["ship"]}
            if _route(w, c, ship, moves, visible, land, unsafe, {q for p in beaches for q in neighbors(w, p)}):
                return a
    return None


def naval_action(w, c, options, mode="EXPAND", target=None):
    fleet = {i: u for i, u in owned(w, c, "units").items() if is_water_unit(u["k"])}
    if not fleet:
        return None
    visible = sight(w, c)
    towns = [t["p"] for t in owned(w, c, "cities").values()]
    for a in options:
        uid = a.get("unit")
        if uid not in fleet or fleet[uid].get("cargo_ids"):
            continue
        if a["type"] == "ATTACK" and a["target"].startswith("units:"):
            foe = w["units"][a["target"].split(":")[1]]
            if foe["p"] in visible and any(distance_on(w, foe["p"], p) <= 3 for p in towns):
                return a
    land = borders(w)
    unsafe = _unsafe_cells(w, c, visible)
    if mode == "ATTACK":
        order = _reinforce(w, c, target, fleet, visible, land, unsafe, options)
        if order:
            return order
    occupied = {u["p"] for u in w["units"].values() if not u.get("loaded_in")}
    sites = {p for p in visible - unsafe if p not in land and p not in occupied and passable(w, p)
             and all(distance_on(w, p, t) >= 3 for t in towns)}
    for a in options:
        if a["type"] == "DISEMBARK" and a["to"] in sites and w["units"][a["unit"]]["k"] == "Siedler":
            return a
    for uid, ship in sorted(fleet.items()):
        if not any(w["units"][i]["k"] == "Siedler" for i in ship.get("cargo_ids", ())):
            continue
        moves = {a["to"]: a for a in options if a["type"] == "MOVE" and a["unit"] == uid}
        coast = {q for p in sites for q in neighbors(w, p)}
        known = visible.union(w["civs"][c].get("explored", ()))
        frontier = {p for p in known if any(q not in known for q in neighbors(w, p))}
        for goals in (coast, frontier):
            move = _route(w, c, ship, moves, known, land, unsafe, goals)
            if move:
                return move
    if mode == "EXPAND":
        founders = {a["unit"] for a in options if a["type"] == "FOUND_CITY"}
        for a in options:
            if a["type"] != "EMBARK" or a["unit"] in founders or w["units"][a["unit"]]["k"] != "Siedler":
                continue
            ship = fleet[a["ship"]]
            if ship["k"] == "Großtransporter" and not ship.get("cargo_ids") and ship["p"] not in unsafe:
                return a
    for a in options:
        if a["type"] == "BUILD" and a["unit"] in fleet:
            return a
    deposits = {p for p in visible if resources.marine_resource(w, p) and not improvement_at(w, p)
                and (p not in land or land[p][1] == c)}
    for uid, ship in sorted(fleet.items()):
        if ship.get("cargo_ids") or ship["k"] not in ("Flussbarke", "Nil-Bote", "Großtransporter"):
            continue
        moves = {a["to"]: a for a in options if a["type"] == "MOVE" and a["unit"] == uid}
        move = _route(w, c, ship, moves, visible, land, unsafe, deposits)
        if move:
            return move
    return None
