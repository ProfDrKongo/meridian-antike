"""Deterministische Balance-Messung der Seuchenmechanik (v0.8).

Das Skript ändert keine Spielregeln. Es spielt Partien mit den
Kampagnenvorgaben (Kultur v7 und Seuchen v1) über eine feste Seed-Reihe und
misst Krisenzüge und begonnene Krisen je 100 Stadtzüge. Der Zielkorridor aus
SEUCHEN.md (5–12 begonnene Krisen je 100 Stadtzüge) wird über ``crises_rate``
und ``crises_in_corridor`` geprüft; Krisenzüge (``rate``, ``in_corridor``)
stehen zum Vergleich daneben, weil eine Krise drei eigene Züge dauert. Die Züge
stammen von einem schlichten, festen Skript-Spieler ohne Modellaufrufe:

* Forschung in fester Reihenfolge: Bogen, Archiv, Gilde, Optik, Signal.
* Bau: Brunnen, sobald die Hygiene Cholerapunkte erzeugt, danach Speicherhof
  oder Entwässerung bei vorhandenem Auslöser und Abwasserkanal, sobald der
  Brunnen nicht mehr reicht.
* Maßnahmen: Nothilfe, sobald sie legal ist; Vorsorge ab Warnstufe 60 auf der
  höchsten Leiste. Weide ruhen lassen und Nachbarschaftshilfe bleiben aus.
* Spionage, Siedlerausbau und Modell-KI sind nicht Teil der Messung.

Szenarien: ``base`` ohne Weide, ``weide`` mit einer bestehenden Weide im
Stadtgebiet jeder Startstadt (Auslöser der Pest). Spielweisen: ``umsichtig``
(Brunnen, Abwasserkanal, Vorsorge und Nothilfe), ``massnahmen`` (Vorsorge und
Nothilfe ohne Bauten), ``bauten`` (Brunnen und Abwasserkanal), ``brunnen``
(nur Brunnen) und ``passiv`` (nichts davon). Der Vergleich zeigt, wo der
Zielkorridor zwischen voller Vorsorge und reinem Abwarten liegt.
"""
import argparse
import json
import statistics
from collections import Counter
from typing import NotRequired, TypedDict

from engine import disease as sickness
from engine.game import ActionValidator, income, legal, new_hex
from rules import disease as rules
from rules.catalog import END

RESEARCH = ("Bogen", "Archiv", "Gilde", "Optik", "Signal")
LEVELS = ("food", "work", "gold", "science")
CORRIDOR = (5.0, 12.0)  # Zielkorridor: begonnene Krisen je 100 Stadtzüge (crises_rate)
GAME_ROUNDS = 60
# Spielweisen der Messung: Gesundheitsbauten, Abwasserkanal, Vorsorge, Nothilfe.
POLICIES = {
    "umsichtig": dict(build=True, sewer=True, vorsorge=True, nothilfe=True),
    "massnahmen": dict(build=False, sewer=False, vorsorge=True, nothilfe=True),
    "bauten": dict(build=True, sewer=True, vorsorge=False, nothilfe=False),
    "brunnen": dict(build=True, sewer=False, vorsorge=False, nothilfe=False),
    "passiv": dict(build=False, sewer=False, vorsorge=False, nothilfe=False),
}


def wish(w, town, style):
    """Nächstes Gesundheitsgebäude nach fester Priorität oder None."""
    buildings = town.get("buildings", ())
    if rules.WELL not in buildings and sickness.cholera(sickness.hygiene(town)) > 0:
        return rules.WELL
    if (style["sewer"] and rules.SEWER not in buildings and rules.WELL in buildings
            and sickness.cholera(sickness.hygiene(town)) > 0):
        return rules.SEWER
    triggers = sickness.triggers(w, town)
    if rules.STORE not in buildings and triggers["pest"] > 0:
        return rules.STORE
    if rules.DRAIN not in buildings and triggers["malaria"] > 0:
        return rules.DRAIN
    return None


def pick_measure(city_id, town, opts, style):
    """Nothilfe vor Vorsorge: erst die laufende Krise kürzen, dann vorbeugen."""
    crisis = dict(type="MEASURE", city=city_id, measure=rules.NOTHILFE)
    if style["nothilfe"] and crisis in opts:
        return crisis
    if not style["vorsorge"]:
        return None
    state = sickness.state(town)
    best = None
    for bar in rules.KEYS:
        if state["risk"][bar] < rules.WARNING:
            continue
        if dict(type="MEASURE", city=city_id, measure=rules.VORSORGE, bar=bar) not in opts:
            continue
        if best is None or state["risk"][bar] > state["risk"][best]:
            best = bar
    if best is None:
        return None
    return dict(type="MEASURE", city=city_id, measure=rules.VORSORGE, bar=best)


def plan(w, c, policy="umsichtig"):
    """Feste Zugfolge eines Reichs, nur aus den legalen Aktionen."""
    opts = legal(w, c)
    style = POLICIES[policy]
    actions = []
    f = w["civs"][c]
    if not f["goal"]:
        for tech in RESEARCH:
            if tech in f["tech"]:
                continue
            order = dict(type="RESEARCH", tech=tech)
            if order in opts:
                actions.append(order)
            break
    for city_id, town in sorted(w["cities"].items()):
        if town["c"] != c:
            continue
        if style["build"] and not town.get("build"):
            order = dict(type="PRODUCE", city=city_id, item=wish(w, town, style))
            if order["item"] and order in opts:
                actions.append(order)
        if style["vorsorge"] or style["nothilfe"]:
            measure = pick_measure(city_id, town, opts, style)
            if measure:
                actions.append(measure)
    return actions


class Turns(TypedDict):
    city_turns: int
    crisis_turns: int


class Counts(Turns):
    loss: dict[str, int]
    deduction: dict[str, int]
    measures: Counter[str]
    by_civ: dict[str, Turns]


class GameStats(Counts):
    rounds: int
    winner: str | None
    crises: int
    built: Counter[str]
    crises_by_civ: Counter[str]
    variant_uses: Counter[str]


class Variant(Turns):
    realm: str
    building: str
    variant: str
    crises: int
    variant_uses: int
    rate: float
    crises_rate: float
    crises_in_corridor: bool


class Comparison(TypedDict):
    scenario: str
    policy: str
    seeds: int
    by_civ: dict[str, Variant]


class Summary(Turns):
    loss: Counter[str]
    deduction: Counter[str]
    measures: Counter[str]
    built: Counter[str]
    crises: int
    rounds: list[int]
    winners: Counter[str | None]
    per_seed: list[float]
    scenario: str
    policy: str
    rate: NotRequired[float]
    crises_rate: NotRequired[float]
    crises_in_corridor: NotRequired[bool]
    by_civ: NotRequired[dict[str, dict]]
    rounds_median: NotRequired[float]
    in_corridor: NotRequired[bool]


def empty_stats(w) -> Counts:
    return Counts(city_turns=0, crisis_turns=0, loss={key: 0 for key in LEVELS},
                  deduction={key: 0 for key in LEVELS}, measures=Counter(),
                  by_civ={c: Turns(city_turns=0, crisis_turns=0) for c in w["civs"]})


def tally(w, c, actions, stats):
    """Zählt Stadtzüge, Krisenzüge und deren Ertragsausfall vor dem Zugende."""
    for action in actions:
        if action["type"] == "MEASURE":
            stats["measures"][action["measure"]] += 1
    for town in w["cities"].values():
        if town["c"] != c:
            continue
        stats["city_turns"] += 1
        stats["by_civ"][c]["city_turns"] += 1
        cut = sickness.deduction(w, town)
        if not any(cut):
            continue
        stats["crisis_turns"] += 1
        stats["by_civ"][c]["crisis_turns"] += 1
        healthy = income(w, dict(town, disease=sickness.initial()))
        applied = income(w, town)
        for index, key in enumerate(LEVELS):
            stats["loss"][key] += healthy[index] - applied[index]
            stats["deduction"][key] += cut[index]


def play(seed, scenario="base", policy="umsichtig", *, grant_variants=False):
    """Eine Partie mit festem Skript-Spieler; liefert Endstand und Messwerte."""
    w = new_hex(seed, difficulty="knight", culture=True, disease=True)
    if scenario == "weide":
        # Szenario: in jeder Startstadt besteht bereits eine Weide im Gebiet.
        for town in w["cities"].values():
            cell = next((p for p in sickness.local_tiles(w, town) if p != town["p"]), None)
            if cell is not None:
                w.setdefault("improvements", {})[str(cell)] = {
                    "kind": rules.PASTURE, "built_round": 1}
    if grant_variants:
        for town in w["cities"].values():
            spec = rules.REALM_VARIANTS.get(town["c"])
            if spec and spec["building"] not in town.get("buildings", ()):
                town.setdefault("buildings", []).append(spec["building"])
    stats = empty_stats(w)
    variant_uses = Counter()
    while not w["winner"] and w["round"] <= GAME_ROUNDS:
        actor = w["active"]
        before_used = dict(w.get("disease_variant_used", {}))
        actions = plan(w, actor, policy)
        tally(w, actor, actions, stats)
        w = ActionValidator.run(w, actor, actions + [END])
        after_used = w.get("disease_variant_used", {})
        if after_used.get(actor) != before_used.get(actor):
            variant_uses[actor] += 1
    built = Counter(
        name for town in w["cities"].values() for name in town.get("buildings", ())
        if name in rules.BUILDINGS)
    crises = Counter()
    for town in w["cities"].values():
        crises[town["c"]] += sickness.state(town)["crises"]
    return w, GameStats(**stats, rounds=w["round"], winner=w["winner"], built=built,
                        crises=sum(crises.values()), crises_by_civ=crises, variant_uses=variant_uses)


def variant_comparison(seeds) -> Comparison:
    """Vergleicht die vier Reichsvarianten (Nilometer, Satrapenpalast, Akademie, Lehrhaus)."""
    names = {"A": "Ägypten (Echnaton)", "B": "Persien (Xerxes)",
             "C": "China (Sunzi)", "D": "Israel (Salomon)"}
    by_civ = {
        c: Variant(
            realm=names[c],
            building=rules.REALM_VARIANTS[c]["building"],
            variant=rules.REALM_VARIANTS[c]["id"],
            city_turns=0,
            crisis_turns=0,
            crises=0,
            variant_uses=0,
            rate=0.0, crises_rate=0.0, crises_in_corridor=False,
        )
        for c in ("A", "B", "C", "D")
    }
    for seed in seeds:
        _, stats = play(seed, scenario="weide", policy="massnahmen", grant_variants=True)
        for c, row in by_civ.items():
            row["city_turns"] += stats["by_civ"][c]["city_turns"]
            row["crisis_turns"] += stats["by_civ"][c]["crisis_turns"]
            row["crises"] += stats["crises_by_civ"][c]
            row["variant_uses"] += stats["variant_uses"][c]
    for row in by_civ.values():
        ct = row["city_turns"]
        row["rate"] = round(100.0 * row["crisis_turns"] / ct, 2) if ct else 0.0
        row["crises_rate"] = round(100.0 * row["crises"] / ct, 2) if ct else 0.0
        row["crises_in_corridor"] = CORRIDOR[0] <= row["crises_rate"] <= CORRIDOR[1]
    return Comparison(scenario="weide", policy="massnahmen", seeds=len(seeds), by_civ=by_civ)


def search(seeds, scenario, policy="umsichtig"):
    """Fasst die Messwerte über alle Seeds zusammen."""
    total = Summary(city_turns=0, crisis_turns=0, loss=Counter({k: 0 for k in LEVELS}),
                 deduction=Counter({k: 0 for k in LEVELS}), measures=Counter(), built=Counter(),
                 crises=0, rounds=[], winners=Counter(), per_seed=[], scenario=scenario,
                 policy=policy)
    by_civ = {}
    for seed in seeds:
        _, stats = play(seed, scenario, policy)
        total["city_turns"] += stats["city_turns"]
        total["crisis_turns"] += stats["crisis_turns"]
        total["crises"] += stats["crises"]
        total["loss"].update(stats["loss"])
        total["deduction"].update(stats["deduction"])
        total["measures"].update(stats["measures"])
        total["built"].update(stats["built"])
        total["rounds"].append(stats["rounds"])
        total["winners"][stats["winner"]] += 1
        rate = 100.0 * stats["crisis_turns"] / stats["city_turns"] if stats["city_turns"] else 0.0
        total["per_seed"].append(round(rate, 1))
        for civ, values in stats["by_civ"].items():
            row = by_civ.setdefault(civ, dict(city_turns=0, crisis_turns=0))
            row["city_turns"] += values["city_turns"]
            row["crisis_turns"] += values["crisis_turns"]
    rate = 100.0 * total["crisis_turns"] / total["city_turns"] if total["city_turns"] else 0.0
    total["rate"] = round(rate, 2)
    crises = 100.0 * total["crises"] / total["city_turns"] if total["city_turns"] else 0.0
    total["crises_rate"] = round(crises, 2)
    total["crises_in_corridor"] = CORRIDOR[0] <= total["crises_rate"] <= CORRIDOR[1]
    total["by_civ"] = {civ: dict(row, rate=round(100.0 * row["crisis_turns"] / row["city_turns"], 2)
                                 if row["city_turns"] else 0.0)
                       for civ, row in sorted(by_civ.items())}
    total["rounds_median"] = statistics.median(total["rounds"]) if total["rounds"] else 0
    total["in_corridor"] = CORRIDOR[0] <= total["rate"] <= CORRIDOR[1]
    return total


def report(name, seeds, result):
    """Kurze Textfassung einer Messung."""
    lines = [f"Messung {name}: {len(seeds)} Seeds ({seeds[0]}-{seeds[-1]}) · "
             f"{result['city_turns']} Stadtzüge · {result['crisis_turns']} Krisenzüge · "
             f"{result['rate']:.2f} Krisenzüge je 100 Stadtzüge (Vergleich, "
             f"{'im Korridor' if result['in_corridor'] else 'außerhalb von 5–12'}) · "
             f"{result['crises_rate']:.2f} begonnene Krisen je 100 Stadtzüge (Zielkorridor: "
             f"{'erreicht' if result['crises_in_corridor'] else 'außerhalb von 5–12'})",
             "  Ausfall (angewandt): " + ", ".join(
                 f"{key} {result['loss'][key]}" for key in LEVELS) +
             " · Abzug vor Begrenzung: " + ", ".join(
                 f"{key} {result['deduction'][key]}" for key in LEVELS),
             "  Maßnahmen: " + (", ".join(f"{k} {v}" for k, v in sorted(result["measures"].items()))
                                 or "keine") +
             " · Bauten: " + (", ".join(f"{k} {v}" for k, v in sorted(result["built"].items()))
                             or "keine") +
             f" · Krisen begonnen: {result['crises']}",
             "  Je Reich (je 100 Stadtzüge): " + ", ".join(
                 f"{civ} {row['rate']:.2f} ({row['crisis_turns']}/{row['city_turns']})"
                 for civ, row in result["by_civ"].items()),
             f"  Runden bis Partieende: Median {result['rounds_median']} · Sieger: " +
             (", ".join(f"{k} {v}" for k, v in sorted(
                 result["winners"].items(), key=lambda item: -item[1])) or "keiner"),
             "  Streuung je Seed (Krisenzüge je 100): min "
             f"{min(result['per_seed']):.1f} · Median {statistics.median(result['per_seed']):.1f}"
             f" · max {max(result['per_seed']):.1f}"]
    return "\n".join(lines)


def clean(result):
    """JSON-fähige Kopie ohne Counter."""
    data = dict(result)
    data["measures"] = dict(data["measures"])
    data["built"] = dict(data["built"])
    data["winners"] = dict(data["winners"])
    return data


def main():
    parser = argparse.ArgumentParser(description="Deterministische Balance-Messung der Seuchenmechanik")
    parser.add_argument("--seeds", type=int, default=30, help="Anzahl der Seeds ab 1")
    parser.add_argument("--first", type=int, default=1, help="erster Seed")
    parser.add_argument("--scenario", choices=("base", "weide", "both"), default="base")
    parser.add_argument("--policy", choices=(*POLICIES, "all"), default="all")
    parser.add_argument("--json", help="Messwerte zusätzlich als JSON schreiben")
    parser.add_argument("--variants", action="store_true",
                        help="Zusätzlichen Vergleich der vier Reichsvarianten ausgeben")
    parser.add_argument("--verify", action="store_true",
                        help="Messung wiederholen und identische Werte verlangen")
    args = parser.parse_args()
    seeds = list(range(args.first, args.first + args.seeds))
    names = ("base", "weide") if args.scenario == "both" else (args.scenario,)
    policies = list(POLICIES) if args.policy == "all" else [args.policy]
    print("Seuchen-Balance · Schwierigkeit knight · Kultur v7 · Seuchen v1 · "
          "Modellaufrufe: keine · Zielkorridor 5–12 begonnene Krisen je 100 Stadtzüge")
    data = {}
    for name in names:
        for policy in policies:
            label = f"{name}/{policy}"
            result = search(seeds, name, policy)
            data[label] = clean(result)
            print(report(label, seeds, result))
            if args.verify:
                again = clean(search(seeds, name, policy))
                same = again == data[label]
                print(f"  Wiederholung identisch: {same}")
                if not same:
                    raise SystemExit(1)
    if args.variants:
        vc = variant_comparison(seeds)
        data["realm_variants"] = vc
        print("Reichsvarianten-Vergleich (weide/massnahmen, mit Sondergebäude):")
        for civ, row in vc["by_civ"].items():
            print(f"  {civ} {row['realm']} ({row['building']}): "
                  f"{row['crises_rate']:.2f} begonnene Krisen / 100 "
                  f"({row['rate']:.2f} Krisenzüge / 100, Varianten-Einsätze: {row['variant_uses']})")
    if args.json:
        with open(args.json, "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=1)
        print(f"JSON geschrieben: {args.json}")


if __name__ == "__main__":
    main()
