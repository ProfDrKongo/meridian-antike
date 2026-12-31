"""Shared end conditions, including reconstruction of legacy terminal frames."""
from rules.catalog import TECH

NAMES = dict(A="Ägypten", B="Persien", C="China", D="Israel", E="Maya")
REASONS = dict(science="Forschung", culture="Kultur", conquest="Eroberung",
               elimination="Letzte Stadt verloren", round_limit="Rundenlimit", unknown="Unbekannt")
FIELDS = ("outcome", "victory_type", "defeat_reason", "winner_faction",
          "triggering_turn", "outcome_text", "victory_metrics")


def enabled(w, kind):
    return not w.get("sandbox_continue") and w.get(kind + "_victory", kind == "signal") is True


def resume(w):
    for key in FIELDS:
        w.pop(key, None)
    w.update(winner=None, victory_reason=None, sandbox_continue=True)


def record(w, actor=None, turn=None):
    from engine import culture
    rules = w.get("civ_rules", {})
    player = next((c for c, rule in rules.items() if rule.get("scope") == "player"),
                  None if rules else w.get("player"))
    winner = w.get("winner")
    lost = player is not None and player not in w["civs"]
    if not winner and not lost:
        return
    side = winner or actor
    name = NAMES.get(side, side) if side else "Unbekannt"
    cost = TECH["Signal"][0]
    if lost:
        kind, text, metrics = "elimination", f"{name} eroberte deine letzte Stadt.", {"Eigene Städte": [0, 1]}
    elif winner == "Remis":
        kind, text = "round_limit", "Rundenlimit erreicht, die Partie endet unentschieden."
        metrics = {"Runde": [w["round"], w.get("max_rounds") or w["round"]]}
        side = None
    elif w.get("victory_reason") == "Kultur":
        kind, text = "culture", f"{name} erfüllt alle vier Kulturziele."
        metrics = culture.goals(w, side)
    elif enabled(w, "signal") and "Signal" in w["civs"].get(side, {}).get("tech", []):
        kind, text, metrics = "science", f"{name} hat „Signal“ erforscht.", {"Wissen für Signal": [cost, cost]}
    elif len(w["civs"]) == 1 and side in w["civs"]:
        kind, text, metrics = "conquest", f"{name} hat alle Rivalen besiegt.", {"Verbleibende Reiche": [1, 1]}
    else:
        kind, text, metrics = "unknown", f"{name} gewann. Der Spielstand enthält keinen eindeutigen Grund.", {}
    result = "defeat" if lost or (player and player != side) else "victory"
    if kind == "round_limit":
        result = "draw"
    w.update(outcome=result, victory_type=kind, winner_faction=side,
             defeat_reason=("last_city" if lost else "enemy_" + kind) if result == "defeat" else None,
             triggering_turn=turn or w["round"], outcome_text=text, victory_metrics=metrics,
             victory_reason=REASONS[kind])


def report(w):
    return {key: w.get(key) for key in FIELDS}


def progress(w):
    from engine import culture
    cost, required = TECH["Signal"]
    rows = []
    for side, faction in sorted(w["civs"].items()):
        have = faction["tech"]
        done = "Signal" in have
        ready = sum(t in have for t in required)
        points = cost if done else min(cost, faction["science"]) if ready == len(required) else 0
        rows.append(dict(side=side, name=NAMES.get(side, side),
                         science={"Voraussetzungen": [ready, len(required)], "Wissen für Signal": [points, cost]},
                         culture=culture.goals(w, side) if culture.enabled(w) else {}))

    def leader(kind):
        def rank(row):
            return sum(min(1, a / b) for a, b in row[kind].values())
        best = max(rows, key=rank, default=None)
        return {k: best[k] for k in ("side", "name", kind)} if best else None

    return dict(science=leader("science") if enabled(w, "signal") else None,
                culture=leader("culture") if culture.enabled(w) and enabled(w, "culture") else None,
                conquest=None if w.get("sandbox_continue") else len(rows),
                limit=None if w.get("sandbox_continue") else w.get("max_rounds"))
