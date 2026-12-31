"""Physical trade links. Never query yields, prices or inventories while tracing paths."""
from collections import deque
from itertools import combinations
from functools import lru_cache


def connections(w, c):
    from engine.game import pair, road_at
    from engine.naval import is_city_blockaded
    towns = w["cities"]
    roads = {int(p) for key in ("roads", "improvements") for p in w.get(key, {})
             if road_at(w, int(p))}
    ports = {key for key, t in towns.items() if {"Hafen", "Hafenlager"}.intersection(t.get("buildings", ()))
             and not t.get("harbor_pillaged") and not is_city_blockaded(w, t)} if w.get("network_version") else set()
    grid = w.get("grid") or {}
    # Cache only physical paths. Recompute eligible ports, ownership and wars
    # on every query so a blockade, capture or pillage takes effect immediately.
    edges = _paths(grid.get("layout"), grid.get("width"), grid.get("height"),
                   tuple((k, t["p"]) for k, t in towns.items()), frozenset(roads),
                   frozenset(ports), tuple(w["tiles"]) if len(ports) >= 2 else ())
    links = {}
    for a, b, kind in edges:
        sides = [towns[a]["c"], towns[b]["c"]]
        if c in sides and pair(*sides) not in w.get("wars", ()):
            links.setdefault((a, b), {"from": a, "to": b, "civs": sides, "kind": kind})
    return [links[k] for k in sorted(links)]


@lru_cache(maxsize=128)
def _paths(layout, width, height, positions, roads, ports, tiles):
    from engine.game import neighbors, water_tile
    w = dict(grid=dict(layout=layout, width=width, height=height), tiles=tiles)
    towns = dict(positions)
    edges = []
    for kind, nodes in (("road", roads), ("harbor", ports)):
        if not nodes or (kind == "harbor" and len(ports) < 2):
            continue
        cells = roads if kind == "road" else {p for p in range(len(w["tiles"])) if water_tile(w, p)}
        component = {}
        for start in sorted(cells):
            if start in component:
                continue
            component[start] = start
            queue = deque([start])
            while queue:
                for q in neighbors(w, queue.popleft()):
                    if q in cells and q not in component:
                        component[q] = start
                        queue.append(q)
        touches = {}
        for key in sorted(towns if kind == "road" else ports):
            p = towns[key]
            touches[key] = {component[q] for q in (p, *neighbors(w, p)) if q in component}
        for a, b in combinations(touches, 2):
            if touches[a] & touches[b]:
                edges.append((a, b, kind))
    return tuple(edges)


def home_network(w, c, links=None):
    """The oldest surviving town anchors national imports and exports."""
    owned = [key for key, town in w["cities"].items() if town["c"] == c]
    if len(owned) < 2:
        return set(owned)
    connected = {owned[0]}
    links = connections(w, c) if links is None else links
    while True:
        before = len(connected)
        for link in links:
            edge = {link["from"], link["to"]}
            if link["civs"] == [c, c] and connected & edge:
                connected.update(edge)
        if len(connected) == before:
            return connected


def connected(w, a, b):
    if not w.get("network_version"):
        return True
    links = connections(w, a)
    left = home_network(w, a, links)
    right = home_network(w, b)
    return any((r["from"] in left and r["to"] in right) or
               (r["from"] in right and r["to"] in left) for r in links)
