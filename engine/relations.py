"""Pure bilateral assessments. Only game actions change a pair's history."""
from typing import TypedDict

from engine import network


class Assessment(TypedDict):
    score: int
    factors: dict[str, int]
    pactUntil: int
    links: list[dict[str, str | None]]
    reason: str
    decisions: dict[str, bool]


def _pressure(w, c, other, visible):
    from engine.game import CIVILIAN_UNITS, borders, neighbors

    land = borders(w)
    home = {p for p, (_, owner) in land.items() if owner == c}
    edge = {q for p in home for q in neighbors(w, p) if q not in home and q in visible}
    frontier = sum(land.get(q, (None, None))[1] == other for q in edge)
    # Troops massed outside a frontier hurt less than troops already inside.
    pressure = sum(2 if u["p"] in home else 1 for u in w["units"].values()
                   if u["c"] == other and u["k"] not in CIVILIAN_UNITS
                   and u["p"] in visible and (u["p"] in home or u["p"] in edge))
    return -min(15, 3 * frontier), -min(30, 5 * pressure)


def _links(w, c, other, visible):
    """Show endpoints in the viewer's orientation. City IDs encode map cells."""
    result = []
    for link in network.connections(w, c):
        if other not in link["civs"]:
            continue
        a, b = link["from"], link["to"]
        if link["civs"][0] != c:
            a, b = b, a
        # The trade connection itself is observable, the far city's position
        # and development under fog are not.
        result.append({"kind": link["kind"], "from": a,
                       "to": b if w["cities"][b]["p"] in visible else None})
    return result


def _policy(w, c, record, score, war, connected, trading, pact, fatigue):
    """Thresholds use the saved AI profile, independent of external model calls."""
    turn = w["round"]
    ai = w.get("civ_rules", {}).get(c, {}).get("ai", {})
    aggression = ai.get("aggression_weight", .5)
    strictness = ai.get("diplomacy_strictness", .5)
    leniency = ai.get("trade_leniency", .5)
    trade_min = round(10 - 40 * leniency)
    pact_min = round(24 * strictness)
    peace_min = round(-65 + 40 * strictness)
    war_max = round(-50 + 40 * aggression)
    bound = pact or turn <= record.get("truce_until", 0) or turn < record.get("cooldown_until", 0)
    decisions = dict(
        TRADE=not war and connected and not trading and score >= trade_min,
        PACT=not war and not pact and score >= pact_min,
        PEACE=war and score >= peace_min,
        WAR=not war and not bound and score <= war_max,
    )
    if war:
        stance = "Frieden möglich" if decisions["PEACE"] else "Frieden abgelehnt"
        reason = f"{stance} · Kriegsmüdigkeit +{fatigue} · ab {peace_min}"
    elif pact:
        reason = f'Nichtangriff bis Runde {record["pact_until"]}'
    elif decisions["WAR"]:
        reason = f"Krieg droht · Beziehung {score} ≤ {war_max}"
    elif bound and score <= war_max:
        reason = "Krieg vorerst durch diplomatische Frist gesperrt"
    elif decisions["PACT"]:
        reason = f"Nichtangriff möglich · Vertrauen ab {pact_min}"
    elif trading and connected:
        reason = "Handelsabkommen aktiv"
    elif not connected:
        reason = "Handel benötigt Straßen- oder Hafenverbindung"
    elif decisions["TRADE"]:
        reason = f"Handel möglich · Beziehung ab {trade_min}"
    else:
        reason = f"Handel ab {trade_min} · Nichtangriff ab {pact_min}"
    return decisions, reason


def relation(w, c, other) -> Assessment:
    """Evaluate other from c's point of view, without filling or mutating old saves."""
    from engine.game import diplomacy_pair_key, pair, sight

    record = w.get("diplomacy", {}).get(diplomacy_pair_key(c, other), {})
    turn = w["round"]
    wars = set(w.get("wars", ()))
    key = pair(c, other)
    war = key in wars
    pact = not war and turn <= record.get("pact_until", 0)
    visible = sight(w, c)
    border, troops = _pressure(w, c, other, visible)
    if record.get("open_borders") and not war:
        troops = 0
    links = [] if war else _links(w, c, other, visible)
    connected = not war and network.connected(w, c, other)
    trading = max(record.get("trade_until", 0), w.get("trades", {}).get(key, 0)) > turn
    contract = any(d["active"] and d["until"] > turn and pair(d["buyer"], d["seller"]) == key
                   for d in w.get("contracts", ()))
    common = sum(pair(c, enemy) in wars and pair(other, enemy) in wars
                 for enemy in w["civs"] if enemy not in (c, other))
    # Fatigue is readiness to settle this particular war, not a permanent gift
    # to the aggressor. It disappears when the war ends.
    since = record.get("war_since")
    elapsed = turn - since if since else w["civs"][c].get("war_turns", 0)
    fatigue = min(60, max(0, elapsed) * 4) if war else 0
    factors = dict(
        history=record.get("relation", 0), border=border, troops=troops,
        trade=min(12, 3 * len(links)) + (8 if connected and (trading or contract) else 0),
        commonEnemies=8 * common,
        breaches=-min(60, 20 * record.get("breaches", {}).get(other, 0)),
        warFatigue=fatigue,
    )
    score = max(-100, min(100, sum(factors.values())))
    decisions, reason = _policy(w, c, record, score, war, connected, trading, pact, fatigue)
    return Assessment(score=score, factors=factors, pactUntil=record["pact_until"] if pact else 0,
                      links=links, reason=reason, decisions=decisions)


def accepts(w, c, other, kind) -> bool:
    """Strategic preferences only. The caller still checks legality and mandate."""
    return relation(w, c, other)["decisions"].get(kind, False)
