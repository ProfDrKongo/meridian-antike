"""One legal tactical order at a time, reevaluated after each simulated action."""
from engine.game import CIVILIAN_UNITS, distance_on, owned, pair, sight, unit_max_hp
from rules.catalog import UNITS


def _hostiles(w, c, visible):
    return [u for u in w["units"].values() if not u.get("loaded_in") and u["p"] in visible
            and pair(c, u["c"]) in w["wars"] and UNITS[u["k"]][3]]


def threatened(w, c, p, visible=None):
    """Visible hostile attack ranges, including one step of approach for settlers."""
    if not any(c in war for war in w["wars"]):
        return False
    enemies = _hostiles(w, c, sight(w, c) if visible is None else visible)
    return any(distance_on(w, p, u["p"]) <= UNITS[u["k"]][3] + 1 for u in enemies)


def _wounded(unit):
    return 2 * unit["hp"] <= unit_max_hp(unit)


def tactical_action(w, c, mode, target, options):
    """Defend home first. Offensive orders need a supporting force or a certain kill."""
    if mode == "IDLE" or not any(c in war for war in w["wars"]):
        return None
    troops = {i: u for i, u in owned(w, c, "units").items() if not u.get("loaded_in") and not u.get("cargo_ids")
              and u["k"] not in CIVILIAN_UNITS}
    if not troops:
        return None
    towns = {t["p"] for t in owned(w, c, "cities").values()}
    visible = sight(w, c)
    enemies = _hostiles(w, c, visible)
    healthy = {i: u for i, u in troops.items() if not _wounded(u)}
    objectives = [t["p"] for key in ("cities", "units") for t in w[key].values()
                  if not t.get("loaded_in") and mode == "ATTACK" and t["p"] in visible and pair(c, t["c"]) in w["wars"]
                  and (not target or t["c"] == target)]

    def distance(p, points):
        return min((distance_on(w, p, q) for q in points), default=len(w["tiles"]))

    def exposure(p):
        return sum(distance_on(w, p, e["p"]) <= UNITS[e["k"]][3] for e in enemies)

    def homeward(p):
        return exposure(p), distance(p, towns)

    def support(p):
        # A unit that has already attacked still participates in this engagement.
        return sum(distance_on(w, p, u["p"]) <= UNITS[u["k"]][3] + 1 for u in healthy.values())

    danger = {p for p in towns if any(distance_on(w, p, u["p"]) <= UNITS[u["k"]][3] + 1
                                     for u in enemies)}
    vacant = danger - {u["p"] for u in healthy.values()}
    ranked = []
    for order in options:
        uid = order.get("unit")
        if uid not in troops:
            continue
        actor = troops[uid]
        start = actor["p"]
        kind = order["type"]
        if uid not in healthy:
            # The engine heals unused troops. Once safe, spend no action at all.
            if kind == "MOVE" and start not in towns and exposure(start):
                dest = order["to"]
                if homeward(dest) < homeward(start):
                    ranked.append(((1, *homeward(dest), uid, dest), order))
            continue
        if kind == "ATTACK":
            group, enemy_id = order["target"].split(":")
            foe = w[group][enemy_id]
            p = foe["p"]
            if p not in visible:
                continue
            defending = group == "units" and distance(p, towns) <= UNITS[foe["k"]][3] + 1
            if not defending and (mode != "ATTACK" or (target and foe["c"] != target)):
                continue
            strength = support(p)
            if not defending and strength < 2 and foe["hp"] > 1:
                continue
            # Every fresh evaluation focuses on the same weakened target until it falls.
            ranked.append(((0 if defending else 3, foe["hp"], -strength, order["target"],
                            -UNITS[actor["k"]][2], uid), order))
        elif kind == "FORTIFY" and start in danger:
            ranked.append(((4, uid), order))
        elif kind == "MOVE" and start not in danger:
            dest = order["to"]
            if vacant and distance(dest, vacant) < distance(start, vacant):
                ranked.append(((2, distance(dest, vacant), exposure(dest), uid, dest), order))
            elif objectives:
                goal = min(objectives, key=lambda p: (-support(p), distance_on(w, start, p), p))
                remaining = distance_on(w, dest, goal)
                if remaining >= distance_on(w, start, goal):
                    continue
                # Stage out of reach until a second unit can join the attack.
                if (exposure(dest) or remaining <= UNITS[actor["k"]][3]) and not any(
                        other != uid and distance_on(w, u["p"], goal) <= UNITS[u["k"]][3] + 1
                        for other, u in healthy.items()):
                    continue
                ranked.append(((5, remaining, exposure(dest), uid, dest), order))
    return min(ranked, key=lambda entry: entry[0])[1] if ranked else None
