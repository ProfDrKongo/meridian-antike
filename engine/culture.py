"""High cultures. All mutation happens through validated orders and turn resolution."""
from collections import Counter
from typing import Literal, NotRequired, TypedDict, overload
from engine import outcomes, contracts, resources, disease as sickness
from rules.high_cultures import (
    BUILDINGS, EFFECTS, GOVERNMENTS, MONUMENTS, PROJECTS, REQUIRES, ROLES,
    SPECIALISTS, STAGES, SYSTEMS, TRADITIONS, WONDERS, WONDER_EFFECTS,
)

ACTIONS = {"QUEUE", "CANCEL", "PRIORITY", "GOVERNMENT", "SPECIALIST", "FESTIVAL"}
DEFAULT = "Fürstenherrschaft"


def enabled(w):
    return w.get("culture_version") == 7


def government(w, c):
    return SYSTEMS[w["civs"][c].get("government", DEFAULT)]


def stage(t):
    return STAGES[sum(t["pop"] >= threshold for threshold in (2, 3, 5, 7, 9))]


def golden(w, c):
    remaining = w["civs"][c].get("golden_until", 0) - w["round"]
    return remaining if 1 <= remaining <= 6 else 0


def forecasts(w, c, actions):
    """Isolate a completed project from temporary production bonuses. Browser only."""
    from engine.game import income
    results = {}
    bases = {}
    for action in actions:
        if action["type"] not in ("PRODUCE", "QUEUE"):
            continue
        key, name = action["city"], action["item"]
        if name not in PROJECTS and name not in MONUMENTS:
            continue
        if key not in bases:
            town = dict(w["cities"][key], build=None)
            bases[key] = (town, income(w, town))
        town, before = bases[key]
        if name in PROJECTS:
            updated = dict(town, buildings=[*town["buildings"], name])
            after = income(w, updated)
        else:
            preview = dict(w, wonders_built={**w["wonders_built"], name: {"civ": c}})
            after = income(preview, town)
        results.setdefault(key, {})[name] = [a-b for a,b in zip(after, before)]
    return results


def visual(w, t):
    return dict(stage=stage(t), golden=bool(golden(w, t["c"])),
                festival=t.get("festival_until", 0) > w["round"])


def defense(t):
    return sum(PROJECTS[b][-1].get("defense", 0) for b in t["buildings"] if b in PROJECTS)


def upkeep(w, t):
    from engine.maya import extra_upkeep
    extra = extra_upkeep(w, t) + int("Stufenpyramide" in t.get("buildings", ()))
    if "gesetzgebung" in w["civs"][t["c"]]["tech"]:
        from engine.game import distance_on
        core = next((town["p"] for town in w["cities"].values() if town["c"] == t["c"]), t["p"])
        extra -= int(distance_on(w, core, t["p"]) >= 6)
    if not enabled(w):
        return max(0, len(t.get("buildings", ())) + extra)
    base = extra + sum(PROJECTS[b][2] if b in PROJECTS else 1 for b in t["buildings"])
    return max(0, base + government(w, t["c"])[3])


def effects(w, t):
    result = Counter()
    tech = w["civs"][t["c"]]["tech"]
    if "feierliche_bestattung" in tech and "Heiligtum" in t["buildings"]:
        result["culture"] += 1
    if "polytheismus" in tech and "Tempel" in t["buildings"]:
        result["culture"] += 1
    for b in t["buildings"]:
        if b in PROJECTS:
            result.update(PROJECTS[b][-1])
    if t["c"] == "E":
        result["culture"] += int("Kalenderkunde" in w["civs"]["E"]["tech"])
        result["culture"] += 3 * int("Stufenpyramide" in t["buildings"])
    for role in t.get("specialists", ()):
        result.update(SPECIALISTS[role])
    for name, info in w["wonders_built"].items():
        if info["civ"] == t["c"] and name in MONUMENTS:
            result.update(MONUMENTS[name][-1])
    return result


def slots(t):
    return min(7, t["pop"] // 2 + sum(b in ("Schreibschule", "Tempel") for b in t["buildings"]),
               t["pop"] - 1)


class Progress(TypedDict):
    health: int
    capacity: int
    stability: int
    happiness: int
    growth: int
    rate: int
    causes: dict[str, int]
    lostWork: NotRequired[int]


def civic(w, t, food, effects_) -> Progress:
    c = t["c"]
    f = w["civs"][c]
    g = government(w, c)
    pop = t["pop"]
    capacity = 4 + effects_["capacity"] + 2 * sum(b in ("Kornspeicher", "Aquädukt") for b in t["buildings"])
    health = effects_["health"] + int("Aquädukt" in t["buildings"])
    local_goods = resources.domestic(w, c, t["p"])
    health += int(bool((resources.FOOD.keys() | resources.MARINE_FOOD.keys()) & local_goods.keys()))
    festival = t.get("festival_until", 0) > w["round"]
    bloom = bool(golden(w, c))
    stress = max(0, pop - capacity)
    factors = {
        "Versorgung": 1 if food >= pop else -2,
        "Luxus": resources.luxury(w, c, t['p']),
        "Gebäude": effects_["joy"],
        "Sicherheit": int("Stadtmauer" in t["buildings"] or "Wachturm" in t["buildings"]),
        "Kultur": int(t.get("culture", 0) >= 40),
        "Fest": 2 * festival, "Blüte": int(bloom),
        "Kriegsdauer": -min(3, f.get("war_turns", 0) // 4),
        "Überlastung": -min(3, stress),
        "Steuern": -int(f.get("economy_policy") == "MERCANTILISM"),
        "Regierung": g[4],
    }
    happiness = sum(factors.values())
    stability = happiness + effects_["stability"] + g[5]
    if "Tempel" in t["buildings"]:
        stability += int(festival)
    rate = 1 + pop // 4 + effects_["culture"] + 2 * len(t["wonders"]) + 3 * festival + 2 * bloom
    rate += int("Perlenbänke" in local_goods)
    growth = max(0, food - max(0, pop - 2) - stress + min(health, 3))
    if stability < 0:
        growth //= 2
    return Progress(health=health, capacity=capacity, stability=stability, happiness=happiness,
                growth=growth, rate=rate, causes={k: v for k, v in factors.items() if v})


@overload
def adjust(w, t, base, details: Literal[False] = False) -> list[int]: ...


@overload
def adjust(w, t, base, details: Literal[True]) -> tuple[list[int], Progress]: ...


def adjust(w, t, base, details=False):
    e = effects(w, t)
    g = government(w, t["c"])
    bloom = int(bool(golden(w, t["c"])))
    food = max(0, base[0] + e["food"] - len(t.get("specialists", ())))
    progress = civic(w, t, food, e)
    work = base[1] + e["work"] + 2 * bloom
    project = PROJECTS.get(t["build"]) or MONUMENTS.get(t["build"])
    if project and project[-2] in contracts.supply(w, t["c"], t["p"]):
        work += 2
    result = [food, work, max(0, base[2] + e["gold"] + g[0] + bloom),
              max(0, base[3] + e["science"] + g[1])]
    if sickness.enabled(w):
        result = sickness.adjust(w, t, result)
    stability = progress["stability"]
    loss = min(result[1] // 2, max(0, -stability))
    if stability <= -4 and w["round"] % 3 == 0:
        loss = result[1] // 2
    progress["lostWork"] = loss
    result[1] -= loss
    return (result, progress) if details else result


def permitted(w, t, name):
    from engine.game import neighbors
    if name in REQUIRES and REQUIRES[name] not in t["buildings"]:
        return False
    if name == "Hafenlager":
        return any(w["tiles"][q] in ("Meer", "Fluss") for q in neighbors(w, t["p"]))
    if name == "Palast":
        return t.get("culture", 0) >= 30 and not any(
            x["c"] == t["c"] and (name in x["buildings"] or x["build"] == name or name in x.get("queue", ()))
            for x in w["cities"].values())
    if name in MONUMENTS:
        return t.get("culture", 0) >= 25
    return True


def orders(w, c):
    f = w["civs"][c]
    if w["round"] >= f.get("government_until", 0):
        for name in GOVERNMENTS:
            if name != f.get("government", DEFAULT):
                yield dict(type="GOVERNMENT", name=name)
    for key, t in w["cities"].items():
        if t["c"] != c:
            continue
        if t.get("build"):
            yield dict(type="CANCEL", city=key, index=0)
        for i in range(1, len(t.get("queue", ())) + 1):
            yield dict(type="CANCEL", city=key, index=i)
            yield dict(type="PRIORITY", city=key, index=i)
        roles = t.get("specialists", ())
        for role in ROLES:
            if len(roles) < slots(t):
                yield dict(type="SPECIALIST", city=key, role=role, delta=1)
            if role in roles:
                yield dict(type="SPECIALIST", city=key, role=role, delta=-1)
        if (f["gold"] >= 5 and t.get("festival_until", 0) <= w["round"]
                and any(b in t["buildings"] for b in ("Heiligtum", "Festplatz"))):
            yield dict(type="FESTIVAL", city=key)


def announce(w, message, owner=None):
    events = w.setdefault("culture_events", [])
    events.append([owner, f'Runde {w["round"]} · {message}'])
    del events[:-60]


def replace_orders(t, items, work):
    t["build"] = items[0] if items else None
    t["work"] = work[0] if items else 0
    t["queue"], t["queueWork"] = items[1:], work[1:]


def advance(t):
    if t.get("queue"):
        replace_orders(t, t["queue"], t["queueWork"])


def apply(w, c, a):
    kind = a["type"]
    f = w["civs"][c]
    if kind == "GOVERNMENT":
        f.update(government=a["name"], government_until=w["round"] + 8)
        announce(w, "Neue Regierung · " + a["name"], c)
        return
    t = w["cities"][a["city"]]
    if kind == "FESTIVAL":
        from engine.game import contacts, _update_diplomacy, pair
        if "Heiligtum" in t["buildings"]:
            for other in contacts(w, c):
                if pair(c, other) not in w["wars"]:
                    _update_diplomacy(w, c, other, 1, "Gäste beim Fest des Heiligtums")
        f["gold"] -= 5
        t["festival_until"] = w["round"] + 3
        announce(w, t["name"] + " feiert ein Fest", c)
        return
    if kind == "SPECIALIST":
        roles = t.setdefault("specialists", [])
        (roles.append if a["delta"] == 1 else roles.remove)(a["role"])
        return
    items = [t["build"], *t.get("queue", ())]
    work = [t["work"], *t.get("queueWork", ())]
    while len(work) < len(items):
        work.append(0)
    if kind == "QUEUE":
        items.append(a["item"])
        work.append(0)
    else:
        for values in (items, work):
            removed = values.pop(a["index"])
            if kind == "PRIORITY":
                values.insert(0, removed)
    replace_orders(t, items, work)


def monument(w, c, item):
    announce(w, f"{item} wurde vollendet")
    for t in w["cities"].values():
        if item in t.get("queue", ()):
            i = t["queue"].index(item)
            t["queue"].pop(i)
            t["queueWork"].pop(i)


def goals(w, c):
    towns = [t for t in w["cities"].values() if t["c"] == c]
    return {"Kultur": [sum(t.get("culture", 0) for t in towns), 400],
            "Wunder": [sum(x["civ"] == c for x in w["wonders_built"].values()), 2],
            "Städte ab 5 Einwohnern": [sum(t["pop"] >= 5 for t in towns), 2],
            "Technologien": [len(w["civs"][c]["tech"]), 5]}


def view(w, c):
    from engine.game import city_max_hp, income, _rule_value
    f = w["civs"][c]
    towns = {}
    for key, t in w["cities"].items():
        if t["c"] != c:
            continue
        _, progress = adjust(w, t, income(w, t, base=True), True)
        data = dict(progress)
        scale = _rule_value(w, "upkeep_mult") if _rule_value(w, "upkeep_enabled") else 0
        data.update(stage=stage(t), culture=t.get("culture", 0), slots=slots(t),
                    queueWork=t.get("queueWork", []), threshold=12*t["pop"],
                    defense=city_max_hp(w, t), upkeep=round(upkeep(w, t)*scale),
                    nextBorder=next((x for x in THRESHOLDS if x > t.get("culture", 0)), None))
        towns[key] = data
    return dict(towns=towns, government=f.get("government", DEFAULT), governments=GOVERNMENTS,
                cooldown=max(0, f.get("government_until", 0) - w["round"]),
                roles=ROLES, tradition=TRADITIONS[c], prestige=f.get("prestige", 0),
                golden=golden(w, c), events=[s for owner,s in w.get("culture_events", ()) if owner in (None,c)],
                victory=dict(enabled=outcomes.enabled(w, "culture"), goals=goals(w,c)))


THRESHOLDS = (20, 45, 80, 125, 180, 250)


def expansion(w, town):
    """Claim unoccupied peripheral land only. Earlier claims have priority."""
    from engine.game import borders, distance_on, neighbors, passable
    land = borders(w)
    center = town["p"]
    candidates = {q for p, (origin, _) in land.items() if origin == center
                  for q in neighbors(w, p) if q not in land and passable(w, q)
                  and distance_on(w, center, q) <= 3}
    return min(candidates, key=lambda p: (distance_on(w, center, p), p), default=None)


def grow(w, t, food):
    progress = civic(w, t, food, effects(w, t))
    before = t.get("culture", 0)
    t["culture"] = before + progress["rate"]
    for threshold in THRESHOLDS:
        if before < threshold <= t["culture"]:
            p = expansion(w, t)
            if p is not None:
                t.setdefault("domain", []).append(p)
                announce(w, f'{t["name"]} · Feld {p} durch Kultur erschlossen', t["c"])
    t["food"] += progress["growth"]


def end_turn(w, c):
    from engine.game import contacts, _update_diplomacy
    f = w["civs"][c]
    war = any(c in pair and "X" not in pair for pair in w["wars"])
    f["war_turns"] = f.get("war_turns", 0) + 1 if war else 0
    achievements = goals(w, c)
    culture = achievements["Kultur"][0]
    prestige = culture // 50 + achievements["Wunder"][0]
    if c == "E":
        prestige += sum(t["c"] == c and "Stufenpyramide" in t["buildings"] for t in w["cities"].values())
    if prestige > f.get("prestige", 0):
        for other in contacts(w, c):
            if "".join(sorted((c, other))) not in w["wars"]:
                _update_diplomacy(w, c, other, 1, "Kultureller Austausch")
    f["prestige"] = max(prestige, f.get("prestige", 0))
    if not f.get("golden_until") and culture >= 100 and len(f["tech"]) >= 4 and f["gold"] >= 30:
        f["golden_until"] = w["round"] + 7
        announce(w, "Goldenes Zeitalter beginnt in der nächsten Runde", c)
    elif golden(w, c) == 1:
        announce(w, "Das Goldene Zeitalter endet", c)
    if outcomes.enabled(w, "culture") and all(have >= need for have, need in achievements.values()):
        w.update(winner=c, victory_reason="Kultur")
        announce(w, "Kultureller Sieg")
