from engine.game import (
    sight, borders, owned, contacts, legal, income, production_cost, tile_yields,
    diplomacy_view, city_max_hp, economy_summary,
)
from rules.catalog import N, canonical_terrain
from rules.antike import catalog, city_hp

class StateSerializer:
    @staticmethod
    def snapshot(w,c,last_reason=None):
        visible = sight(w,c)
        land = borders(w)
        improvements = {p: imp for p, imp in w.get("improvements", {}).items() if p in visible}
        cities = {
            i:dict(
                t,
                income=income(w,t),
                maxHp=city_max_hp(w,t),
                buildCost=production_cost(t["c"],t["build"])[0] if t["build"] else 0,
            )
            for i,t in owned(w,c,"cities").items()
        }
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
        return dict(actualUnitCosts=catalog(c),round=w["round"],me=c,**grid,
                    economy=economy,lastTurn=last_turn,
                    economySummary=economy_summary(w, c),
                    improvements=improvements,
                    tileYields={p: tile_yields(dict(w, improvements=improvements),p) for p in improvements},
                    cities=cities,units=owned(w,c,"units"),
                    tiles=[[p,canonical_terrain(w["tiles"][p]),land.get(p,(0,None))[1]] for p in sorted(visible)],
                    exploredTiles=[[p,canonical_terrain(w["tiles"][p])] for p in sorted(explored - visible)],
                    neighbors=contacts(w,c),wars=[x for x in w["wars"] if c in x],
                    offers=[x for x in w["offers"] if c in x],
                    diplomacy=diplomacy,diplomacyQueue=diplomacy_queue,
                    tradeCooldowns=cooldowns,
                    visibleEnemies=[[key+":"+i,o["c"],o["p"],o.get("k") or o.get("name"),o["hp"]]
                        for key in ("units","cities") for i,o in w[key].items()
                        if o["c"]!=c and o["p"] in visible],
                    options=legal(w,c),
                    **({"wondersBuilt": w["wonders_built"]} if w.get("wonders_built") else {}))
