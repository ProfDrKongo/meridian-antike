from typing import Any, NotRequired, TypedDict

from engine.game import (
    sight, borders, owned, contacts, legal, income, build_cost, tile_yields, terrain_features,
    diplomacy_view, city_max_hp, economy_summary,
)
from rules.catalog import N, base_terrain
from rules.antike import catalog, city_hp

def shortages(city_incomes, balance):
    """Report low growth (<2 food/pop) and net deficits, never choose an action."""
    result = {}
    slow = [key for key, city in city_incomes.items() if city["income"][0] < 2 * city["pop"]]
    if slow:
        result["food"] = slow
    if balance["net_per_turn"] < 0:
        result["gold"] = -balance["net_per_turn"]
    return result


def disease_chronicle(w, c, limit=12):
    """Sichtbare Einträge der Seuchenchronik eines Reichs.

    Öffentliche Einträge (Besitzer ``None``) und eigene Einträge erscheinen;
    fremde private Einträge, Missionen und Angebote bleiben verborgen. Ältere
    Einträge ohne Kennung fallen auf ihren Text zurück.
    """
    from engine import disease
    if not disease.enabled(w):
        return []
    visible = []
    for entry in w.get("disease_events", ()):
        owner = entry[0]
        if owner not in (None, c):
            continue
        detail = entry[2] if len(entry) > 2 and isinstance(entry[2], dict) else None
        visible.append(dict(detail) if detail else dict(kind="text", text=entry[1]))
    return visible[-limit:]


class DiseaseView(TypedDict):
    phase: str
    focus: str
    risk: dict[str, int]
    triggers: dict[str, int]
    change: dict[str, int]
    loss: list[int]
    remaining: int
    recovery: int
    grace: int
    shield: dict[str, int]
    paused: bool
    helped: bool
    measure: str | None
    variant: NotRequired[dict]


def city_disease(w, t) -> DiseaseView:
    """Gefilterte Seuchenlage einer eigenen Stadt fuer Modell und Oberflaeche.

    Sichtbar sind Phase, Leisten, Ausloeser, Prognose, Ertragsabzug, Restzuege
    und eigene aktive Massnahmen. Gegnerische Geheimaktionen (``spy``),
    Missionslisten, interne Zaehler und fremde Staedte bleiben verborgen.
    """
    from engine import disease
    state = disease.state(t)
    triggers = disease.triggers(w, t)
    result = DiseaseView(
        phase=state["phase"], focus=state["focus"],
        risk=dict(state["risk"]), triggers=dict(triggers),
        change=disease.changes(state, triggers),
        loss=list(disease.deduction(w, t)),
        remaining=state["remaining"], recovery=state["recovery"], grace=state["grace"],
        shield={key: turns for key, turns in state["shield"].items() if turns},
        paused=bool(state["paused"]), helped=disease.already_helped(state),
        measure=t.get("disease_measure") or None,
    )
    variant = disease.realm_variant(w, t)
    if variant:
        result["variant"] = variant
    return result


class StateSerializer:
    @staticmethod
    def snapshot(w,c,last_reason=None) -> dict[str, Any]:
        visible = sight(w,c)
        land = borders(w)
        improvements = {int(p): imp for p, imp in w.get("improvements", {}).items() if int(p) in visible}
        cities = {}
        for i, t in owned(w, c, "cities").items():
            town: dict[str, Any] = dict(
                t,
                income=income(w,t),
                maxHp=city_max_hp(w,t),
                buildCost=build_cost(w, t["c"], t["build"]) if t["build"] else 0,
            )
            if "disease" in t:
                town["disease"] = city_disease(w, t)
            town.pop("disease_measure", None)
            town.pop("disease_science_pause", None)
            town.pop("disease_no_work_pause", None)
            cities[i] = town
        grid = w.get("grid", dict(width=N,height=N,layout="square"))
        economy = dict(w["civs"][c])
        last_actions = economy.pop("lastActions", [])
        explored = set(economy.pop("explored", ()))
        last_turn = dict(actions=last_actions)
        if last_reason:
            last_turn["reason"] = last_reason
        cooldowns = {
            k: r - w["round"]
            for k, r in w.get("trades", {}).items()
            if c in k and r > w["round"]
        }
        diplomacy, diplomacy_queue = diplomacy_view(w, c)
        balance = economy_summary(w, c)
        details: dict[str, Any]
        if w.get("economy_version") == 6:
            from engine.resources import view
            details = view(w, c, visible)
            details["shortages"] = shortages(cities, balance)
        else:
            details = {"tileYields": {p: tile_yields(dict(w, improvements=improvements), p)
                                      for p in improvements}}
        features = terrain_features(w, explored | visible)
        details.update(features)
        if w.get("economy_version") != 6:
            for p in features["ruins"]:
                if p in visible:
                    details["tileYields"][p] = tile_yields(w, p)
        wonders = w.get("wonders_built", {})
        if w.get("culture_version") == 7:
            from engine.culture import view, visual
            details["culture"] = view(w, c)
            for key, town in cities.items():
                town.update(visual(w, w["cities"][key]))
            # Wonder announcements are public. The coordinates of an undiscovered
            # foreign city are not.
            wonders = {
                name: dict(record) if record["civ"] == c or int(record["city"]) in visible
                else {key: value for key, value in record.items() if key != "city"}
                for name, record in wonders.items()
            }
        extra = {}
        if w.get("disease_version") == 1:
            extra["diseaseChronicle"] = disease_chronicle(w, c)
        return dict(actualUnitCosts=catalog(c),round=w["round"],me=c,**grid,
                    economy=economy,lastTurn=last_turn,
                    economySummary=balance,
                    improvements=improvements,
                    **details,
                    cities=cities,units=owned(w,c,"units"),
                    tiles=[[p,base_terrain(w["tiles"][p]),land.get(p,(0,None))[1]] for p in sorted(visible)],
                    exploredTiles=[[p,base_terrain(w["tiles"][p])] for p in sorted(explored - visible)],
                    neighbors=contacts(w,c),wars=[x for x in w["wars"] if c in x],
                    offers=[x for x in w["offers"] if c in x],
                    diplomacy=diplomacy,diplomacyQueue=diplomacy_queue,
                    tradeCooldowns=cooldowns,
                    visibleEnemies=[[key+":"+i,o["c"],o["p"],o.get("k") or o.get("name"),o["hp"]]
                        for key in ("units","cities") for i,o in w[key].items()
                        if o["c"]!=c and o["p"] in visible
                        and not (key == "units" and o.get("loaded_in"))],
                    options=legal(w,c),
                    **(extra),
                    **({"wondersBuilt": wonders} if wonders else {}))
