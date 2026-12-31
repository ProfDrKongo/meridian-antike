"""Deterministic worker orders on explored land in economy v6."""
from collections import deque
from heapq import heapify, heappop, heappush

from engine import game, resources


WORKERS = ("Bauarbeiter", "Han-Pionier")


def _road_gaps(w, towns, sites, roads):
    """Match road_trade_routes: a single connected road must touch both city rings.

    Search by missing segments first and length second. Never count the city
    tile as a bridge between two otherwise disconnected road components.
    """
    rings = {p: set(game.neighbors(w, p)) & sites for p in towns}
    best = None
    for start in sorted(towns):
        goals = {end: ring for end, ring in rings.items() if end > start and ring}
        if not goals:
            continue
        queue: list[tuple[int, int, tuple[int, ...]]] = [(int(q not in roads), 1, (q,)) for q in rings[start]]
        seen = set()
        # The starting ring can contain both existing roads and undeveloped tiles.
        heapify(queue)
        while queue and goals:
            gaps, length, path = heappop(queue)
            if best and (gaps, length) > best[:2]:
                break
            p = path[-1]
            if p in seen:
                continue
            seen.add(p)
            for end in list(goals):
                if p in goals[end]:
                    del goals[end]
                    if gaps:
                        candidate = (gaps, length, path)
                        if best is None or candidate < best:
                            best = candidate
            for q in game.neighbors(w, p):
                if q in sites and q not in seen:
                    heappush(queue, (gaps + int(q not in roads), length + 1, path + (q,)))
    return set(best[2]) - roads if best else set()


def _jobs(w, c, towns, visible, walkable, land):
    roads = {p for p in walkable if p in visible and game.road_at(w, p)}
    # Own roads are known even if the worker has moved out of sight.
    roads.update(int(key) for key, entry in w.get("roads", {}).items()
                 if entry.get("civ") == c and not entry.get("pillaged"))
    sites = walkable - towns.keys()
    if not w["rules"].get("allow_outside_borders", True):
        sites = {p for p in sites if p in roads or land.get(p, (None, None))[1] == c}
    gaps = _road_gaps(w, towns, sites, roads)
    jobs = {p: (3, "ROAD") for p in gaps}
    supply = resources.domestic(w, c)
    yields = {}
    for p in sorted(sites & visible):
        center, owner = land.get(p, (None, None))
        if owner != c and p not in gaps:
            continue
        choices = game.buildable(w, p)
        if "REPAIR" in choices:
            jobs[p] = (0, "REPAIR")
            continue
        if owner != c:
            continue
        deposit = resources.resource(w, p)
        matches = resources.DEPOSIT_WORKS.get(deposit, ())
        existing = game.improvement_at(w, p)
        if existing and (not matches or existing in matches):
            continue
        if center not in yields:
            yields[center] = game.income(w, towns[center])[:2]
        food, work = yields[center]
        hungry = food <= towns[center]["pop"] + 1
        slow = work < 5
        order = ("IRRIGATION", "FARM", "FISHERY", "ORCHARD", "PASTURE") if hungry else ()
        if slow:
            order += ("LUMBER_CAMP", "FARM", "MINE", "QUARRY")
        order += ("FARM", "LUMBER_CAMP", "MINE", "QUARRY", "TRADING_POST")
        kind = next((k for k in order + matches if k in choices and (not matches or k in matches)), None)
        if not kind:
            continue
        if hungry and kind in ("IRRIGATION", "FARM", "FISHERY", "ORCHARD", "PASTURE"):
            priority = 1
        elif slow and kind in ("LUMBER_CAMP", "FARM", "MINE", "QUARRY", "PASTURE"):
            priority = 1
        elif matches:
            priority = 4 if deposit in supply else 2
        else:
            priority = 5
        if p not in jobs or priority < jobs[p][0]:
            jobs[p] = (priority, kind)
    return jobs


def worker_action(w, c, options):
    """Return one legal build or move. Re-evaluate after a workshop action."""
    if w.get("economy_version") != 6:
        return None
    workers = {key: u for key, u in game.owned(w, c, "units").items()
               if not u.get("loaded_in") and u["k"] in WORKERS and not u["used"] and not u.get("fortified")}
    towns = {t["p"]: t for t in game.owned(w, c, "cities").values()}
    if not workers or not towns:
        return None
    visible = game.sight(w, c)
    land = game.borders(w)
    explored = visible | set(w["civs"][c].get("explored", ()))
    blocked = {u["p"] for u in w["units"].values() if u["c"] != c and u["p"] in visible}
    walkable = {p for p in explored if p not in blocked and game.passable(w, p)
                and (p not in visible or land.get(p, (None, c))[1] == c)}
    work_sites = walkable | {worker["p"] for worker in workers.values() if worker["p"] in blocked}
    jobs = _jobs(w, c, towns, visible, work_sites, land)
    if not jobs:
        return None
    ranked = []
    for uid, worker in sorted(workers.items()):
        start = worker["p"]
        actions = [a for a in options if a.get("unit") == uid]
        if start in jobs:
            priority, kind = jobs[start]
            build = next((a for a in actions if a["type"] == "BUILD" and a["improvement"] == kind), None)
            if build:
                ranked.append((priority, 0, uid, start, start, build))
            # After building, stay for a second job on this tile next turn.
            if worker.get("workshop") == "MOVE":
                continue
        # Seed the BFS with actual legal first moves, including road speed.
        moves = {a["to"]: a for a in actions if a["type"] == "MOVE" and a["to"] in walkable}
        frontier = deque((q, q, 1) for q in sorted(moves))
        seen = set(moves) | {start}
        while frontier:
            p, first, steps = frontier.popleft()
            if p in jobs:
                ranked.append((jobs[p][0], steps, uid, p, first, moves[first]))
            for q in game.neighbors(w, p):
                if q in walkable and q not in seen:
                    seen.add(q)
                    frontier.append((q, first, steps + 1))
    return min(ranked)[-1] if ranked else None
