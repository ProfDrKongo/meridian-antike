from rules.antike import catalog, tech_catalog, SPECIAL, BUILDINGS
from starlette.responses import Response
import asyncio
import json
import sqlite3
import uuid
from contextlib import closing
from pathlib import Path
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from ai.ollama.client import decide, check, PROFILES, MODEL
from ai.state import StateSerializer
from engine.game import new_hex, ActionValidator, borders, income
from rules.catalog import END, YIELDS

ROOT = Path(__file__).parent
DB = ROOT/"saves/antike.db"
app = FastAPI(docs_url=None,redoc_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["127.0.0.1","localhost","testserver"])
lock = asyncio.Lock()

@app.middleware("http")
async def local(request:Request,call_next):
    if request.method=="POST" and request.headers.get("x-meridian")!="1":
        return Response(status_code=403)
    return await call_next(request)

def save(game,n,mode,w,event):
    DB.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db,db:
        db.execute("CREATE TABLE IF NOT EXISTS frames(game TEXT,n INT,mode TEXT,state TEXT,event TEXT,PRIMARY KEY(game,n))")
        db.execute("INSERT INTO frames VALUES(?,?,?,?,?)",(game,n,mode,json.dumps(w),json.dumps(event)))

def load(game,n=-1):
    DB.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db:
        try:
            row = db.execute("SELECT n,mode,state,event FROM frames WHERE game=? AND (?=-1 OR n=?) ORDER BY n DESC LIMIT 1",(game,n,n)).fetchone()
        except sqlite3.OperationalError:
            row = None
    if not row:
        raise HTTPException(404,"Partie oder Zug fehlt")
    return row[0],row[1],json.loads(row[2]),json.loads(row[3])

def view(game,n,mode,w,event):
    player = w.get("player","A")
    human = mode=="human"
    if human and event.get("actor")!=player:
        event = {k:event[k] for k in ("actor","source") if k in event}
    if human:
        v = StateSerializer.snapshot(w,player) if player in w["civs"] else {}
    else:
        land = borders(w)
        v = dict(tiles=[[p,t,land.get(p,(0,None))[1]] for p,t in enumerate(w["tiles"])],
                 cities={k:dict(t,income=income(w,t)) for k,t in w["cities"].items()},
                 units=w["units"],civs=w["civs"],wars=w["wars"],offers=w["offers"])
    viewer = player if human else w["active"]
    catalogs = {c: dict(units=catalog(c), tech=tech_catalog(c)) for c in SPECIAL}
    return dict(grid=w.get("grid",dict(width=9,height=9,layout="square")),
                game=game,player=player,n=n,mode=mode,active=w["active"],round=w["round"],
                winner="Ausgeschieden" if human and player not in w["civs"] else w["winner"],
                event=event,v=v,profiles=PROFILES,model=MODEL,tech=tech_catalog(viewer),
                catalogs=catalogs,special=SPECIAL,buildings=BUILDINGS,units=catalog(viewer),yields=YIELDS)

@app.post("/new")
async def create(mode:str="human",seed:int=19,player:str="A"):
    if player not in ("A","B","C") or mode not in ("human","arena"):
        raise HTTPException(400)
    game = uuid.uuid4().hex
    w = new_hex(seed)
    w["player"]=player
    save(game,0,mode,w,{})
    return view(game,0,mode,w,{})

@app.get("/frame")
def frame(game:str,n:int=-1):
    return view(game,*load(game,n))

@app.post("/step")
async def step(game:str,n:int,actions:list[dict],preview:bool=False):
    if lock.locked():
        raise HTTPException(409,"Server bearbeitet einen Zug")
    async with lock:
        idx,mode,w,_ = load(game)
        if idx!=n or w["winner"] or (mode=="human" and w.get("player","A") not in w["civs"]):
            raise HTTPException(409,"Partie beendet oder veralteter Zug")
        c = w["active"]
        if mode=="human" and c==w.get("player","A"):
            plan = dict(reason="Manuelle Befehle",actions=actions+[END])
            try:
                check(plan)
                if preview:
                    temp = ActionValidator.run(w,c,actions,False) if actions else w
                    return view(game,n,mode,temp,{})
                result = ActionValidator.run(w,c,plan["actions"])
            except ValueError as e:
                raise HTTPException(422,str(e)) from e
            event = dict(source="Mensch",**plan)
        else:
            if actions or preview:
                raise HTTPException(400)
            async with httpx.AsyncClient(timeout=None,trust_env=False) as client:
                result,event = await decide(w,client)
        event.update(actor=c,round=w["round"])
        save(game,n+1,mode,result,event)
        return view(game,n+1,mode,result,event)

app.mount("/",StaticFiles(directory=ROOT/"ui",html=True))
