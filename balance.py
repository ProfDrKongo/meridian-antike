"""Reproducible, isolated economy benchmarks. No runtime opponent policy."""
from engine.game import new, finish, owned, income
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
    for r in range(1,61):
        w["round"]=r
        if not f["goal"]:
            f["goal"]=next(tech)
        finish(w,c)
        if r==12:
            pop=t["pop"]
        if w["winner"]:
            return start,times,pop,r
    raise AssertionError("Signal fehlt")

if __name__=="__main__":
    for c in "ABC":
        data=[measure(new(seed,pos),c) for pos in permutations((10,16,67)) for seed in range(5)]
        print(c,len(data),data[0],all(x==data[0] for x in data))
