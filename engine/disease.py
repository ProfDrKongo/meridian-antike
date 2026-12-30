"""Version 1: Drei Krankheitsleisten je Stadt mit Maßnahmen und Spionage.

Der Zustand wird ausschliesslich in ``finish`` einmal je eigenem Zug
fortgeschrieben. Alle Abfragen sind reine Leser und veraendern nichts.
Maßnahmen und Missionen laufen als legale Aktionen durch ``apply``.
"""
from random import Random
from typing import TypedDict

from rules import disease as rules

ACTIONS = {"MEASURE", "HELP", "ACCEPT_HELP", "SPY"}
BUILDINGS = rules.BUILDINGS
EFFECTS = rules.EFFECTS


def enabled(w):
    return w.get("disease_version") == 1


class Exposure(TypedDict):
    attacker: str
    round: int
    state: str


class DiseaseState(TypedDict):
    version: int
    risk: dict[str, int]
    shield: dict[str, int]
    warned: dict[str, int]
    grace: int
    phase: str
    focus: str
    remaining: int
    recovery: int
    crises: int
    paused: bool
    helped: int
    spy: Exposure | None


def initial() -> DiseaseState:
    """Standardwerte einer Stadt: alle Leisten auf null, zwei geschützte Züge.

    ``paused`` ist der Merker für "Weide ruhen lassen": solange er gesetzt ist,
    entfällt der Weideauslöser und der Weidebonus. ``helped`` merkt sich die
    Krisennummer, in der Nachbarschaftshilfe angenommen wurde. ``spy`` hält eine
    laufende Mission "Pest einschleppen" (Angreifer, Runde, Zustand).
    """
    return DiseaseState(version=1, risk=dict.fromkeys(rules.KEYS, 0),
                shield=dict.fromkeys(rules.KEYS, 0), warned=dict.fromkeys(rules.KEYS, 0),
                grace=rules.GRACE_TURNS, phase="calm", focus=rules.KEYS[0],
                remaining=0, recovery=0, crises=0, paused=False, helped=0, spy=None)


def state(t) -> DiseaseState:
    """Stadtzustand oder Standardwerte für Bestände ohne ``disease``-Feld."""
    return t.get("disease") or initial()


def _fill(s):
    for key, value in initial().items():
        s.setdefault(key, value)
    return s


def clamp(value):
    low, high = rules.HYGIENE_LIMIT
    return max(low, min(high, value))


def hygiene(t, growth=0):
    buildings = t.get("buildings", ())
    return clamp(rules.HYGIENE_BASE - rules.HYGIENE_POP * (t["pop"] + growth)
                 + rules.WELL_HYGIENE * (rules.WELL in buildings)
                 + rules.SEWER_HYGIENE * (rules.SEWER in buildings))


def cholera(value):
    if value < rules.CHOLERA_CRITICAL:
        return 2 * rules.STEP
    return rules.STEP if value < rules.CHOLERA_WATCH else 0


def rainy(round_number):
    return (round_number - 1) % rules.RAIN_CYCLE >= rules.RAIN_START - 1


def local_tiles(w, t):
    """Kontrollierte Felder des Stadtgebiets bis Hexdistanz eins."""
    from engine.game import borders, nearby_on
    land = borders(w)
    return [p for p in nearby_on(w, t["p"], 1) if land.get(p, (None,))[0] == t["p"]]


def permitted(t, name):
    """Bauvoraussetzung einer Gesundheitsmaßnahme (Kanal setzt Brunnen voraus)."""
    need = rules.REQUIRES.get(name)
    return not need or need in t.get("buildings", ())


def pasture_tiles(w, t):
    """Weiden im Stadtgebiet; geplünderte Weiden zählen nicht."""
    from engine.game import improvement_at
    return [p for p in local_tiles(w, t) if improvement_at(w, p) == rules.PASTURE]


def swamp_tiles(w, t):
    return [p for p in local_tiles(w, t) if w["tiles"][p] == rules.SUMP]


def pasture_pause(w, t):
    """Ertragsverzicht je ruhender Weide: je ein Punkt Nahrung und Arbeit."""
    if not enabled(w) or not state(t).get("paused"):
        return 0
    return len(pasture_tiles(w, t))


def drain_food(w, t):
    """Dauerhafter Nahrungsabzug der Entwässerung je Sumpffeld."""
    if not enabled(w) or rules.DRAIN not in t.get("buildings", ()):
        return 0
    return len(swamp_tiles(w, t))


def spy_state(s):
    spy = s.get("spy")
    return spy if isinstance(spy, dict) else None


def embargo(w, a, b):
    """Handelssperre zwischen zwei Reichen nach einem enttarnten Spion."""
    if not enabled(w):
        return False
    from engine.game import diplomacy_pair_key
    record = w.get("diplomacy", {}).get(diplomacy_pair_key(a, b), {})
    return record.get("embargo_until", 0) > w["round"]


def crisis_id(s):
    """Kennung der laufenden Krise für "höchstens einmal pro Krise"."""
    return s["crises"] or -1


def already_helped(s):
    return s.get("helped", 0) == crisis_id(s)


def _trade_endpoint(w, t):
    """Only active routes serving this city contribute, never isolated roads."""
    from engine.network import connections
    city_id = str(t["p"])
    return any(city_id in (r["from"], r["to"]) for r in connections(w, t["c"]))


def triggers(w, t):
    """Auslöser des eigenen Zugs. Mehrfach gleiche Merkmale zählen einmal."""
    from engine.game import improvement_at
    cells = local_tiles(w, t)
    s = state(t)
    buildings = t.get("buildings", ())
    pasture = any(improvement_at(w, p) == rules.PASTURE for p in cells)
    swamp = any(w["tiles"][p] == rules.SUMP for p in cells)
    pest = 0
    if pasture and not s["paused"]:  # "Weide ruhen lassen" entfernt den Auslöser.
        pest = max(0, rules.STEP * (1 + int(t["pop"] >= 3))
                   - rules.STORE_CUT * (rules.STORE in buildings))
    network = w.get("network_version") == 1
    if network and rules.STORE not in buildings and _trade_endpoint(w, t):
        pest += rules.TRADE_RISK
    spy = spy_state(s)
    if spy and spy.get("state") == "exposed":
        # Eingeschleppte Pest: Ratten zwischen den Marktständen, +20 je Zug.
        pest = max(pest, rules.SPY_TRIGGER)
    malaria = 0
    if swamp:
        malaria = max(0, rules.STEP * (1 + int(rainy(w["round"])))
                      - rules.DRAIN_CUT * (rules.DRAIN in buildings))
    elif (rules.DRAIN not in buildings and rules.SEWER not in buildings
          and any(p in cells and w["tiles"][p] == "Fluss" for p in w.get("delta", ()))):
        # Delta statt Sumpf: halber Schritt je Stadt, auch in der Regenzeit.
        malaria = rules.STEP // 2
    elif (network and rules.DRAIN not in buildings and rainy(w["round"])
          and any(w["tiles"][p] == "Aue" for p in cells)):
        malaria = rules.FLOOD_RISK
    if (t["c"] == "E" and t["pop"] >= w["civs"]["E"]["traits"]["tropicalPopulation"]
            and not {rules.WELL, rules.DRAIN, rules.SEWER}.intersection(buildings)
            and any(w["tiles"][p] in ("Forst", rules.SUMP) for p in cells)):
        malaria += rules.STEP
    return dict(pest=pest, malaria=malaria, cholera=cholera(hygiene(t)))


def level(value):
    if value >= rules.CRISIS:
        return "crisis"
    if value >= rules.WARNING:
        return "warning"
    if value >= rules.SIGNS:
        return "signs"
    return "calm"


def focus(s, scores):
    """Führende Leiste: höchster Wert, dann längste Warnzeit, dann feste Reihenfolge."""
    return max(rules.KEYS, key=lambda key: (scores[key], s["warned"][key]))


def refresh(s):
    if s["remaining"]:
        s["phase"] = "crisis"
    elif s["recovery"]:
        s["phase"] = "recovery"
    else:
        s["focus"] = focus(s, s["risk"])
        s["phase"] = level(s["risk"][s["focus"]])


def changes(s, inputs) -> dict[str, int]:
    """Vorzeichenrichtige Änderung je Leiste für diesen Zug, ohne Mutation."""
    if s["grace"] or s["recovery"] or s["remaining"]:
        return {key: 0 for key in rules.KEYS}
    old = s["risk"]
    proposed = {key: clamp(old[key] + (inputs[key] if inputs[key] and not s["shield"][key]
                                       else -rules.STEP))
                for key in rules.KEYS}
    leading = focus(s, old)
    if old[leading] >= rules.PAUSE_AT and proposed[leading] > old[leading]:
        # Die führende Leiste läuft weiter; alle anderen wachsen höchstens bis 80.
        proposed = {key: proposed[key] if key == leading else min(proposed[key], rules.PAUSE_AT)
                    for key in rules.KEYS}
    else:
        leading = focus(s, proposed)
        if proposed[leading] >= rules.PAUSE_AT:
            proposed = {key: proposed[key] if key == leading else min(proposed[key], rules.PAUSE_AT)
                        for key in rules.KEYS}
    return {key: proposed[key] - old[key] for key in rules.KEYS}


def deduction(w, t):
    """Ertragsabzug des laufenden Krisenzugs."""
    if not enabled(w):
        return (0, 0, 0, 0)
    s = state(t)
    return rules.LOSSES.get(s["focus"], (0, 0, 0, 0)) if s["remaining"] else (0, 0, 0, 0)


def variant_cooldown(w, c):
    """Verbleibende Runden bis die Reichsvariante erneut nutzbar ist (0 = bereit)."""
    if not enabled(w):
        return 0
    last = w.get("disease_variant_used", {}).get(c)
    if last is None:
        return 0
    return max(0, last + rules.VARIANT_COOLDOWN - w.get("round", 1))


def _record_variant_use(w, c):
    w.setdefault("disease_variant_used", {})[c] = w.get("round", 1)


def realm_variant(w, t):
    """Aktive Reichsvariante einer Stadt, falls das zugehörige Sondergebäude steht."""
    if not enabled(w) or not t:
        return None
    spec = rules.REALM_VARIANTS.get(t.get("c"))
    if not spec or spec["building"] not in t.get("buildings", ()):
        return None
    cd = variant_cooldown(w, t["c"])
    ready = cd == 0
    if ready and spec["id"] == "nilometer_nothilfe":
        ready = t.get("food", 0) >= rules.NILOMETER_FOOD_COST
    elif ready and spec["id"] == "lehrhaus_nothilfe":
        ready = w.get("civs", {}).get(t["c"], {}).get("gold", 0) >= rules.LEHRHAUS_NOTHILFE_COST
    return dict(spec, ready=ready, cooldown=cd)


def vorsorge_cost(w, t):
    """Tatsächliche Goldkosten der Vorsorge für diese Stadt (China + Akademie: 2 Gold)."""
    v = realm_variant(w, t)
    if v and v["id"] == "akademie_vorsorge" and v["cooldown"] == 0:
        return rules.AKADEMIE_VORSORGE_COST
    return rules.VORSORGE_COST


def help_cost(w, t):
    """Tatsächliche Goldkosten der Nachbarschaftshilfe (Persien + Satrapenpalast: 1 Gold)."""
    v = realm_variant(w, t)
    if v and v["id"] == "satrapenpalast_hilfe" and v["cooldown"] == 0:
        return rules.SATRAP_HELP_COST
    return rules.HELP_COST


def nothilfe_variant(w, t):
    """Liefert die nutzbare Nothilfe-Reichsvariante (Ägypten-Nilometer / Israel-Lehrhaus) oder None."""
    v = realm_variant(w, t)
    if v and v["measure"] == rules.NOTHILFE and v["ready"]:
        return v
    return None


def offer_cost(offer):
    """Goldkosten eines gespeicherten Hilfsangebots (rückwärtskompatibel ohne 3. Element)."""
    return int(offer[2]) if len(offer) > 2 else rules.HELP_COST


def adjust(w, t, yields):
    """Zieht Krisenabzug und ggf. ruhenden Akademiebonus ab, mindestens null je Ressource."""
    loss = deduction(w, t)
    sci_pause = int(t.get("disease_science_pause", 0)) if enabled(w) else 0
    if not any(loss) and not sci_pause:
        return yields
    result = [max(0, value - cut) for value, cut in zip(yields, loss)]
    if sci_pause:
        result[3] = max(0, result[3] - sci_pause)
    return result


def pauses_work(measure, town=None):
    """Maßnahmen, die den Bauzug der Stadt verbrauchen (entfällt bei Nilometer/Lehrhaus-Nothilfe)."""
    if town and town.get("disease_no_work_pause"):
        return False
    return measure in rules.WORK_PAUSE


def _end_crisis(w, t, s):
    s["risk"][s["focus"]] = 0
    s["warned"][s["focus"]] = 0
    s["recovery"] = rules.RECOVERY_TURNS
    name = t.get("name", t["p"])
    announce(w, f"{name} · Die Krise ist beendet; drei Züge Erholung.",
             t["c"], kind="recovery", city=name)


def tick(w, t, measure=None):
    """Ein eigener Zug der Stadt: Schutz, Krise, Erholung oder normale Änderung.

    ``measure`` ist die in diesem Zug durchgeführte Gesundheitsmaßnahme. Nothilfe
    und Nachbarschaftshilfe lassen einen weiteren Krisenzug entfallen; der
    Schutz aus Vorsorge zählt nur eigene Züge ohne Krise oder Erholung.
    """
    if not enabled(w):
        return
    s = _fill(t.setdefault("disease", initial()))
    ended = False
    if s["grace"]:
        s["grace"] -= 1
    elif s["recovery"]:
        s["recovery"] -= 1
    elif s["remaining"]:
        s["remaining"] = max(0, s["remaining"] - 1 - int(measure in rules.CRISIS_SHORTEN))
        if not s["remaining"]:
            _end_crisis(w, t, s)
            ended = True
    else:
        delta = changes(s, triggers(w, t))
        for key in rules.KEYS:
            s["risk"][key] += delta[key]
            s["warned"][key] = s["warned"][key] + 1 if s["risk"][key] >= rules.WARNING else 0
            s["shield"][key] = max(0, s["shield"][key] - 1)
        leading = focus(s, s["risk"])
        if s["risk"][leading] >= rules.CRISIS:
            s.update(remaining=rules.CRISIS_TURNS, focus=leading, crises=s["crises"] + 1)
            name = t.get("name", t["p"])
            announce(w, f"{name} · {rules.NAMES[leading]} bricht aus.",
                     t["c"], kind="outbreak", city=name, bar=leading)
    spy = spy_state(s)
    if spy and spy.get("state") == "exposed":
        name = t.get("name", t["p"])
        if ended:
            spy["state"] = "survived"
            announce(w, f"{name} hat die eingeschleppte Pest überstanden.",
                     t["c"], kind="survived", city=name)
        elif s["risk"]["pest"] == 0:
            spy["state"] = "prevented"
            announce(w, f"{name} · Die Vorsorge hat den Ausbruch verhindert.",
                     t["c"], kind="prevented", city=name)
    refresh(s)


def wetland_sites(w, starts):
    """Eligible sites in seed order, independent of the disease toggle."""
    from engine.game import neighbors
    rng = Random(w["seed"] * 65537 + 8)
    # Bestehende Vorkommen und Startkränze bleiben unangetastet; Sümpfe liegen am Wasser.
    reserved = {p for start in starts for p in (start, *neighbors(w, start))}
    sites = [p for p, tile in enumerate(w["tiles"])
             if tile in ("Aue", "Wüste", "Forst") and p not in reserved
             and str(p) not in w.get("resources", {})
             and any(w["tiles"][q] in ("Fluss", "Meer") for q in neighbors(w, p))]
    rng.shuffle(sites)
    return sites


def initialize(w, sites):
    w["disease_version"] = 1
    for town in w["cities"].values():
        town["disease"] = initial()
    for p in sites:
        w["tiles"][p] = rules.SUMP


def announce(w, message, owner=None, kind=None, **data):
    """Chronikeintrag; ``owner`` = None bedeutet öffentlich sichtbar.

    ``kind`` und ``data`` halten den Eintrag maschinenlesbar für die Chronik
    der Oberfläche (Runde, Art, Stadt, Leiste); der deutsche Text bleibt für
    Prüfungen und ältere Spielstände erhalten.
    """
    events = w.setdefault("disease_events", [])
    detail = dict(kind=kind, round=w["round"], **data) if kind else None
    events.append([owner, f'Runde {w["round"]} · {message}', detail])
    del events[:-60]


def mission_used(w, c, enemy):
    """Mission einmal je Reich und Krieg; nach einem Frieden zählt sie neu."""
    from engine.game import pair
    since = w.get("war_peace", {}).get(pair(c, enemy), 0)
    return any(m.get("attacker") == c and m.get("target") == enemy and m.get("round", 0) > since
               for m in w.get("disease_missions", ()))


def prune_offers(w):
    """Entfernt Hilfsangebote, deren Krise beendet oder nicht mehr annehmbar ist."""
    from engine.game import pair
    if not w.get("disease_offers"):
        return
    keep = []
    for offer in w["disease_offers"]:
        helper, city_id = offer[0], offer[1]
        town = w["cities"].get(city_id)
        if not town or helper not in w["civs"] or town["c"] not in w["civs"]:
            continue
        if pair(helper, town["c"]) in w["wars"]:
            continue
        s = state(town)
        if s["remaining"] < 2 or already_helped(s):
            continue
        keep.append(list(offer))
    w["disease_offers"] = keep


def options(w, c):
    """Legale Gesundheitsmaßnahmen, Nachbarschaftshilfe und Spionage."""
    if not enabled(w):
        return []
    from engine.game import pair, sight
    f = w["civs"][c]
    result = []
    seen = None
    own = [(j, t) for j, t in sorted(w["cities"].items()) if t["c"] == c]
    for j, t in own:
        if t.get("disease_measure"):
            continue  # höchstens eine Gesundheitsmaßnahme je Stadt und Zug
        s = state(t)
        protected = any(s["shield"].values())
        v_cost = vorsorge_cost(w, t)
        if (f["gold"] >= v_cost and not s["remaining"] and not s["recovery"]
                and not protected):
            for bar in rules.KEYS:
                result.append(dict(type="MEASURE", city=j, measure=rules.VORSORGE, bar=bar))
        if s["remaining"] >= 2 and (t.get("build") or nothilfe_variant(w, t)):
            # Nothilfe braucht einen Bauauftrag oder eine aktive Reichsvariante (Nilometer/Lehrhaus).
            result.append(dict(type="MEASURE", city=j, measure=rules.NOTHILFE))
        if s["paused"] or pasture_tiles(w, t):
            result.append(dict(type="MEASURE", city=j, measure=rules.WEIDE))
        spy = spy_state(s)
        if (spy and spy.get("state") == "exposed" and not s["remaining"]
                and not s["recovery"] and not protected and t.get("build")):
            result.append(dict(type="MEASURE", city=j, measure=rules.WACHE))
        if s["remaining"] >= 2 and not already_helped(s):
            for offer in w.get("disease_offers", ()):
                helper, target = offer[0], offer[1]
                cost = offer_cost(offer)
                if (target == j and helper != c and helper in w["civs"]
                        and pair(c, helper) not in w["wars"]
                        and w["civs"][helper]["gold"] >= cost):
                    result.append(dict(type="ACCEPT_HELP", city=j, other=helper))
    for j, town in own:
        if town.get("disease_measure"):
            continue
        h_cost = help_cost(w, town)
        if f["gold"] < h_cost:
            continue
        if seen is None:
            seen = sight(w, c)
        for k, v in sorted(w["cities"].items()):
            if v["c"] == c or v["c"] not in w["civs"] or pair(c, v["c"]) in w["wars"]:
                continue
            if v["p"] not in seen:
                continue
            s = state(v)
            if s["remaining"] < 2 or already_helped(s):
                continue
            if any(offer[:2] == [c, k] for offer in w.get("disease_offers", ())):
                continue
            result.append(dict(type="HELP", city=j, target=k))
    if w["round"] >= rules.SPY_ROUND and f["gold"] >= rules.SPY_COST:
        if seen is None:
            seen = sight(w, c)
        for k, v in sorted(w["cities"].items()):
            if v["c"] == c or v["c"] not in w["civs"] or pair(c, v["c"]) not in w["wars"]:
                continue
            if v["p"] not in seen:
                continue
            s = state(v)
            spy = spy_state(s)
            if s["remaining"] or s["recovery"] or (spy and spy.get("state") == "exposed"):
                continue
            if mission_used(w, c, v["c"]):
                continue
            result.append(dict(type="SPY", target=k))
    return result



def apply(w, c, a):
    """Führt eine legale Gesundheitsaktion aus."""
    kind = a["type"]
    if kind == "SPY":
        send_spy(w, c, a)
    elif kind == "HELP":
        offer_help(w, c, a)
    elif kind == "ACCEPT_HELP":
        accept_help(w, c, a)
    else:
        measure(w, c, a)


def measure(w, c, a):
    t = w["cities"][a["city"]]
    s = _fill(t.setdefault("disease", initial()))
    name = a["measure"]
    t["disease_measure"] = name
    if name == rules.VORSORGE:
        cost = vorsorge_cost(w, t)
        used_variant = None
        if cost < rules.VORSORGE_COST:
            t["disease_science_pause"] = rules.AKADEMIE_SCIENCE_PAUSE
            _record_variant_use(w, c)
            used_variant = "akademie_vorsorge"
        w["civs"][c]["gold"] -= cost
        bar = a["bar"]
        s["shield"][bar] = max(s["shield"][bar], rules.VORSORGE_TURNS)
        s["risk"][bar] = max(0, s["risk"][bar] - rules.VORSORGE_CUT)
        extra = dict(variant=used_variant, cost=cost) if used_variant else {}
        announce(w, f"{t['name']} · {rules.VORSORGE_NAMES[bar]}", c,
                 kind="vorsorge", city=t["name"], bar=bar, name=rules.VORSORGE_NAMES[bar], **extra)
    elif name == rules.NOTHILFE:
        variant = nothilfe_variant(w, t)
        if variant and variant["id"] == "nilometer_nothilfe":
            t["food"] = max(0, t.get("food", 0) - rules.NILOMETER_FOOD_COST)
            t["disease_no_work_pause"] = True
            _record_variant_use(w, c)
            announce(w, f"{t['name']} · Nilometer-Nothilfe (4 Nahrung) · Bau läuft weiter.", c,
                     kind="nothilfe", city=t["name"], variant="nilometer_nothilfe")
        elif variant and variant["id"] == "lehrhaus_nothilfe":
            w["civs"][c]["gold"] -= rules.LEHRHAUS_NOTHILFE_COST
            t["disease_no_work_pause"] = True
            _record_variant_use(w, c)
            announce(w, f"{t['name']} · Lehrhaus-Nothilfe (1 Gold) · Bau läuft weiter.", c,
                     kind="nothilfe", city=t["name"], variant="lehrhaus_nothilfe")
        else:
            announce(w, f"{t['name']} · Nothilfe · ein Krisenzug entfällt.", c,
                     kind="nothilfe", city=t["name"])
    elif name == rules.WEIDE:
        s["paused"] = not s["paused"]
        announce(w, f"{t['name']} · "
                    + ("Weide ruhen lassen" if s["paused"] else "Weide wieder aktiv"), c,
                 kind="weide", city=t["name"], paused=bool(s["paused"]))
    elif name == rules.WACHE:
        spy = spy_state(s)
        if spy:
            spy["state"] = "caught"
        s["risk"]["pest"] = 0
        s["warned"]["pest"] = 0
        announce(w, f"{t['name']} · Die Stadtwache hat den Spion gefasst. Ein Bauzug entfällt.", c,
                 kind="wache", city=t["name"])
    refresh(s)


def offer_help(w, c, a):
    helper = w["cities"][a["city"]]
    target = w["cities"][a["target"]]
    cost = help_cost(w, helper)
    used_variant = None
    if cost < rules.HELP_COST:
        _record_variant_use(w, c)
        used_variant = "satrapenpalast_hilfe"
        w.setdefault("disease_offers", []).append([c, a["target"], cost])
    else:
        w.setdefault("disease_offers", []).append([c, a["target"]])
    helper["disease_measure"] = rules.HELP
    extra = dict(variant=used_variant, cost=cost) if used_variant else {}
    message = (f"{helper['name']} bietet {target['name']} Nachbarschaftshilfe an "
               f"({cost} Gold).")
    announce(w, message, c, kind="help", city=helper["name"], target=target["name"], **extra)
    announce(w, message, target["c"], kind="help", city=helper["name"], target=target["name"], **extra)


def accept_help(w, c, a):
    helper = a["other"]
    offers = w.setdefault("disease_offers", [])
    match = next((o for o in offers if o[:2] == [helper, a["city"]]), None)
    if match is None:
        raise ValueError("Kein Hilfsangebot vorhanden")
    cost = offer_cost(match)
    offers.remove(match)
    w["civs"][helper]["gold"] -= cost
    t = w["cities"][a["city"]]
    s = _fill(t.setdefault("disease", initial()))
    s["helped"] = crisis_id(s)
    t["disease_measure"] = rules.HELP
    announce(w, f"{t['name']} nimmt die Nachbarschaftshilfe an · Nothilfe ohne Baupause.", c,
             kind="accept", city=t["name"], other=helper)


def send_spy(w, c, a):
    from engine.game import _update_diplomacy, pair
    target = w["cities"][a["target"]]
    owner = target["c"]
    w["civs"][c]["gold"] -= rules.SPY_COST
    s = _fill(target.setdefault("disease", initial()))
    s["risk"]["pest"] = max(s["risk"]["pest"], rules.SPY_PEST)
    s["spy"] = dict(attacker=c, round=w["round"], state="exposed")
    refresh(s)
    until = w["round"] + rules.SPY_EMBARGO
    link = pair(c, owner)
    trades = w.setdefault("trades", {})
    trades[link] = max(trades.get(link, 0), until)
    _update_diplomacy(
        w, c, owner, -10,
        f"Spion enttarnt: {target['name']} erhält eine Handelssperre von "
        f"{rules.SPY_EMBARGO} Runden.",
        trade_until=until, embargo_until=until,
    )
    w.setdefault("disease_missions", []).append(
        dict(attacker=c, target=owner, city=a["target"], round=w["round"]))
    announce(w, f"Spion aus {c} in {target['name']} enttarnt · "
                f"Handelssperre {rules.SPY_EMBARGO} Runden",
             kind="spy", attacker=c, city=target["name"], embargo=rules.SPY_EMBARGO)

