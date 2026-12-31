"""Translate an Ollama strategy into reproducible, legal engine actions."""
from collections import deque
from copy import deepcopy

from engine import contracts, disease, resources
from engine.ai_roads import WORKERS, worker_action
from engine.ai_naval import naval_action as _naval_action, fleet_project
from engine.ai_sites import settler_action
from engine.ai_tactics import tactical_action, threatened
from engine.game import (
    ActionValidator, apply, borders, contacts, distance_on, is_city_tile, is_legal_research_target,
    legal, nearby_on, neighbors, owned, pair, sight, passable, economy_summary,
)
from rules.antike import SPECIAL, WONDERS
from rules.high_cultures import MONUMENTS, PROJECTS
from rules.catalog import END, UNITS

MODES = ("EXPAND", "ATTACK", "DEFEND", "RESEARCH", "DIPLOMACY", "IDLE")
SCOUTS = ("Bote", "Nil-Bote", "Königsbote")
PROFITABLE_BASIC_GOLD = {"Markt": 2, "Hafen": 2, "Satrapenpalast": 2, "Lehrhaus": 1}
LARGE_MAP_UPGRADES = (
    "Brunnen", "Hafen", "Große Bibliothek", "Große Pyramiden", "Großer Leuchtturm",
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
    previous = w.get("strategy_observations", {}).get(c, {})
    fronts = sorted(war for war in w["wars"] if c in war)
    # A running military mandate can respond tactically without calling Ollama
    # every turn. A new front, peace or the loss of a town still invalidates it.
    if fronts != previous.get("fronts", []):
        return True
    if fronts and w["plans"][c]["mode"] not in ("ATTACK", "DEFEND"):
        return True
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
    if w.get("combat_version") == 2:
        result["strategy_observations"][c]["fronts"] = sorted(war for war in w["wars"] if c in war)
    return result


def _aggression(w, c):
    return w.get("civ_rules", {}).get(c, {}).get("ai", {}).get("aggression_weight", 0.5)


def _city_goal(w, c):
    base = {"small": 2, "medium": 3, "large": 4}.get(w.get("map_size"), 2)
    aggression = _aggression(w, c)
    return base + int(aggression >= 0.5) + int(aggression >= 0.6)


def local_plan(w, c):
    """Choose a mandate from known contacts and own forces, then use full expand()."""
    from engine.relations import relation
    rivals = {side: relation(w, c, side) for side in sorted(contacts(w, c))}
    fronts = [side for side in rivals if pair(c, side) in w["wars"]]
    hostile = [side for side, r in rivals.items() if r["decisions"]["WAR"]]
    target = None
    if fronts:
        target = min(fronts, key=lambda side: rivals[side]["score"])
        assessment = rivals[target]
        if assessment["factors"]["warFatigue"] >= 20 and assessment["decisions"]["PEACE"]:
            mode = "DIPLOMACY"
        else:
            fighters = sum(UNITS[u["k"]][3] > 0 for u in owned(w, c, "units").values())
            mode = "ATTACK" if fighters > len(owned(w, c, "cities")) else "DEFEND"
    elif hostile:
        mode = "ATTACK"
        target = min(hostile, key=lambda side: rivals[side]["score"])
    # An unanswered trade opportunity must not indefinitely displace expansion.
    elif _incoming(w, c) or (w["round"] % 4 == 0 and any(r["decisions"]["TRADE"] for r in rivals.values())):
        mode = "DIPLOMACY"
    elif len(owned(w, c, "cities")) < _city_goal(w, c):
        mode = "EXPAND"
    else:
        mode = "RESEARCH" if w["round"] % 3 else "DEFEND"
    return dict(mode=mode, target=target, expires_turn=w["round"] + 1)


def _diplomacy(w, c, mode, target, options):
    if mode not in ("DIPLOMACY", "ATTACK") and not (mode == "DEFEND" and _aggression(w, c) < 0.4):
        return None
    if w.get("network_version"):
        from engine.relations import accepts
        options = [a for a in options if a["mode"] != "REJECT"
                   and (a["mode"] != "WAR" or (mode == "ATTACK" and a["other"] == target))
                   and accepts(w, c, a["other"], a["mode"])]
    if mode == "ATTACK":
        # Do not open an unrelated front or declare war without an explicit target.
        return next((a for a in options if a["other"] == target and a["mode"] == "WAR"), None)
    if mode == "DEFEND" and _aggression(w, c) < 0.4:
        # Accept a pending trade offer without starting unsolicited negotiations.
        return next((a for a in options if a["mode"] == "TRADE"
                     and [a["other"], "TRADE"] in _incoming(w, c)), None)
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


def _local_projects(w, town):
    """Match protection to the actual exposure of this city."""
    items = []
    if disease.enabled(w):
        risk = disease.state(town)["risk"]
        if risk["cholera"] >= 40 or disease.hygiene(town, 1) < 50:
            items.extend(["Brunnen", "Abwasserkanal"])
        if w.get("network_version") == 1:
            # Forecast the next own turn; protect the busiest source first.
            triggers = disease.triggers(w, town)
            projects = {"malaria": "Entwässerung", "pest": "Speicherhof"}
            for bar in sorted(projects, key=lambda k: -(risk[k] + triggers[k])):
                if risk[bar] + triggers[bar] >= 40 and triggers[bar]:
                    items.append(projects[bar])
        else:
            if risk["malaria"] >= 40 and disease.swamp_tiles(w, town):
                items.append("Entwässerung")
            if risk["pest"] >= 40 and disease.pasture_tiles(w, town):
                items.append("Speicherhof")
    if town["c"] == "E":
        items.append("Observatorium")
        if w.get("culture_victory"):
            items.append("Stufenpyramide")
    if w.get("culture_victory"):
        items.extend(["Theater", "Festplatz", "Heiligtum", "Tempel"])
    if town["pop"] < 5:
        items.append("Kornspeicher")
    return items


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
    revenue = ["Karawanserei", "Hafen", "Hafenlager", "Markt", "Münzstätte", "Rathaus"]
    if c == "B":
        revenue.insert(0, "Satrapenpalast")

    # A new building must keep its maintenance affordable even under a 3x upkeep shock.
    # Include buildings under construction; their costs are absent from the ledger.
    def upkeep(item):
        if item == "Stufenpyramide":
            return 2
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

    units = list(owned(w, c, "units").values())
    builds = [item for town in towns.values() for item in [town["build"], *town.get("queue", ())]]
    kinds = [u["k"] for u in units] + builds
    aggression = _aggression(w, c)
    army = sum(k in UNITS and k not in SCOUTS and UNITS[k][2] > 0 for k in kinds)
    cap = len(towns) + (2 if aggression >= 0.6 else 1)
    if aggression < 0.4:
        cap = len(towns)
    if basic and basic["item"] in UNITS and basic["item"] != "Siedler" and army >= cap:
        basic = None
    local = {key: _local_projects(w, city) for key, city in towns.items()}
    visible = sight(w, c)
    danger = {key for key, town in towns.items() if threatened(w, c, town["p"], visible)}
    at_war = False
    if strained:
        # Prefer income or zero upkeep to further recruitment and new fixed costs.
        priorities = [item for item in revenue if gold_yield(item) > scale * upkeep(item)]
        priorities.extend(["Brunnen", "Festplatz"])
    else:
        leader = _visible_leader(w, c)
        at_war = bool(leader and pair(c, leader) in w["wars"])
        priorities = []
        if at_war and mode == "DEFEND":
            priorities.extend(["Stadtmauer", "Wachturm"])
        if danger and army < cap:
            if c == "E":
                priorities.append("Holkan")
            priorities.extend(["Schütze", "Wache"])
        if (mode == "EXPAND" and "Siedler" not in kinds and len(towns) < _city_goal(w, c)
                and (not danger or len(towns) > len(danger))):
            priorities.append("Siedler")
        if not any(k in WORKERS for k in kinds) and w.get("economy_version") == 6:
            priorities.extend(["Han-Pionier", "Bauarbeiter"])
        if basic and basic["item"] != "Siedler":
            priorities.append(basic["item"])
        if len(towns) > 1 or leader or w["round"] > 2:
            if leader or mode == "RESEARCH":
                priorities.extend(["Bibliothek", "Archiv", "Schreibschule"])
            priorities.extend(revenue + list(LARGE_MAP_UPGRADES))
            # Allow a replacement scout when unexplored land remains and no mobile scout exists.
            scout_options = [s for s in ("Nil-Bote", "Königsbote", "Bote")
                             if any(a["item"] == s for a in options)]
            if scout_options and not any(t["build"] in SCOUTS for t in towns.values()):
                explored = set(w["civs"][c].get("explored", ())) | sight(w, c)
                has_unexplored = len(explored) < len(w["tiles"])
                if has_unexplored:
                    scout_ids = {i for i, u in owned(w, c, "units").items() if u["k"] in SCOUTS}
                    mobile = any(a["type"] == "MOVE" and a["unit"] in scout_ids for a in legal(w, c))
                    if not mobile and shock_safe("Bote"):
                        priorities.extend(scout_options)
            priorities = [item for item in priorities
                          if shock_safe(item) or item in ("Siedler", *WORKERS)
                          or (basic and item == basic["item"])
                          or (at_war and item in ("Stadtmauer", "Wachturm"))]
    fleet = {} if strained else fleet_project(w, c, mode, kinds, visible)
    ranked = []
    for a in options:
        item, key = a["item"], a["city"]
        if item in fleet and (shock_safe(item) or reserve >= 15):
            ranked.append((fleet[item], key, item, a))
            continue
        if item == "Siedler" and key in danger:
            continue
        if item in priorities:
            rank = priorities.index(item) + 10
        else:
            rank = None
        # A solvent city may still invest from reserves when the permanent
        # triple-upkeep stress test rules out every ordinary project.
        affordable = reserve >= 15 and margin >= pending_shock + scale * upkeep(item) + 1
        if not strained and item in local[key] and (shock_safe(item) or affordable):
            rank = 5 + local[key].index(item)
        elif rank is None and not strained and affordable and item in LARGE_MAP_UPGRADES:
            rank = 100 + LARGE_MAP_UPGRADES.index(item)
        if rank is None:
            continue
        wall = at_war and mode == "DEFEND" and item in ("Stadtmauer", "Wachturm")
        urgent = key in danger and item in ("Stadtmauer", "Wachturm", "Wache", "Schütze", "Holkan")
        if (wall or urgent) and item in priorities:
            rank = priorities.index(item)
        elif item == "Siedler":
            rank = 1
        elif basic and item == basic["item"] and item in UNITS:
            rank = 2
        ranked.append((rank, key, item, a))
    return min(ranked)[-1] if ranked else None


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
    """Distance to the frontier, without consulting terrain behind the fog."""
    steps = {p: 0 for p in range(len(w["tiles"])) if p not in explored}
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
                if dest not in unexplored or unexplored[dest] >= unexplored.get(start, len(w["tiles"])):
                    continue
                score = max(1, 50 - unexplored[dest])
            else:
                score = distance(dest, towns)
        else:
            continue
        ranked.append((-score, -has_deposit, -spread, move["unit"], dest, move))
    return min(ranked)[-1] if ranked else None


def worker_sites(w, c):
    """Report only owned non-city sites. The model chooses both site and improvement."""
    visible = sight(w, c)
    # Foreign units can block the approach, never work at the worker's current site.
    present = {u["p"] for u in owned(w, c, "units").values()
               if u["k"] in WORKERS and not u.get("loaded_in")}
    blocked = {u["p"] for u in w["units"].values() if u["c"] != c} - present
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

    def commit(action):
        actions.append(action)
        apply(scratch, c, action)
        return legal(scratch, c)

    # Re-evaluate tactical choices after every move. Reserve room for civic orders
    # and the health routine run by the strategy client.
    limit = 7 if disease.enabled(w) else 8
    for kind in ("DIPLOMACY", "NAVAL", "SETTLE", "TACTICS", "RESEARCH", "PRODUCE", "WORK", "SCOUT", "PRODUCE"):
        if len(actions) >= limit or len(scratch["civs"]) == 1:
            break
        if kind == "NAVAL":
            action = _naval_action(scratch, c, options, mode, target)
            if action:
                options = commit(action)
            continue
        if kind == "SETTLE":
            # A trained settler can finish its expedition even if the next
            # plan switches to research. Only EXPAND recruits new settlers.
            if not order:
                action = settler_action(scratch, c, options)
                if action:
                    options = commit(action)
            continue
        if kind == "TACTICS":
            budget = 3 if _aggression(w, c) >= 0.6 else 2
            for _ in range(min(budget, limit - len(actions))):
                action = tactical_action(scratch, c, mode, target, options)
                if not action:
                    break
                options = commit(action)
            continue
        if kind == "WORK":
            if not order:
                for _ in range(min(2, limit - len(actions))):
                    action = worker_action(scratch, c, options)
                    if not action:
                        break
                    options = commit(action)
            continue
        if kind == "SCOUT":
            moves = [a for a in options if a["type"] == "MOVE"
                     and scratch["units"][a["unit"]]["k"] in SCOUTS
                     and not scratch["units"][a["unit"]].get("cargo_ids")]
            if moves:
                action = _move(scratch, c, mode, target, moves)
                if action:
                    options = commit(action)
            continue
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
        elif kind == "RESEARCH":
            preferred = target if mode == "RESEARCH" else None
            research_order = [
                preferred, "Signal", "Archiv", "Bogen", "Gilde", "Optik",
                SPECIAL[c]["tech"], "Maurer", "Wagenbau", "Reichsstraße",
                "Mechanik", "rad", "Reiterei", "Belagerung", "keramik", "kartenanfertigung",
            ]
            if c == "E" or _aggression(w, c) >= 0.6 and mode in ("ATTACK", "DEFEND"):
                research_order[1:1] = ["Bogen", SPECIAL[c]["tech"]]
            # Equal priority keeps the stable catalog order for optional branches.
            priority = {name: i for i, name in reversed(list(enumerate(research_order)))}
            action = min(choices, key=lambda a: priority.get(a["tech"], len(research_order)))
        elif kind == "PRODUCE" and not order:
            action = _production(scratch, c, mode, choices)
        if action:
            options = commit(action)
    return actions + [END.copy()]
