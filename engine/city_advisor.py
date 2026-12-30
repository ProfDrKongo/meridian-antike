"""Read-only, per-city advice drawn exclusively from legal management orders."""
from collections import defaultdict
from math import ceil

from engine import culture, disease, game
from engine.strategy import _settlement_distances


def _protection(w, town):
    if not disease.enabled(w):
        return {}
    state = disease.state(town)
    risk = state["risk"]
    exposure = disease.triggers(w, town)
    priorities = {}
    for key, name, buildings in (
        ("cholera", "Cholera", ("Brunnen", "Abwasserkanal")),
        ("malaria", "Malaria", ("Entwässerung",)),
        ("pest", "Pest", ("Speicherhof",)),
    ):
        value = risk[key]
        rise = exposure[key]
        if value < 40 and rise <= 0:
            continue
        reason = f"{name} droht durch niedrige Hygiene." if key == "cholera" else f"Die Stadt ist {name} ausgesetzt."
        if value:
            reason = f"{name} erreicht bereits {value}/100."
        for building in buildings:
            priorities[building] = (120 + value + rise, reason)
    return priorities


def recommendations(w, c, orders):
    """Use the same action list during the player's and the opponents' turns."""
    choices = defaultdict(set)
    for action in orders:
        if action["type"] == "PRODUCE":
            choices[action["city"]].add(action["item"])
    towns = {key: t for key, t in game.owned(w, c, "cities").items()
             if key in choices and not t["build"] and not t.get("queue")}
    if not towns:
        return {}
    visible = game.sight(w, c)
    land = game.borders(w)
    sites = _settlement_distances(w, c, visible, land)
    units = game.catalog(c)
    own = game.owned(w, c, "units").values()
    military = [u for u in w["units"].values()
                if u["p"] in visible and u["k"] not in game.CIVILIAN_UNITS]
    result = {}
    for key, town in towns.items():
        p = town["p"]
        local = set(game.nearby_on(w, p, 2)) & visible
        guarded = any(u["p"] == p and u["c"] == c for u in military)
        pressure = (any(u["c"] != c and u["p"] in local for u in military)
                    or any(q in land and land[q][1] != c for q in local))
        fields = sum(1 for q in local if land.get(q) == (p, c) and q != p
                     and game.passable(w, q) and not game.improvement_at(w, q))
        if culture.enabled(w):
            income, progress = culture.adjust(w, town, game.income(w, town, base=True), True)
            growth, work = progress["growth"], income[1]
        else:
            growth, work = game.income(w, town)[:2]
        slow = growth <= max(2, town["pop"])
        scores = {
            "Kornspeicher": (100 if slow else 74, "Zusätzliche Nahrung beschleunigt das Wachstum."),
            "Lagerhaus": (90 if slow else 38, "Mehr Nahrung und Wohnraum erlauben weiteres Wachstum."),
            "Wache": (42, "Eine Reserve sichert das Umland."),
            "Schütze": (45, "Fernkampf schützt die Zufahrten."),
            "Schreibschule": (34, "Mehr Wissen verkürzt die Forschung."),
        }
        if not guarded or pressure:
            reason = "An der Grenze fehlt zusätzlicher Schutz." if pressure else "Die Stadt hat keine Garnison."
            scores["Wache"] = (106, reason)
            scores["Schütze"] = (110 if pressure else 103, reason)
        if c == "E":
            if not guarded or pressure:
                scores["Holkan"] = (112, "Speerträger sichern den Zugang zur Stadt.")
            scores["Observatorium"] = (79, "Sternbeobachtung verbessert Forschung und Ernteplanung.")
            if w.get("culture_victory"):
                scores["Stufenpyramide"] = (81, "Zeremonien fördern Kultur und Prestige.")
        if pressure:
            scores["Stadtmauer"] = (108, "Die nahe Grenze erhöht das Angriffsrisiko.")
            scores["Wachturm"] = (107, "Die nahe Grenze erhöht das Angriffsrisiko.")
        if fields:
            staffed = any(u["p"] in local and u["k"] in ("Bauarbeiter", "Han-Pionier") for u in own)
            scores["Bauarbeiter"] = (55 if staffed else 84, "Freie Felder im Umland warten auf Ausbau.")
        if work >= 6:
            if p in sites and not any(u["k"] == "Siedler" for u in own):
                scores["Siedler"] = (80, "Freies Siedlungsland ist von hier aus erreichbar.")
            scores["Markt"] = (64, "Zusätzliches Gold deckt laufende Kosten.")
            scores["Werkstatt"] = (62, "Mehr Arbeit verkürzt spätere Bauzeiten.")
            if w.get("culture_victory"):
                scores["Heiligtum"] = (76, "Zusätzliche Kultur bringt den Kultursieg näher.")
        scores.update(_protection(w, town))

        def rank(item):
            return (-scores.get(item, (0, ""))[0], game.build_cost(w, c, item), item)

        ranked = sorted(choices[key], key=rank)
        first = ranked[0]
        second = next((name for name in ranked if (name in units) != (first in units)), None)
        selected = [first, second] if second else ranked[:2]
        cards = []
        for item in selected:
            cost = game.build_cost(w, c, item)
            rate = game.income(w, dict(town, build=item))[1]
            eta = max(1, ceil((cost - town["work"]) / rate)) if rate > 0 else None
            wonder = item in game.WONDERS or item in culture.WONDERS
            kind = "unit" if item in units else "wonder" if wonder else "building"
            reason = scores.get(item, (0, f"Benötigt nur {cost} Arbeit."))[1]
            cards.append(dict(id=item, kind=kind, label=item, eta_rounds=eta, reason=reason))
        result[key] = cards
    return result
