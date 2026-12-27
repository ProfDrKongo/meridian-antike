from engine.game import sight, borders, owned, contacts, legal, income
from rules.catalog import N
from rules.antike import catalog

class StateSerializer:
    @staticmethod
    def snapshot(w,c):
        visible = sight(w,c)
        land = borders(w)
        cities = {i:dict(t,income=income(w,t)) for i,t in owned(w,c,"cities").items()}
        grid = w.get("grid", dict(width=N,height=N,layout="square"))
        return dict(actualUnitCosts=catalog(c),round=w["round"],me=c,**grid,
                    economy=dict(w["civs"][c]),
                    cities=cities,units=owned(w,c,"units"),
                    tiles=[[p,w["tiles"][p],land.get(p,(0,None))[1]] for p in sorted(visible)],
                    neighbors=contacts(w,c),wars=[x for x in w["wars"] if c in x],
                    offers=[x for x in w["offers"] if c in x],
                    visibleEnemies=[[key+":"+i,o["c"],o["p"],o.get("k"),o["hp"]]
                        for key in ("units","cities") for i,o in w[key].items()
                        if o["c"]!=c and o["p"] in visible],
                    options=legal(w,c))
