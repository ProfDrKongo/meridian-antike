"""Translate an Ollama strategy into reproducible, legal engine actions."""
from collections import deque
from copy import deepcopy

from engine import contracts, resources
from engine.game import (
    ActionValidator, apply, borders, contacts, distance_on, is_city_tile, is_legal_research_target,
    legal, nearby_on, neighbors, owned, pair, sight, passable, economy_summary,
)
from rules.antike import SPECIAL, WONDERS
from rules.high_cultures import MONUMENTS, PROJECTS
from rules.catalog import END

MODES = ("EXPAND", "ATTACK", "DEFEND", "RESEARCH", "DIPLOMACY", "IDLE")
SCOUTS = ("Bote", "Nil-Bote", "Königsbote")
PROFITABLE_BASIC_GOLD = {"Markt": 2, "Satrapenpalast": 2, "Lehrhaus": 1}
LARGE_MAP_UPGRADES = (
    "Brunnen", "Große Bibliothek", "Große Pyramiden", "Großer Leuchtturm",
    "Hängende Gärten", "Apadana von Persepolis", "Seidenstraßen-Tor",
    "Große Mauer", "Terrakotta-Armee", "Kaiserliches Observatorium",
    "Königlicher Garten", "Tempel von Karnak", "Tempel von Jerusalem",
    "Monumentales Wasserwerk", "Kornspeicher", "Speicherhof", "Werkstatt",
    "Heilhaus", "Bibliothek", "Archiv", "Schreibschule", "Aquädukt",
    "Zisterne", "Abwasserkanal", "Badeanlage", "Theater", "Festplatz",
    "Heiligtum", "Tempel", "Versammlungshalle", "Gerichtshaus", "Lagerhaus",
    "Hafenlager", "Töpferei", "Entwässerung", "Kaserne", "Stadtmauer",
    "Wachturm",
)


def _active(plan, turn):
    return (isinstance(plan, dict)
            and set(plan) == {"mode", "target", "expires_turn"}
            and plan["mode"] in MODES
            and (plan["target"] is None or isinstance(plan["target"], str))
            and type(plan["expires_turn"]) is int and plan["expires_turn"] > turn)


def _incoming(w, c):
    incoming = [[sender, mode] for sender, recipient, mode in w["offers"] if recipient == c]
    incoming.extend([deal["seller"], "DEAL", deal["give"], deal["take"], deal["until"]]
                    for deal in w.get("contracts", ())
                    if deal["buyer"] == c and not deal["active"] and deal["until"] > w["round"])
    return sorted(incoming)


def needs_strategy(w, c):
    if not _active(w.get("plans", {}).get(c), w["round"]):
        return True
    if any(c in war for war in w["wars"]):
        return True
    previous = w.get("strategy_observations", {}).get(c, {})
    return bool(
        set(previous.get("cities", ())) - owned(w, c, "cities").keys()
        or set(contacts(w, c)) - set(previous.get("contacts", w["civs"][c]["known"]))
        or any(offer not in previous.get("offers", ()) for offer in _incoming(w, c))
    )


def apply_plan(w, c, plan, actions):
    """Common commit path for live decisions and replay, without model calls."""
    if not _active(plan, w["round"]):
        raise ValueError("Invalid or expired strategy")
    result = ActionValidator.run(w, c, actions)
    result.setdefault("plans", {})[c] = dict(plan)
    # A contact discovered by moving has not yet been seen by the strategist.
    # A newly founded city, however, must count if it falls before our next turn.
    result.setdefault("strategy_observations", {})[c] = dict(
        contacts=contacts(w, c), cities=sorted(owned(result, c, "cities")),
        offers=_incoming(result, c),
    )
    return result


def _diplomacy(w, c, mode, target, options):
    if mode == "ATTACK":
        # Do not open an unrelated front or declare war without an explicit target.
        return next((a for a in options if a["other"] == target and a["mode"] == "WAR"), None)
    if mode == "DIPLOMACY":
        incoming = _incoming(w, c)
        return min((a for a in options if a["mode"] in ("PEACE", "TRADE")),
                   key=lambda a: ([a["other"], a["mode"]] not in incoming,
                                  a["other"] != target, a["mode"] != "PEACE", a["other"]),
                   default=None)


def _basic_production(w, c, mode, options):
    special = SPECIAL[c]
    units = owned(w, c, "units").values()
    towns = owned(w, c, "cities").values()
    items = []
    if mode == "EXPAND" and not (any(u["k"] == "Siedler" for u in units)
                                 or any(t["build"] == "Siedler" for t in towns)):
        items.append("Siedler")
    if mode in ("ATTACK", "DEFEND") and len(units) < 3 * len(towns) + 2:
        items.extend([special["unit"], "Schütze", "Wache"])
    items.append(special["building"])
    return min((a for a in options if a["item"] in items),
               key=lambda a: (items.index(a["item"]), a["city"]), default=None)


def _visible_leader(w, c):
    """Only count rival cities in current sight. A tie is not a lead."""
    visible = sight(w, c)
    counts = {}
    for town in w["cities"].values():
        owner = town["c"]
        if owner != c and owner in w["civs"] and town["p"] in visible:
            counts[owner] = counts.get(owner, 0) + 1
    ahead = [side for side in counts if counts[side] > len(owned(w, c, "cities"))]
    return min(ahead, key=lambda side: (-counts[side], side), default=None)


def _production(w, c, mode, options):
    """Choose one legal order without changing the model's war or diplomacy mandate."""
    basic = _basic_production(w, c, mode, options)
    towns = owned(w, c, "cities")
    ledger = economy_summary(w, c)
    receipts = w.get("economy_events", {}).get(c, {})
    margin = ledger["net_per_turn"] - receipts.get("trade", 0) - receipts.get("loot", 0)
    reserve = ledger["treasury"]
    strained = reserve < 0 or margin < 0 or (margin == 0 and reserve < 3)
    scale = w.get("rules", {}).get("upkeep_mult", 1)
    revenue = ["Karawanserei", "Hafenlager", "Markt", "Münzstätte", "Rathaus"]
    if c == "B":
        revenue.insert(0, "Satrapenpalast")

    # A new building must keep its maintenance affordable even under a 3x upkeep shock.
    # Include buildings under construction; their costs are absent from the ledger.
    def upkeep(item):
        return PROJECTS[item][2] if item in PROJECTS else int(item not in WONDERS and item not in MONUMENTS)

    def gold_yield(item):
        return PROJECTS[item][-1].get("gold", 0) if item in PROJECTS else PROFITABLE_BASIC_GOLD.get(item, 0)

    def shock_cost(item):
        return max(0, 3 * upkeep(item) - gold_yield(item))

    pending_shock = sum(shock_cost(t["build"]) for t in towns.values() if t["build"])
    headroom = margin - 2 * ledger["upkeep"]["total"] - pending_shock

    def shock_safe(item):
        cost = shock_cost(item)
        return cost == 0 or headroom >= cost

    if strained:
        # Prefer income or zero upkeep to further recruitment and new fixed costs.
        priorities = [item for item in revenue if gold_yield(item) > scale * upkeep(item)]
        priorities.extend(["Brunnen", "Festplatz"])
    else:
        leader = _visible_leader(w, c)
        at_war = leader and pair(c, leader) in w["wars"]
        priorities = []
        if at_war and mode == "DEFEND":
            priorities.extend(["Stadtmauer", "Wachturm"])
        if basic:
            priorities.append(basic["item"])
        if len(towns) > 1 or leader:
            if leader or mode == "RESEARCH":
                priorities.extend(["Bibliothek", "Archiv", "Schreibschule"])
            priorities.extend(revenue + list(LARGE_MAP_UPGRADES))
            # Allow a replacement scout when unexplored land remains and no mobile scout exists.
            scout_options = [s for s in ("Nil-Bote", "Königsbote", "Bote")
                             if any(a["item"] == s for a in options)]
            if scout_options and not any(t["build"] in SCOUTS for t in towns.values()):
                explored = set(w["civs"][c].get("explored", ())) | sight(w, c)
                has_unexplored = any(passable(w, p) and p not in explored
                                     for p in range(len(w["tiles"])))
                if has_unexplored:
                    scout_ids = {i for i, u in owned(w, c, "units").items() if u["k"] in SCOUTS}
                    mobile = any(a["type"] == "MOVE" and a["unit"] in scout_ids for a in legal(w, c))
                    if not mobile and shock_safe("Bote"):
                        priorities.extend(scout_options)
            priorities = [item for item in priorities
                          if shock_safe(item)
                          or (basic and item == basic["item"])
                          or (at_war and item in ("Stadtmauer", "Wachturm"))]
    return min((a for a in options if a["item"] in priorities),
               key=lambda a: (priorities.index(a["item"]), a["city"]), default=None)


def _settlement_distances(w, c, visible, land):
    """Shortest paths through own territory to visible, vacant founding sites."""
    occupied = {u["p"] for u in w["units"].values() if u["p"] in visible}
    steps = {p: 0 for p in visible if p not in land and p not in occupied and passable(w, p)}
    frontier = deque(steps)
    while frontier:
        p = frontier.popleft()
        for q in neighbors(w, p):
            if (q in visible and q not in steps and land.get(q, (None, None))[1] == c
                    and passable(w, q)):
                steps[q] = steps[p] + 1
                frontier.append(q)
    return steps


def _can_traverse(w, c, p, land):
    if not passable(w, p):
        return False
    owner = land.get(p, (None, None))[1]
    if owner is None or owner == c:
        return True
    return bool(w.get("diplomacy", {}).get(pair(c, owner), {}).get("open_borders"))


def _unexplored_distances(w, c, explored, land):
    """Shortest passable distance through neutral/open tiles to any unexplored land tile."""
    steps = {}
    for p in range(len(w["tiles"])):
        if p not in explored and _can_traverse(w, c, p, land):
            steps[p] = 0
    frontier = deque(steps)
    while frontier:
        p = frontier.popleft()
        for q in neighbors(w, p):
            if q not in steps and _can_traverse(w, c, q, land):
                steps[q] = steps[p] + 1
                frontier.append(q)
    return steps


def _move(w, c, mode, target, moves):
    """Choose one step with stable tie-breaking, using only the civ's own view."""
    visible = sight(w, c)
    explored = set(w["civs"][c].get("explored", ())) | visible
    towns = [t["p"] for t in owned(w, c, "cities").values()]
    enemies = [o for key in ("units", "cities") for o in w[key].values()
               if o["p"] in visible and pair(c, o["c"]) in w["wars"]]
    goals = [o["p"] for o in enemies if o["c"] == target] or [o["p"] for o in enemies]
    land = borders(w)

    def distance(p, points):
        return min((distance_on(w, p, q) for q in points), default=0)

    settlement = None
    unexplored = None
    ranked = []
    for move in moves:
        unit = w["units"][move["unit"]]
        start, dest = unit["p"], move["to"]
        scout = unit["k"] in SCOUTS
        spread = 0
        has_deposit = 0

        if unit["k"] == "Bauarbeiter":
            continue  # Only an explicit infrastructure order may move an engineer.
        if unit["k"] == "Siedler":
            if mode != "EXPAND":
                continue
            if settlement is None:
                settlement = _settlement_distances(w, c, visible, land)
            # Distance from town alone can oscillate between two border cells.
            if dest in settlement:
                score = 100 - settlement[dest]
                if settlement[dest] == 0 and w.get("economy_version") == 6:
                    has_deposit = int(bool(resources.resource(w, dest)))
                spread = distance(dest, towns)
            else:
                score = distance(dest, towns)
        elif mode in ("ATTACK", "DEFEND") and goals and not scout:
            gain = distance(start, goals) - distance(dest, goals)
            if gain <= 0 or (mode == "DEFEND" and distance(dest, towns) > 2):
                continue
            score = 50 + gain
        elif mode == "DEFEND" and not scout:
            if distance(dest, towns) >= distance(start, towns):
                continue
            score = 40
        elif scout or mode == "ATTACK":
            # Score newly visible cells, not the already visible immediate neighbors.
            radius = (4 if c == 'B' or unit["k"] == "Nil-Bote" else 3) if scout else 2
            frontier = sum(q not in explored for q in nearby_on(w, dest, radius))
            if frontier > 0:
                score = 3 * frontier + distance(dest, towns) + (10 if scout else 0)
            elif scout:
                if unexplored is None:
                    unexplored = _unexplored_distances(w, c, explored, land)
                if dest in unexplored:
                    score = max(1, 50 - unexplored[dest])
                else:
                    score = distance(dest, towns) + 10
            else:
                score = distance(dest, towns)
        else:
            continue
        ranked.append((-score, -has_deposit, -spread, move["unit"], dest, move))
    return min(ranked)[-1] if ranked else None


def worker_sites(w, c):
    """Report only owned non-city sites. The model chooses both site and improvement."""
    visible = sight(w, c)
    blocked = {u["p"] for u in w["units"].values() if u["c"] != c
               or u["k"] not in ("Bauarbeiter", "Han-Pionier")}
    if w.get("economy_version") == 6:
        from engine.game import buildable
        sites = {}
        for p, (_, owner) in sorted(borders(w).items()):
            if owner == c and p in visible and p not in blocked and passable(w, p) and not is_city_tile(w, p):
                opts = buildable(w, p)
                if opts:
                    sites[p] = opts
        return sites
    return {p: w.get("improvements", {}).get(p, {}).get("kind")
            for p, (_, owner) in borders(w).items()
            if owner == c and p not in blocked and passable(w, p) and not is_city_tile(w, p)}


def worker_order(w, c, target):
    if not isinstance(target, str):
        return None
    kind, _, number = target.partition(":")
    if w.get("economy_version") == 6:
        if not number.isascii() or not number.isdecimal() or len(number) > 3:
            return None
        p = int(number)
        if kind in worker_sites(w, c).get(p, ()):
            return kind, p
        return None
    if kind not in ("FARM", "MINE", "ROAD"):
        return None
    sites = worker_sites(w, c)
    for p, existing in sites.items():
        if str(p) == number and existing != kind:
            return kind, p
    return None


def _construction(w, c, order, options):
    kind, site = order
    workers = {i: u for i,u in owned(w,c,"units").items()
               if u["k"] in ("Bauarbeiter", "Han-Pionier") and not u["used"]}
    if not workers:
        if any(t["build"] == "Bauarbeiter" for t in owned(w,c,"cities").values()):
            return []
        queues = [a for a in options if a["type"]=="PRODUCE" and a["item"]=="Bauarbeiter"]
        return sorted(queues, key=lambda a: (distance_on(w,int(a["city"]),site),a["city"]))[:1]

    # Only route to the exact tile specified by the model. Never substitute a site.
    worker = next((i for i,u in workers.items() if u["p"] == site), None)
    actions = []
    if worker is None:
        steps = [a for a in options if a["type"]=="MOVE" and a["unit"] in workers
                 and distance_on(w,a["to"],site) < distance_on(w,workers[a["unit"]]["p"],site)]
        if not steps:
            return []
        move = min(steps, key=lambda a: (distance_on(w,a["to"],site),a["unit"],a["to"]))
        actions.append(move)
        if move["to"] != site:
            return actions
        worker = move["unit"]
        options = legal(ActionValidator.run(w,c,actions,False),c)
    build = dict(type="BUILD", unit=worker, improvement=kind)
    if build in options:
        actions.append(build)
    return actions


def deal_target(action):
    if action["type"] != "DEAL":
        return f"DEAL:{action['other']}:{action['type']}"
    return f"DEAL:{action['other']}:{action['give']}:{action['take']}"


def civic_options(w, c):
    """Stable numbered menu. Selection belongs to the model, never this adapter."""
    if w.get("culture_version") != 7:
        return []
    types = {"GOVERNMENT", "PRODUCE", "QUEUE", "FESTIVAL", "CANCEL", "PRIORITY", "SPECIALIST"}
    options = [a for a in legal(w, c) if a["type"] in types]
    # Bound large empires' prompts and rotate pages independently of plan length.
    if len(options) > 60:
        start = (w["round"] * 31) % len(options)
        options = (options[start:] + options[:start])[:60]
    return options


def expand(w, c, plan):
    if not _active(plan, w["round"]):
        raise ValueError("Invalid or expired strategy")
    mode, target = plan["mode"], plan["target"]
    if target and target.startswith("CITY:"):
        # A menu index is valid only for the round that produced it.
        if mode != "EXPAND" or plan["expires_turn"] != w["round"] + 1:
            raise ValueError("Invalid city order")
        for index, option in enumerate(civic_options(w, c)):
            if target == f"CITY:{index}":
                return [option, END.copy()]
        raise ValueError("Unknown city option")
    if mode == "IDLE":
        return [END.copy()]

    # Recompute after each choice: a declaration may enable attacks and a
    # settlement may open production. Only the private scratch world is changed.
    scratch = deepcopy(w)
    actions = []
    options = legal(scratch, c)
    if mode == "DIPLOMACY" and target and target.startswith("DEAL:"):
        # A specific contract never authorizes other diplomatic actions.
        matching = [a for a in options if a["type"] in contracts.ACTIONS and deal_target(a) == target]
        return matching[:1] + [END.copy()]
    order = worker_order(w,c,target) if mode == "EXPAND" else None
    if order:
        actions = _construction(w,c,order,options)
        if actions:
            scratch = ActionValidator.run(w,c,actions,False)
            options = legal(scratch,c)
    for kind in ("DIPLOMACY", "ATTACK", "FOUND_CITY", "RESEARCH", "PRODUCE", "MOVE"):
        choices = [a for a in options if a["type"] == kind]
        if kind == "RESEARCH" and mode == "RESEARCH" and target:
            # Immediate choices live in legal(); multi-step goals use the
            # same validator as the technology tree, including mid-turn switches.
            goal = dict(type="RESEARCH_TARGET", tech=target)
            if (target != scratch["civs"][c]["goal"]
                    and not any(a["tech"] == target for a in choices)
                    and is_legal_research_target(scratch, c, goal)):
                choices = [goal]
        if not choices:
            continue
        action = None
        if kind == "DIPLOMACY":
            action = _diplomacy(scratch, c, mode, target, choices)
        elif kind == "ATTACK" and mode in ("ATTACK", "DEFEND"):
            def priority(a):
                key, uid = a["target"].split(":")
                enemy = scratch[key][uid]
                return (enemy["c"] != target, enemy["hp"], a["target"], a["unit"])
            action = min(choices, key=priority)
        elif kind == "FOUND_CITY" and mode == "EXPAND":
            action = min(choices, key=lambda a: a["unit"])
        elif kind == "RESEARCH":
            preferred = target if mode == "RESEARCH" else None
            research_order = [
                preferred, "Signal", "Archiv", "Bogen", "Gilde", "Optik",
                SPECIAL[c]["tech"], "Maurer", "Wagenbau", "Reichsstraße",
                "Mechanik", "Reiterei", "Belagerung",
            ]
            action = min(choices, key=lambda a: research_order.index(a["tech"]))
        elif kind == "PRODUCE" and not order:
            action = _production(scratch, c, mode, choices)
        elif kind == "MOVE":
            action = _move(scratch, c, mode, target, choices)
        if action:
            actions.append(action)
            if kind != "MOVE":
                apply(scratch, c, action)
                options = legal(scratch, c)
    return actions + [END.copy()]
