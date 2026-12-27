from rules.antike import BUILDINGS, SPECIAL, catalog, costs, city_hp, tech_catalog
from copy import deepcopy
from random import Random
from rules.catalog import YIELDS, UNITS, TECH, END, N

CELLS = range(N*N)

def distance(a,b):
    return abs(a%N-b%N)+abs(a//N-b//N)

def nearby(p,r):
    return [q for q in CELLS if distance(p,q)<=r]

def spawn(w,c,p,k):
    w["civs"][c]["serial"] += 1
    w["units"][c+str(w["civs"][c]["serial"])] = dict(c=c,p=p,k=k,hp=8,used=False)

def city(w,c,p):
    w["cities"][str(p)] = dict(c=c,p=p,hp=city_hp(c),pop=1,food=0,work=0,
                               build=None,buildings=[])

def production_cost(c,k):
    if k in BUILDINGS:
        return BUILDINGS[k][:2]
    return costs(c,k)[:2]

def new(seed,starts=(10,16,67)):
    rng = Random(seed)
    w = dict(seed=seed,tiles=rng.choices(list(YIELDS),k=N*N),round=1,active="A",
             units={},cities={},civs={},wars=[],offers=[],winner=None)
    # Same starting yields. Keep the rest of the map seed-dependent.
    for p in starts:
        ring = list(YIELDS)
        rng.shuffle(ring)
        for q,terrain in zip([p-N,p-1,p+1,p+N],ring):
            w["tiles"][q]=terrain
        w["tiles"][p]="Aue"
    for c,p in zip("ABC",starts):
        w["civs"][c] = dict(serial=0,gold=10,science=0,tech=[],goal=None,known=[])
        city(w,c,p)
        spawn(w,c,p,"Wache")
        spawn(w,c,p+1,"Bote")
    return w

def owned(w,c,key):
    return {i:o for i,o in w[key].items() if o["c"]==c}

def borders(w):
    # Ties go to the lower city cell.
    return {p:min((distance(p,t["p"]),t["p"],t["c"]) for t in w["cities"].values()
                  if distance(p,t["p"])<=1)[1:]
            for p in CELLS if any(distance(p,t["p"])<=1 for t in w["cities"].values())}

def sight(w,c):
    seen = {p for p,(_,owner) in borders(w).items() if owner==c}
    for key in ("units","cities"):
        for o in owned(w,c,key).values():
            seen.update(nearby(o["p"],(4 if c=="B" else 3) if o.get("k")=="Bote" else 2))
    return seen

def contacts(w,c):
    seen = sight(w,c)
    visible = {o["c"] for key in ("units","cities") for o in w[key].values() if o["p"] in seen}
    return sorted(((visible|set(w["civs"][c]["known"])) & set(w["civs"]))-{c})

def pair(a,b):
    return "".join(sorted((a,b)))

def legal(w,c):
    if w["winner"] or c!=w["active"]:
        return []
    opts = [END]
    f = w["civs"][c]
    land = borders(w)
    occupied = {u["p"] for u in w["units"].values()}
    for i,u in owned(w,c,"units").items():
        if u["used"]:
            continue
        p = u["p"]
        for q in nearby(p,1):
            t = w["cities"].get(str(q))
            if q not in occupied and (not t or t["c"]==c):
                opts.append(dict(type="MOVE",unit=i,to=q))
        if u["k"]=="Siedler" and p not in land:
            opts.append(dict(type="FOUND_CITY",unit=i))
        reach = UNITS[u["k"]][3]
        for key in ("units","cities"):
            for j,v in w[key].items():
                if pair(c,v["c"]) in w["wars"] and distance(p,v["p"])<=reach and reach:
                    if key=="cities" and v["p"] in occupied:
                        continue
                    opts.append(dict(type="ATTACK",unit=i,target=key+":"+j))
    unit_catalog = catalog(c)
    building = SPECIAL[c]["building"]
    _,building_gold,building_tech = BUILDINGS[building]
    for j,t in owned(w,c,"cities").items():
        if t["build"]:
            continue
        for k,(_,gold,_,_,need) in unit_catalog.items():
            if gold<=f["gold"] and (not need or need in f["tech"]):
                opts.append(dict(type="PRODUCE",city=j,item=k))
        if (building not in t.get("buildings",()) and building_gold<=f["gold"]
                and building_tech in f["tech"]):
            opts.append(dict(type="PRODUCE",city=j,item=building))
    for k,(_,deps) in tech_catalog(c).items():
        if not f["goal"] and k not in f["tech"] and set(deps)<=set(f["tech"]):
            opts.append(dict(type="RESEARCH",tech=k))
    for b in contacts(w,c):
        if pair(c,b) in w["wars"]:
            modes = ["PEACE"]
        else:
            modes = ["WAR","TRADE"]
        for mode in modes:
            if [c,b,mode] not in w["offers"]:
                opts.append(dict(type="DIPLOMACY",other=b,mode=mode))
    return opts

def income(w,t):
    tech = w["civs"][t["c"]]["tech"]
    buildings = t.get("buildings",())
    result = [0,t["pop"],int("Gilde" in tech)*2,1+2*int("Archiv" in tech)]
    has_floodplain = False
    for p,(center,_) in borders(w).items():
        if center==t["p"]:
            terrain = w["tiles"][p]
            result = [a+b for a,b in zip(result,YIELDS[terrain])]
            has_floodplain |= terrain=="Aue"
    if t["c"]=="A" and has_floodplain:
        result[0]+=2
    if "Nilometer" in buildings and has_floodplain:
        result[1]+=2
    if "Satrapenpalast" in buildings:
        result[2]+=2
    if "Akademie" in buildings:
        result[3]+=1
    return result

def finish(w,c):
    f = w["civs"][c]
    f["known"] = contacts(w,c)
    for u in owned(w,c,"units").values():
        u["used"] = False
    for t in owned(w,c,"cities").values():
        food,work,gold,science = income(w,t)
        f["gold"] += gold
        f["science"] += science
        t["food"] += food
        if t["food"]>=12*t["pop"]:
            t["food"] -= 12*t["pop"]
            t["pop"] += 1
        k = t["build"]
        if k:
            t["work"] += work
            if t["work"]>=production_cost(c,k)[0]:
                if k in BUILDINGS:
                    t.setdefault("buildings",[]).append(k)
                    t.update(build=None,work=0)
                    continue
                for q in nearby(t["p"],1):
                    if any(u["p"]==q for u in w["units"].values()):
                        continue
                    if borders(w).get(q,(None,None))[1]!=c:
                        continue
                    spawn(w,c,q,k)
                    t.update(build=None,work=0)
                    break
    if c=="C" and w["round"]%4==0:
        f["science"]+=1
    k = f["goal"]
    if k and f["science"]>=TECH[k][0]:
        f["science"] -= TECH[k][0]
        f["goal"] = None
        f["tech"].append(k)
    if "Signal" in f["tech"] or len(w["civs"])==1:
        w["winner"] = c
        return
    order = sorted(w["civs"])
    w["active"] = order[(order.index(c)+1)%len(order)]
    if w["active"]==order[0]:
        if w["round"]>=60:
            w["winner"] = "Remis"
        else:
            w["round"] += 1

def apply(w,c,a):
    k = a["type"]
    f = w["civs"][c]
    if k=="END_TURN":
        finish(w,c)
    elif k=="RESEARCH":
        f["goal"] = a["tech"]
    elif k=="PRODUCE":
        w["cities"][a["city"]]["build"] = a["item"]
        f["gold"] -= production_cost(c,a["item"])[1]
    elif k=="DIPLOMACY":
        b,m = a["other"],a["mode"]
        link = pair(c,b)
        if m=="WAR":
            w["wars"].append(link)
            w["offers"] = [x for x in w["offers"] if pair(*x[:2])!=link]
        elif [b,c,m] in w["offers"]:
            w["offers"].remove([b,c,m])
            if m=="PEACE":
                w["wars"].remove(link)
            else:
                for side in (b,c):
                    w["civs"][side]["gold"] += 3
        else:
            w["offers"].append([c,b,m])
    else:
        u = w["units"][a["unit"]]
        u["used"] = True
        if k=="MOVE":
            u["p"] = a["to"]
        elif k=="FOUND_CITY":
            city(w,c,u["p"])
            del w["units"][a["unit"]]
        else:
            key,j = a["target"].split(":")
            v = w[key][j]
            v["hp"] -= UNITS[u["k"]][2]
            if v["hp"]<=0:
                if key=="units":
                    del w[key][j]
                else:
                    b = v["c"]
                    v.update(c=c,hp=6,build=None,work=0,buildings=[])
                    if not owned(w,b,"cities"):
                        del w["civs"][b]
                        w["units"] = {i:x for i,x in w["units"].items() if x["c"]!=b}
                        w["wars"] = [x for x in w["wars"] if b not in x]
                        w["offers"] = [x for x in w["offers"] if b not in x]

class ActionValidator:
    @staticmethod
    def run(world,c,actions,complete=True):
        if not actions or len(actions)>9 or (complete and actions[-1]!=END):
            raise ValueError("1–9 Aktionen, END_TURN zuletzt")
        w = deepcopy(world)
        talked = set()
        for n,a in enumerate(actions,1):
            if a not in legal(w,c) or (a==END and n!=len(actions)):
                raise ValueError(f"Aktion {n} {a!s} illegal. Prüfe Belegung, Gold, Reichweite und Verbrauch. Streiche sie."[:320])
            if a["type"]=="DIPLOMACY":
                if a["other"] in talked:
                    raise ValueError("Nur ein Kontakt je Nachbar pro Zug")
                talked.add(a["other"])
            for side in w["civs"]:
                w["civs"][side]["known"] = contacts(w,side)
            apply(w,c,a)
        return w
