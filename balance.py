"""Reproducible, isolated economy benchmarks. No runtime opponent policy."""
from copy import deepcopy
from engine.game import new, new_hex, finish, owned, income
from itertools import permutations
from rules.antike import costs

def measure(w,c):
    t=next(iter(owned(w,c,"cities").values()))
    f=w["civs"][c]
    # Gold and work in independent construction scenarios
    import copy
    times=[]
    for unit in ["Siedler","Schütze"]:
        sim=copy.deepcopy(w)
        town=sim["cities"][str(t["p"])]
        sim["civs"][c]["tech"]=["Bogen"]
        sim["civs"][c]["gold"]-=costs(c,unit)[1]
        town["build"]=unit
        for r in range(1,8):
            sim["round"]=r
            finish(sim,c)
            if not town["build"]:
                times.append(r)
                break
    tech=iter(["Archiv","Bogen","Gilde","Optik","Signal"])
    start=income(w,t)
    pop=None
    for r in range(1,61):
        w["round"]=r
        if not f["goal"]:
            f["goal"]=next(tech)
        finish(w,c)
        if r==12:
            pop=t["pop"]
        if w["winner"]:
            return start,times,pop if pop is not None else t["pop"],r
    raise AssertionError("Signal fehlt")

def expansion_benchmark(c, seed=19, starts=None, world=None):
    """Isolate a fixed research/build sequence. No live opponent decisions."""
    from engine.game import ActionValidator
    from rules.antike import SPECIAL
    from rules.catalog import END

    if world is not None:
        if starts is not None:
            raise ValueError("Pass either a world or legacy starts, not both")
        w = deepcopy(world)
    else:
        w = new_hex(seed) if starts is None else new(seed, starts)
    key = next(iter(owned(w, c, "cities")))
    perk = SPECIAL[c]
    goals = iter(["Bogen", perk["tech"], "Archiv", "Gilde", "Optik", "Signal"])
    record = {}
    while not w["winner"]:
        actor, r = w["active"], w["round"]
        orders = []
        if actor == c:
            f, town = w["civs"][c], w["cities"][key]
            if not f["goal"]:
                orders.append(dict(type="RESEARCH", tech=next(goals)))
            if perk["tech"] in f["tech"] and not town["build"]:
                if not town["buildings"]:
                    orders.append(dict(type="PRODUCE", city=key, item=perk["building"]))
                elif "unit" not in record:
                    orders.append(dict(type="PRODUCE", city=key, item=perk["unit"]))
            w = ActionValidator.run(w, actor, orders + [END])
            if perk["tech"] in w["civs"][c]["tech"]:
                record.setdefault("tech", r)
            if w["cities"][key]["buildings"]:
                record.setdefault("building", r)
            if any(u["k"] == perk["unit"] for u in w["units"].values()):
                record.setdefault("unit", r)
        else:
            finish(w, actor)
    record["winner"] = w["winner"]
    record["round"] = w["round"]
    return record


if __name__ == "__main__":
    for side in new(19)["civs"]:
        data = [measure(new(seed, pos), side)
                for pos in permutations((10, 16, 67)) for seed in range(5)]
        print("9x9", side, len(data), data[0], all(x == data[0] for x in data))
    for side in new_hex(19)["civs"]:
        print("17x13", side, expansion_benchmark(side))
