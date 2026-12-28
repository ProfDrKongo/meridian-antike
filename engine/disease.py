"""Version 1: Drei Krankheitsleisten je Stadt.

Der Zustand wird ausschliesslich in ``finish`` einmal je eigenem Zug
fortgeschrieben. Alle Abfragen sind reine Leser und veraendern nichts.
"""
from random import Random

from rules import disease as rules


def enabled(w):
    return w.get("disease_version") == 1


def initial():
    """Standardwerte einer Stadt: alle Leisten auf null, zwei geschützte Züge.

    ``paused`` ist der Merker für "Weide ruhen lassen": solange er gesetzt ist,
    entfällt der Weideauslöser. Gesetzt wird er von der späteren Maßnahme.
    """
    return dict(version=1, risk=dict.fromkeys(rules.KEYS, 0),
                shield=dict.fromkeys(rules.KEYS, 0), warned=dict.fromkeys(rules.KEYS, 0),
                grace=rules.GRACE_TURNS, phase="calm", focus=rules.KEYS[0],
                remaining=0, recovery=0, crises=0, paused=False)


def state(t):
    """Stadtzustand oder Standardwerte für Bestände ohne ``disease``-Feld."""
    return t.get("disease") or initial()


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


def triggers(w, t):
    """Auslöser des eigenen Zugs. Mehrfach gleiche Merkmale zählen einmal."""
    from engine.game import improvement_at
    cells = local_tiles(w, t)
    s = state(t)
    pasture = any(improvement_at(w, p) == "PASTURE" for p in cells)
    swamp = any(w["tiles"][p] == rules.SUMP for p in cells)
    pest = 0
    if pasture and not s["paused"]:  # "Weide ruhen lassen" entfernt den Auslöser.
        pest = rules.STEP * (1 + int(t["pop"] >= 3))
    malaria = 0
    if swamp:
        malaria = rules.STEP * (1 + int(rainy(w["round"])))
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


def changes(s, inputs):
    """Vorzeichenrichtige Änderung je Leiste für diesen Zug, ohne Mutation."""
    if s["grace"] or s["recovery"] or s["remaining"]:
        return dict.fromkeys(rules.KEYS, 0)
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


def adjust(w, t, yields):
    """Zieht den Krisenabzug von einem Stadtertrag ab, mindestens null je Ressource."""
    loss = deduction(w, t)
    if not any(loss):
        return yields
    return [max(0, value - cut) for value, cut in zip(yields, loss)]


def tick(w, t):
    """Ein eigener Zug der Stadt: Schutz, Krise, Erholung oder normale Änderung."""
    if not enabled(w):
        return
    s = t.setdefault("disease", initial())
    for key, value in initial().items():
        s.setdefault(key, value)
    if s["grace"]:
        s["grace"] -= 1
    elif s["recovery"]:
        s["recovery"] -= 1
    elif s["remaining"]:
        s["remaining"] -= 1
        if not s["remaining"]:
            s["risk"][s["focus"]] = 0
            s["warned"][s["focus"]] = 0
            s["recovery"] = rules.RECOVERY_TURNS
    else:
        delta = changes(s, triggers(w, t))
        for key in rules.KEYS:
            s["risk"][key] += delta[key]
            s["warned"][key] = s["warned"][key] + 1 if s["risk"][key] >= rules.WARNING else 0
        leading = focus(s, s["risk"])
        if s["risk"][leading] >= rules.CRISIS:
            s.update(remaining=rules.CRISIS_TURNS, focus=leading, crises=s["crises"] + 1)
    for key in rules.KEYS:
        s["shield"][key] = max(0, s["shield"][key] - 1)
    refresh(s)


def initialize(w, starts):
    """Versioniert eine neue Partie: Stadtstruktur und Sumpffelder an Wasser."""
    from engine.game import neighbors
    w["disease_version"] = 1
    for town in w["cities"].values():
        town["disease"] = initial()
    rng = Random(w["seed"] * 65537 + 8)
    # Bestehende Vorkommen und Startkränze bleiben unangetastet; Sümpfe liegen am Wasser.
    reserved = {p for start in starts for p in (start, *neighbors(w, start))}
    sites = [p for p, tile in enumerate(w["tiles"])
             if tile in ("Aue", "Wüste", "Forst") and p not in reserved
             and str(p) not in w.get("resources", {})
             and any(w["tiles"][q] in ("Fluss", "Meer") for q in neighbors(w, p))]
    rng.shuffle(sites)
    for p in sites[:rules.SUMP_SITES]:
        w["tiles"][p] = rules.SUMP
