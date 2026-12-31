from rules.maps import ALL_MAP_SIZES, MAP_SIZES
from rules.antike import (
    CIV_IDS, catalog, city_hp, tech_catalog, SPECIAL, BUILDINGS, BASIC_BUILDINGS,
    BUILDING_EFFECTS, UNIQUE_BUILDINGS, UNIT_EFFECTS, WONDERS, WONDER_EFFECTS,
)
from starlette.responses import FileResponse, Response
import asyncio
import json
import mimetypes
from typing import Any, TypedDict
import sqlite3
import uuid
from contextlib import closing
from copy import deepcopy
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from ai.ollama.client import decide as model_decide, local_turn, check, PROFILES, MODEL, diplomacy_chat, diplomacy_ready
from ai.state import StateSerializer, disease_chronicle
from engine import outcomes, contracts, culture, disease, mapgen, resources, naval
from engine.game import (
    new_hex, pair, ActionValidator, CIVILIAN_UNITS, borders, improvement_at, income, build_cost, tile_yields, terrain_features,
    ensure_diplomacy, register_diplomacy_contacts, diplomacy_pair_key, diplomacy_view,
    apply_diplomacy_chat_outcome, resolve_diplomacy_proposal, city_max_hp, unit_max_hp, normalize_naval_units,
    economy_summary, economy_advisor, execute_civic_management,
    execute_diplomacy_interaction, legal_admin,
)
from engine.strategy import apply_plan
from difficulty import DEFAULT_LEVEL, HARDEST_LEVEL, LEVELS
from rules.catalog import END, YIELDS, base_terrain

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
        db.execute("INSERT INTO frames VALUES(?,?,?,?,?)",(game,n,mode,json.dumps(w, allow_nan=False),json.dumps(event, allow_nan=False)))

def _normalize_world(world):
    ensure_diplomacy(world, legacy="diplomacy" not in world)
    world.setdefault("economy_events", {})
    for civ, faction in world.get("civs", {}).items():
        world["economy_events"].setdefault(civ, dict(trade=0, loot=0))
        tree = tech_catalog(civ, world)
        faction.setdefault("tech", [])
        if faction.setdefault("goal", None) not in tree:
            faction["goal"] = None
        if "research_queue" in faction:
            faction["research_queue"] = [k for k in faction["research_queue"] if k in tree]
        if faction.get("research_target") not in tree:
            faction.pop("research_target", None)
        faction.setdefault("economy_policy", "BALANCED")
        faction.setdefault("economy_policy_changed_round", 0)
        faction.setdefault("deficit_streak", 0)
        faction.setdefault("economy_notice", "")
    for unit in world.get("units", {}).values():
        unit.setdefault("fortified", False)
        unit["hp"] = min(unit_max_hp(unit), max(0, unit["hp"]))
    for town in world.get("cities", {}).values():
        town["hp"] = min(city_max_hp(world, town), max(0, town["hp"]))
    normalize_naval_units(world)
    # JSON object keys are strings. Tile indices inside the engine are integers for improvements.
    world["improvements"] = {int(p): imp for p, imp in world.get("improvements", {}).items()}
    if world.get("winner") and not world.get("outcome"):
        outcomes.record(world)
    return world


def load(game,n=-1):
    DB.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db:
        try:
            row = db.execute("SELECT n,mode,state,event FROM frames WHERE game=? AND (?=-1 OR n=?) ORDER BY n DESC LIMIT 1",(game,n,n)).fetchone()
        except sqlite3.OperationalError:
            row = None
    if not row:
        raise HTTPException(404,"Partie oder Zug fehlt")
    world = _normalize_world(json.loads(row[2]))
    event = json.loads(row[3])
    if row[1] == "human" and not world.get("outcome") and world.get("player", "A") not in world["civs"]:
        outcomes.record(world, event.get("actor"), event.get("round"))
    return row[0],row[1],world,event

def last_reason(game, c, upto=-1):
    if not DB.exists():
        return None
    with closing(sqlite3.connect(DB)) as db:
        try:
            rows = db.execute(
                "SELECT event FROM frames WHERE game=? AND (?=-1 OR n<=?) ORDER BY n DESC LIMIT 6",
                (game, upto, upto),
            ).fetchall()
        except sqlite3.OperationalError:
            return None
    for (raw,) in rows:
        ev = json.loads(raw)
        if ev.get("actor") == c and ev.get("reason"):
            return ev["reason"]
    return None

def council_data(w, viewer, snapshot):
    """UI only. Restrict local reports to the viewer's cities and visible terrain."""
    health = {}
    visible = {p for p, *_ in snapshot.get("tiles", ())}
    if disease.enabled(w):
        for key, town in w["cities"].items():
            if town["c"] != viewer:
                continue
            fields = []
            for p in sorted(visible.intersection(disease.local_tiles(w, town))):
                if w["tiles"][p] == disease.rules.SUMP:
                    fields.append([p, "Sumpf"])
                if p in w.get("delta", ()):
                    fields.append([p, "Delta"])
                if improvement_at(w, p) == disease.rules.PASTURE:
                    fields.append([p, "Weide"])
            health[key] = dict(hygiene=disease.hygiene(town), fields=fields,
                               buildings=[b for b in town["buildings"] if b in disease.BUILDINGS])
    visible_culture = {}
    if culture.enabled(w):
        for town in w["cities"].values():
            owner = town["c"]
            if town["p"] in visible and (owner == viewer or owner in snapshot.get("neighbors", ())):
                visible_culture[owner] = visible_culture.get(owner, 0) + town.get("culture", 0)
    return dict(health=health, strategic=list(resources.STRATEGIC), luxury=list(resources.LUXURY),
                civilians=sorted(CIVILIAN_UNITS), visibleCulture=visible_culture)


class Frame(TypedDict):
    map_size: str
    grid: dict
    game: str
    player: str | None
    n: int
    mode: str
    active: str
    round: int
    difficulty: str
    winner: str | None
    event: dict
    v: dict[str, Any]
    profiles: dict
    model: str
    tech: dict
    catalogs: dict
    special: dict
    buildings: dict
    basicBuildings: dict
    uniqueBuildings: dict
    buildingEffects: dict
    unitEffects: dict
    wonders: dict
    wonderEffects: dict
    wondersBuilt: dict
    victoryReason: str | None
    outcome: str | None
    victory_type: str | None
    defeat_reason: str | None
    winner_faction: str | None
    triggering_turn: int | None
    outcome_text: str | None
    victory_metrics: dict | None
    victory_progress: dict
    signal_victory: bool
    units: dict
    yields: dict
    mapConfig: dict[str, Any] | None


def view(game,n,mode,w,event) -> Frame:
    player = w.get("player","A")
    human = mode=="human"
    viewer = player if human else w["active"]
    v: dict[str, Any]
    observed_actions = event.get("actions", [])
    if human and event.get("actor")!=player:
        event = {k:event[k] for k in ("actor","source") if k in event}
    if human:
        v = StateSerializer.snapshot(w,player,last_reason=last_reason(game,player,n)) if player in w["civs"] else {}
    else:
        land = borders(w)
        cooldowns = {k: r - w["round"] for k, r in w.get("trades", {}).items() if r > w["round"]}
        diplomacy, diplomacy_queue = diplomacy_view(w, viewer)
        v = dict(tiles=[[p,base_terrain(t),land.get(p,(0,None))[1]] for p,t in enumerate(w["tiles"])],
                 cities={
                     k:dict(
                         t,
                         income=income(w,t),
                         maxHp=city_max_hp(w,t),
                         buildCost=build_cost(w, t["c"], t["build"]) if t["build"] else 0,
                     )
                     for k,t in w["cities"].items()
                 },
                 improvements=w.get("improvements", {}),
                 tileYields={p: tile_yields(w,p) for p in w.get("improvements", {})},
                 units=w["units"],civs=w["civs"],wars=w["wars"],offers=w["offers"],
                 tradeCooldowns=cooldowns,diplomacy=diplomacy,
                 diplomacyQueue=diplomacy_queue,
                 wondersBuilt=w.get("wonders_built", {}),
                 economySummary=economy_summary(w, viewer))
        v.update(terrain_features(w, range(len(w["tiles"]))))
        for p in v["ruins"]:
            v["tileYields"][p] = tile_yields(w, p)
        v.update(resources.view(w, viewer, range(len(w['tiles']))))
        if disease.enabled(w):
            # Beobachtersicht desselben Reichs, das gerade am Zug ist.
            v["diseaseChronicle"] = disease_chronicle(w, viewer)
        if culture.enabled(w):
            v["culture"] = culture.view(w, viewer)
            for town in v["cities"].values():
                town.update(culture.visual(w, town))
    modern = culture.enabled(w)
    extra = culture.BUILDINGS if modern else {}
    effects = culture.EFFECTS if modern else {}
    if disease.enabled(w):
        extra = {**disease.BUILDINGS, **extra}
        effects = {**disease.EFFECTS, **effects}
    # UI-only advisor rows; kept out of the AI prompt snapshot.
    if v:
        # Keep the five-field enemy tuples and stored replay frames unchanged.
        v["units"] = {
            key: dict(u, maxHp=unit_max_hp(u), **naval.unit_contract_fields(w, u))
            for key, u in v["units"].items()
        }
        v["navalBonuses"] = naval.CIV_NAVAL_BONUSES
        v["shipSpecs"] = naval.SHIP_SPECS
        v["visibleMaxHp"] = {}
        v["visibleCityStats"] = {}
        if human:
            from engine.game import attack_damage
            damage: dict[str, dict[str, int]] = {}
            for order in v.get("options", ()):
                if order["type"] == "ATTACK":
                    damage.setdefault(order["unit"], {})[order["target"]] = attack_damage(w, viewer, order)
            v["attackDamage"] = damage
        if human and event.get("actor") != player:
            # Expose only commands already observable in the player's sight.
            seen = set("units:" + uid for uid in v["units"])
            seen.update("cities:" + key for key in v["cities"])
            seen.update(ref for ref, *_ in v.get("visibleEnemies", ()))
            v["animationActions"] = [
                a for a in observed_actions if "units:" + str(a.get("unit")) in seen
                and (a["type"] == "BUILD" or (a["type"] == "ATTACK" and (
                    a.get("target") in seen or str(a.get("target")).startswith("units:" + player)
                )))
            ]
        for ref, *_ in v.get("visibleEnemies", ()):
            group, key = ref.split(":", 1)
            piece = w[group][key]
            if group == "cities":
                stats = {"pop": piece.get("pop")}
                if modern and stats["pop"] is not None:
                    stats["stage"] = culture.stage(piece)
                v["visibleCityStats"][ref] = stats
            if group == "units" and piece.get("cargo_ids"):
                # Only a warning, never passenger identities, types or slot counts.
                treaty = w.get("diplomacy", {}).get(diplomacy_pair_key(viewer, piece["c"]), {})
                if treaty.get("open_borders") and pair(viewer, piece["c"]) not in w["wars"]:
                    v.setdefault("alliedCargoWarnings", []).append(ref)
            v["visibleMaxHp"][ref] = city_max_hp(w, piece) if group == "cities" else unit_max_hp(piece)
        v["economyAdvisor"] = economy_advisor(w, viewer)
        if human:
            if w.get("network_version"):
                from engine.relations import relation
                v["relations"] = {other: relation(w, viewer, other) for other in v["neighbors"]}
            v["council"] = council_data(w, viewer, v)
            from engine.city_advisor import recommendations
            v["adminOptions"] = legal_admin(w, viewer) if not w.get("winner") and viewer in w.get("civs", {}) else []
            v["buildRecommendations"] = recommendations(w, viewer, v["adminOptions"])
            if modern:
                v["projectForecast"] = culture.forecasts(w, viewer, v["options"] or v["adminOptions"])
            if "supply" in v:
                v["tradeBalance"] = contracts.trade_balance(w, viewer)
    catalogs = {c: dict(units=catalog(c), tech=tech_catalog(c, w)) for c in SPECIAL}
    return Frame(signal_victory=w.get("signal_victory", True) is True,
                 victory_progress=outcomes.progress(w), **outcomes.report(w), map_size=w.get("map_size", "medium"), grid=w.get("grid",dict(width=9,height=9,layout="square")),
                game=game,player=player,n=n,mode=mode,active=w["active"],round=w["round"],
                difficulty=w.get("difficulty") or w.get("difficulty_snapshot",{}).get("level",HARDEST_LEVEL),
                winner="Ausgeschieden" if human and player not in w["civs"] else w["winner"],
                event=event,v=v,profiles={k: p for k, p in PROFILES.items() if k != "E" or k in w["civs"] or k == player},model=MODEL,tech=tech_catalog(viewer, w),
                catalogs=catalogs,special=SPECIAL,buildings=BUILDINGS | extra,
                basicBuildings=BASIC_BUILDINGS | extra,uniqueBuildings=UNIQUE_BUILDINGS,
                buildingEffects=BUILDING_EFFECTS | effects,unitEffects=UNIT_EFFECTS,
                wonders=WONDERS | (culture.WONDERS if modern else {}),
                wonderEffects=WONDER_EFFECTS | (culture.WONDER_EFFECTS if modern else {}),
                wondersBuilt={
                    wname: {
                        **winfo,
                        "cityName": w["cities"].get(str(winfo.get("city")), {}).get("name") or "",
                    }
                    for wname, winfo in (v.get("wondersBuilt") or {}).items()
                },
                victoryReason=w.get("victory_reason"), units=catalog(viewer),yields=YIELDS,
                mapConfig=w.get("map_config"))

@app.get("/api/map/preview")
def api_map_preview_get(
    map_type: str = "inland_sea",
    size: str = "medium",
    water: str = "normal",
    climate: str = "temperate",
    age: str = "normal",
    resources: str = "balanced",
    seed: int = 19,
    player: str = "A",
    include_maya: bool = False,
):
    player = "E" if player == "maya" else player
    if player not in CIV_IDS:
        raise HTTPException(400, f"Unbekanntes Reich: {player!r}. Erlaubt: {', '.join(CIV_IDS)}.")
    try:
        return mapgen.preview_map(
            {
                "map_type": map_type,
                "size": size,
                "water": water,
                "climate": climate,
                "age": age,
                "resources": resources,
                "seed": seed,
            },
            player=player, include_maya=include_maya,
        )
    except ValueError as error:
        raise HTTPException(400, str(error)) from error


@app.post("/api/map/preview")
async def api_map_preview_post(request: Request, include_maya: bool = False):
    try:
        body = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(400, "Ungültiger JSON-Request") from error
    if body is None:
        body = {}
    if not isinstance(body, dict):
        raise HTTPException(400, "Request muss ein JSON-Objekt sein")
    raw_cfg = body.get("map_config", body)
    player = body.get("player", "A")
    player = "E" if player == "maya" else player
    include_maya = body.get("include_maya", include_maya)
    if not isinstance(include_maya, bool):
        raise HTTPException(400, "include_maya muss ein Wahrheitswert sein.")
    if player not in CIV_IDS:
        raise HTTPException(400, f"Unbekanntes Reich: {player!r}. Erlaubt: {', '.join(CIV_IDS)}.")
    try:
        return mapgen.preview_map(raw_cfg, player=player, include_maya=include_maya)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error


@app.post("/new")
async def create(request: Request, mode:str="human",seed:int=19,player:str="A",difficulty:str=HARDEST_LEVEL, culture_victory:bool=False, disease:bool=False,
                 map_size:str="medium", max_rounds:int|None=None, include_maya:bool=False, signal_victory:bool=True):
    player = "E" if player == "maya" else player
    raw_map_config = None
    try:
        body_bytes = await request.body()
        if body_bytes and body_bytes.strip():
            payload = json.loads(body_bytes)
            if isinstance(payload, dict) and payload.get("map_config") is not None:
                raw_map_config = payload["map_config"]
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(400, "Ungültiger JSON-Request") from error

    if raw_map_config is not None:
        try:
            normalized_cfg = mapgen.normalize_map_config(raw_map_config, seed=seed, size=map_size)
        except ValueError as error:
            raise HTTPException(400, str(error)) from error
        map_size = normalized_cfg["size"]
        seed = normalized_cfg["seed"]
    else:
        normalized_cfg = None

    if include_maya and map_size == "tiny" and player != "E":
        raise HTTPException(400, "Für ein zusätzliches Maya-Reich wird mindestens Klein benötigt.")
    if map_size not in ALL_MAP_SIZES:
        raise HTTPException(400, f"Unbekannte Kartengröße. Erlaubt sind {', '.join(ALL_MAP_SIZES)}.")
    if player not in CIV_IDS:
        raise HTTPException(400, f"Unbekanntes Reich: {player!r}. Erlaubt: {', '.join(CIV_IDS)}.")
    if mode not in ("human","arena"):
        raise HTTPException(400, f"Unbekannter Modus: {mode!r}. Erlaubt: human, arena.")
    if difficulty not in LEVELS:
        raise HTTPException(400, f"Unbekannter Schwierigkeitsgrad: {difficulty!r}. Erlaubt: {', '.join(LEVELS)}.")
    if max_rounds is not None and max_rounds < 1:
        raise HTTPException(400, "max_rounds muss mindestens 1 sein.")
    game = uuid.uuid4().hex
    w = new_hex(seed,difficulty=difficulty, culture=True, culture_victory=culture_victory, signal_victory=signal_victory,
                disease=disease, map_size=map_size, human_player=player if mode=="human" else None,
                max_rounds=max_rounds, network=True, map_config=normalized_cfg, include_maya=include_maya or player=="E")
    w["player"]=player
    for side in sorted(w["civs"]):
        register_diplomacy_contacts(w, side)
    save(game,0,mode,w,{})
    return view(game,0,mode,w,{})

@app.get("/frame")
def frame(game:str,n:int=-1):
    return view(game,*load(game,n))

@app.post("/api/diplomacy/ready")
async def diplomacy_ready_endpoint(game: str, other_civ: str):
    _, mode, world, _ = load(game)
    if mode != "human" or other_civ not in world["civs"] or other_civ == world.get("player", "A"):
        raise HTTPException(404, "Dieser Herrscher ist nicht verfügbar")
    return await diplomacy_ready(world.get("civ_models", {}).get(other_civ, MODEL))


@app.post("/api/diplomacy/chat")
async def diplomacy_chat_endpoint(request:Request):
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(422, "Ungültiger JSON-Request") from error
    if not isinstance(payload, dict):
        raise HTTPException(422, "Request muss ein JSON-Objekt sein")
    game = payload.get("game")
    other = payload.get("other_civ")
    message = payload.get("message")
    history = payload.get("history", [])
    if (not isinstance(game, str) or not game
            or not isinstance(other, str) or not isinstance(message, str)
            or not message.strip() or len(message) > 800):
        raise HTTPException(422, "game, other_civ und eine Nachricht (maximal 800 Zeichen) sind erforderlich")
    if not isinstance(history, list):
        raise HTTPException(422, "history muss eine Nachrichtenliste sein")
    safe_history = []
    for entry in history[-4:]:
        if (not isinstance(entry, dict) or entry.get("role") not in ("user", "assistant")
                or not isinstance(entry.get("content"), str)):
            raise HTTPException(422, "history enthält eine ungültige Nachricht")
        safe_history.append({"role": entry["role"], "content": entry["content"][:200]})
    idx, mode, world, _ = load(game)
    player = world.get("player", "A")
    if mode != "human" or player not in world.get("civs", {}):
        raise HTTPException(403, "Diplomatiegespräche sind nur in einer aktiven Spielerpartie verfügbar")
    if other == player or other not in world.get("civs", {}):
        raise HTTPException(404, "Dieser Herrscher ist nicht verfügbar")
    ensure_diplomacy(world)
    result = await diplomacy_chat(
        world, player, other, message.strip(), safe_history,
        model_name=world.get("civ_models", {}).get(other, MODEL),
    )
    delta = result.get("relation_delta", 0)
    triggered = result.get("triggered_action")
    applied_action = None
    state_view = None
    first_contact = not world["diplomacy"][diplomacy_pair_key(player, other)]["met"]
    if not world.get("winner") and (first_contact or delta != 0 or triggered in (
            "DECLARE_WAR", "MAKE_PEACE", "OFFER_TRADE", "DEMAND_TRIBUTE")):
        async with lock:
            idx, mode, latest, _ = load(game)
            if not latest.get("winner") and player in latest.get("civs", {}) and other in latest.get("civs", {}):
                leader_label = PROFILES[other].get("leader", PROFILES[other]["name"])
                summary = (
                    f"Kriegserklärung im Gespräch durch {leader_label} ({PROFILES[other]['name']})."
                    if triggered == "DECLARE_WAR"
                    else f"Gespräch mit {leader_label} ({PROFILES[other]['name']}, Relation {delta:+d})."
                )
                next_world, applied_action = apply_diplomacy_chat_outcome(
                    latest, player, other, delta, triggered, summary=summary
                )
                event = dict(
                    source="Diplomatie-Chat",
                    actor=other,
                    round=latest["round"],
                    reason=summary,
                    actions=[],
                    diplomacy_chat=dict(
                        player=player,
                        other=other,
                        relation_delta=delta,
                        triggered_action=triggered,
                        summary=summary,
                    ),
                )
                save(game, idx + 1, mode, next_world, event)
                state_view = view(game, idx + 1, mode, next_world, event)
    return {**result, "applied_action": applied_action, "state": state_view}


@app.post("/api/diplomacy/action")
async def diplomacy_action_endpoint(request:Request):
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(422, "Ungültiger JSON-Request") from error
    if not isinstance(payload, dict):
        raise HTTPException(422, "Request muss ein JSON-Objekt sein")
    game = payload.get("game")
    other = payload.get("other_civ")
    action = payload.get("action")
    if (not isinstance(game, str) or not game
            or not isinstance(other, str)
            or not isinstance(action, str)):
        raise HTTPException(422, "game, other_civ und action sind erforderlich")
    async with lock:
        idx, mode, world, _ = load(game)
        player = world.get("player", "A")
        if mode != "human" or player not in world.get("civs", {}):
            raise HTTPException(403, "Diplomatieaktionen sind nur in einer aktiven Spielerpartie verfügbar")
        if other == player or other not in world.get("civs", {}):
            raise HTTPException(404, "Dieser Herrscher ist nicht verfügbar")
        if world.get("winner"):
            raise HTTPException(409, "Partie ist bereits beendet")
        try:
            next_world, info = execute_diplomacy_interaction(
                world, player, other, action
            )
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        event = dict(
            source="Diplomatie",
            actor=player,
            round=world["round"],
            reason=info["reply"],
            actions=[],
            diplomacy_direct=dict(player=player, other=other, action=action),
        )
        save(game, idx + 1, mode, next_world, event)
        return dict(
            **info,
            state=view(game, idx + 1, mode, next_world, event),
        )


@app.post("/api/diplomacy/respond")
async def diplomacy_respond_endpoint(request:Request):
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(422, "Ungültiger JSON-Request") from error
    if not isinstance(payload, dict):
        raise HTTPException(422, "Request muss ein JSON-Objekt sein")
    game = payload.get("game")
    other = payload.get("other_civ")
    action = payload.get("action")
    accept = payload.get("accept")
    if (not isinstance(game, str) or not game
            or not isinstance(other, str)
            or action not in ("DEMAND_TRIBUTE", "OFFER_TRADE", "MAKE_PEACE")
            or not isinstance(accept, bool)):
        raise HTTPException(422, "game, other_civ, action und accept (bool) sind erforderlich")
    async with lock:
        idx, mode, world, _ = load(game)
        player = world.get("player", "A")
        if mode != "human" or player not in world.get("civs", {}):
            raise HTTPException(403, "Diplomatieaktionen sind nur in einer aktiven Spielerpartie verfügbar")
        if other == player or other not in world.get("civs", {}):
            raise HTTPException(404, "Dieser Herrscher ist nicht verfügbar")
        if world.get("winner"):
            raise HTTPException(409, "Partie ist bereits beendet")
        try:
            next_world, outcome, reply = resolve_diplomacy_proposal(
                world, player, other, action, accept
            )
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        event = dict(
            source="Diplomatie-Chat",
            actor=player if accept else other,
            round=world["round"],
            reason=reply,
            actions=[],
            diplomacy_proposal=dict(
                player=player, other=other, action=action, accept=accept
            ),
        )
        save(game, idx + 1, mode, next_world, event)
        return dict(
            reply=reply,
            outcome=outcome,
            triggered_action="DECLARE_WAR" if outcome == "DECLARE_WAR" else None,
            state=view(game, idx + 1, mode, next_world, event),
        )

def _only_admin_frames_between(game, start_exclusive, end_inclusive):
    if end_inclusive <= start_exclusive or not DB.exists():
        return False
    with closing(sqlite3.connect(DB)) as db:
        rows = db.execute(
            "SELECT event FROM frames WHERE game=? AND n>? AND n<=? ORDER BY n ASC",
            (game, start_exclusive, end_inclusive),
        ).fetchall()
    if len(rows) != end_inclusive - start_exclusive:
        return False
    return all("admin_actions" in json.loads(raw) for (raw,) in rows)


@app.post("/api/manage")
async def manage_endpoint(request:Request):
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(422, "Ungültiger JSON-Request") from error
    if not isinstance(payload, dict):
        raise HTTPException(422, "Request muss ein JSON-Objekt sein")
    game = payload.get("game")
    actions = payload.get("actions")
    if not isinstance(game, str) or not game or not isinstance(actions, list):
        raise HTTPException(422, "game und actions (Liste) sind erforderlich")
    # Normalize at the API boundary so validation and replay share the same orders.
    aliases = {"SET_PRODUCTION": "PRODUCE", "SET_RESEARCH": "RESEARCH"}
    for order in actions:
        if not isinstance(order, dict) or not isinstance(order.get("type"), str):
            raise HTTPException(422, "Verwaltungsbefehl mit Typ erforderlich")
        order["type"] = aliases.get(order["type"], order["type"])
    async with lock:
        idx, mode, world, _ = load(game)
        player = world.get("player", "A")
        if mode != "human" or player not in world.get("civs", {}):
            raise HTTPException(403, "Reichsverwaltung ist nur in einer aktiven Spielerpartie verfügbar")
        if world.get("winner"):
            raise HTTPException(409, "Partie ist bereits beendet")
        try:
            next_world = execute_civic_management(world, player, actions)
        except ValueError as error:
            raise HTTPException(422, str(error)) from error
        event = dict(
            source="Verwaltung",
            actor=player,
            round=world["round"],
            reason="Reichsverwaltung aktualisiert",
            actions=[],
            admin_actions=dict(player=player, actions=actions),
        )
        save(game, idx + 1, mode, next_world, event)
        return view(game, idx + 1, mode, next_world, event)


async def decide(world, client=None, model_name=None):
    player = world.get("player", "A")
    if client is None and world.get("civ_rules", {}).get(player, {}).get("scope") == "player":
        return await asyncio.to_thread(local_turn, world)
    return await model_decide(world, client=client, model_name=model_name)


@app.post("/step")
async def step(game:str,n:int,actions:list[dict],preview:bool=False):
    ai_world = None
    ai_actor = None
    ai_model = MODEL
    base_idx = n
    base_mode = "human"
    async with lock:
        idx,mode,w,_ = load(game)
        if w["winner"] or (mode=="human" and w.get("player","A") not in w["civs"]):
            raise HTTPException(409,"Partie beendet oder veralteter Zug")
        c = w["active"]
        if idx != n:
            admin_interleaved = (
                idx > n
                and mode == "human"
                and (
                    (not actions and not preview and c != w.get("player", "A"))
                    or (preview and c == w.get("player", "A"))
                )
                and _only_admin_frames_between(game, n, idx)
            )
            if not admin_interleaved:
                raise HTTPException(409,"Partie beendet oder veralteter Zug")
        event: dict[str, Any]
        if mode=="human" and c==w.get("player","A"):
            plan = dict(reason="Manuelle Befehle",actions=actions+[END])
            try:
                check(plan)
                if preview:
                    temp = ActionValidator.run(w,c,actions,False) if actions else w
                    return view(game,idx,mode,temp,{})
                result = ActionValidator.run(w,c,plan["actions"])
            except ValueError as e:
                raise HTTPException(422,str(e)) from e
            event = dict(source="Mensch",**plan)
            event.update(actor=c,round=w["round"])
            notice = result.get("civs", {}).get(c, {}).get("economy_notice")
            if notice:
                event["economyNotice"] = notice
                event["reason"] = " · ".join(filter(None, (event.get("reason"), notice)))
            save(game,idx+1,mode,result,event)
            return view(game,idx+1,mode,result,event)
        if actions or preview:
            raise HTTPException(400)
        ai_world = w  # load() returned a private snapshot, never shared with management requests.
        ai_actor = c
        ai_model = w.get("civ_models", {}).get(c, MODEL)
        base_idx = idx
        base_mode = mode

    # Run AI thinking outside the DB lock so /api/manage stays instant during AI turns.
    result, event = await decide(ai_world, model_name=ai_model)

    # Merge any civic management frames committed while the AI turn was running.
    replan_world = None
    async with lock:
        latest_idx, latest_mode, latest_w, _ = load(game)
        if latest_w["winner"] or latest_w["active"] != ai_actor:
            raise HTTPException(409, "Partie beendet oder veralteter Zug")
        if latest_idx == base_idx:
            idx, mode, w = base_idx, base_mode, latest_w
        elif latest_idx > base_idx and _only_admin_frames_between(game, base_idx, latest_idx):
            try:
                if "strategy" in event:
                    result = apply_plan(latest_w, ai_actor, event["strategy"], event["actions"])
                else:
                    result = ActionValidator.run(latest_w, ai_actor, event["actions"])
                idx, mode, w = latest_idx, latest_mode, latest_w
            except ValueError:
                replan_world = latest_w
                idx, mode, w = latest_idx, latest_mode, latest_w
        else:
            raise HTTPException(409, "Partie beendet oder veralteter Zug")
        if replan_world is None:
            event.update(actor=ai_actor, round=w["round"])
            notice = result.get("civs", {}).get(ai_actor, {}).get("economy_notice")
            if notice:
                event["economyNotice"] = notice
                event["reason"] = " · ".join(filter(None, (event.get("reason"), notice)))
            save(game, idx + 1, mode, result, event)
            return view(game, idx + 1, mode, result, event)

    # Rare fallback if interleaved civic changes invalidated the AI's drafted action.
    result, event = await decide(replan_world, model_name=ai_model)
    async with lock:
        latest_idx, latest_mode, latest_w, _ = load(game)
        if latest_w["winner"] or latest_w["active"] != ai_actor:
            raise HTTPException(409, "Partie beendet oder veralteter Zug")
        if latest_idx > idx and _only_admin_frames_between(game, idx, latest_idx):
            if "strategy" in event:
                result = apply_plan(latest_w, ai_actor, event["strategy"], event["actions"])
            else:
                result = ActionValidator.run(latest_w, ai_actor, event["actions"])
            idx, mode, w = latest_idx, latest_mode, latest_w
        elif latest_idx != idx:
            raise HTTPException(409, "Partie beendet oder veralteter Zug")
        event.update(actor=ai_actor, round=w["round"])
        notice = result.get("civs", {}).get(ai_actor, {}).get("economy_notice")
        if notice:
            event["economyNotice"] = notice
            event["reason"] = " · ".join(filter(None, (event.get("reason"), notice)))
        save(game, idx + 1, mode, result, event)
        return view(game, idx + 1, mode, result, event)

@app.get("/api/history")
def api_history(game: str):
    if not game or not DB.exists():
        raise HTTPException(404, "Partie fehlt")
    with closing(sqlite3.connect(DB)) as db:
        try:
            rows = db.execute(
                "SELECT n, state FROM frames WHERE game=? ORDER BY n ASC",
                (game,),
            ).fetchall()
        except sqlite3.OperationalError:
            rows = []
    if not rows:
        raise HTTPException(404, "Partie fehlt")
    parsed = [(n, _normalize_world(json.loads(raw))) for n, raw in rows]
    picked_indices: list[int] = [0]
    last_by_round: dict[int, int] = {}
    for idx, (_, w) in enumerate(parsed):
        last_by_round[int(w.get("round", 1))] = idx
    for r in sorted(last_by_round):
        pos = last_by_round[r]
        if pos not in picked_indices:
            picked_indices.append(pos)
    final_pos = len(parsed) - 1
    if final_pos not in picked_indices:
        picked_indices.append(final_pos)
    picked_indices.sort()

    timeline = []
    for pos in picked_indices:
        n, w = parsed[pos]
        land = borders(w)
        owners = [land.get(p, (0, None))[1] for p in range(len(w.get("tiles", ())))]
        civ_stats: dict[str, dict[str, int]] = {}
        wonders_built = w.get("wonders_built") or {}
        for cid, faction in sorted(w.get("civs", {}).items()):
            own_cities = [t for t in w.get("cities", {}).values() if t.get("c") == cid]
            pop = sum(int(t.get("pop", 1)) for t in own_cities)
            culture_total = sum(int(t.get("culture", 0)) for t in own_cities)
            tech_count = len(faction.get("tech", ()))
            science_total = tech_count * 10 + int(faction.get("science", 0) or 0)
            territory = sum(1 for owner in owners if owner == cid)
            wonder_count = sum(1 for info in wonders_built.values() if info.get("civ") == cid)
            unit_hp = sum(int(u.get("hp", 0)) for u in w.get("units", {}).values() if u.get("c") == cid)
            power = unit_hp + pop * 3 + tech_count * 5 + territory + wonder_count * 15
            civ_stats[cid] = dict(
                pop=pop,
                cities=len(own_cities),
                territory=territory,
                power=power,
                culture=culture_total,
                science=science_total,
                gold=int(faction.get("gold", 0) or 0),
                wonders=wonder_count,
            )
        cities_summary = [
            dict(p=int(t["p"]), c=t["c"], name=t.get("name") or "", pop=int(t.get("pop", 1)))
            for t in w.get("cities", {}).values()
        ]
        timeline.append(
            dict(
                round=int(w.get("round", 1)),
                n=n,
                civs=civ_stats,
                owners=owners,
                cities=cities_summary,
            )
        )

    latest = parsed[-1][1]
    return dict(
        game=game,
        grid=latest.get("grid", dict(width=9, height=9, layout="square")),
        tiles=[base_terrain(t) for t in latest.get("tiles", ())],
        profiles=PROFILES,
        player=latest.get("player", "A"),
        **outcomes.report(latest),
        winner=latest.get("winner"),
        signal_victory=latest.get("signal_victory", True) is True,
        victoryReason=latest.get("victory_reason"),
        finalRound=int(latest.get("round", 1)),
        timeline=timeline,
    )


@app.post("/api/continue")
async def api_continue(request: Request):
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(422, "Ungültiger JSON-Request") from error
    game = payload.get("game") if isinstance(payload, dict) else None
    if not isinstance(game, str) or not game:
        raise HTTPException(422, "game ist erforderlich")
    async with lock:
        idx, mode, world, _ = load(game)
        player = world.get("player", "A")
        if mode == "human" and player not in world["civs"]:
            raise HTTPException(422, "Ohne eigene Stadt ist Weiterspielen nicht möglich.")
        outcomes.resume(world)
        event = dict(
            actor=player,
            source="Weiterspielen",
            round=world.get("round", 1),
            reason="Endlosspiel fortgesetzt",
            actions=[],
            continue_sandbox=True,
        )
        save(game, idx + 1, mode, world, event)
        return view(game, idx + 1, mode, world, event)


@app.get("/api/save/export")
def api_save_export(game: str):
    if not game:
        raise HTTPException(400, "game ist erforderlich")
    idx, mode, world, event = load(game)
    player = world.get("player", "A")
    own_cities = [t for t in world.get("cities", {}).values() if t.get("c") == player]
    profile = PROFILES.get(player, {})
    difficulty = world.get("difficulty") or world.get("difficulty_snapshot", {}).get("level", HARDEST_LEVEL)
    return dict(
        format="meridian-antike-save-v1",
        game=game,
        n=idx,
        mode=mode,
        round=int(world.get("round", 1)),
        player=player,
        difficulty=difficulty,
        map_size=world.get("map_size", "medium"),
        summary=dict(
            cities=len(own_cities),
            pop=sum(int(t.get("pop", 1)) for t in own_cities),
            gold=int(world.get("civs", {}).get(player, {}).get("gold", 0) or 0),
            leader=profile.get("leader") or profile.get("name") or player,
            realm=profile.get("name") or player,
        ),
        world=world,
        event=event,
    )


def _valid_cargo(world):
    """Old saves have no manifest. New manifests and passenger references must agree."""
    units = world["units"]
    if not isinstance(units, dict) or not all(isinstance(u, dict) for u in units.values()):
        return False
    manifest = {}
    for ship_id, ship in units.items():
        cargo = ship.get("cargo_ids", [])
        if not isinstance(cargo, list):
            return False
        for uid in cargo:
            if not isinstance(uid, str) or uid not in units or uid in manifest:
                return False
            passenger = units[uid]
            if (not naval.unit_slot_cost(passenger.get("k")) or passenger.get("c") != ship.get("c")
                    or passenger.get("p") != ship.get("p")):
                return False
            manifest[uid] = ship_id
        if cargo and naval.ship_cargo_used(world, ship) > naval.ship_capacity(world, ship["c"], ship.get("k")):
            return False
    return all(unit.get("loaded_in") == manifest.get(uid) for uid, unit in units.items())


@app.post("/api/save/import")
async def api_save_import(request: Request):
    try:
        payload = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise HTTPException(422, "Ungültige JSON-Datei") from error
    if not isinstance(payload, dict) or payload.get("format") != "meridian-antike-save-v1":
        raise HTTPException(422, "Unbekanntes Spielstand-Format (erwartet: meridian-antike-save-v1)")
    raw_world = payload.get("world")
    if not isinstance(raw_world, dict):
        raise HTTPException(422, "Spielstand enthält keine gültigen Weltdaten")
    required = ("tiles", "civs", "cities", "units", "round", "active")
    missing = [k for k in required if k not in raw_world]
    if missing:
        raise HTTPException(422, f"Spielstand unvollständig (fehlend: {', '.join(missing)})")
    if not isinstance(raw_world.get("tiles"), list) or not isinstance(raw_world.get("civs"), dict):
        raise HTTPException(422, "Spielstand-Struktur ist beschädigt")
    if raw_world.get("active") not in raw_world["civs"]:
        raise HTTPException(422, "Aktive Fraktion im Spielstand ist ungültig")
    if not _valid_cargo(raw_world):
        raise HTTPException(422, "Frachtliste, Schiffsposition oder Ladekapazität ist ungültig")
    world = _normalize_world(deepcopy(raw_world))
    mode = payload.get("mode") if payload.get("mode") in ("human", "arena") else "human"
    event = payload.get("event") if isinstance(payload.get("event"), dict) else {}
    new_game = uuid.uuid4().hex
    async with lock:
        save(new_game, 0, mode, world, event)
    return view(new_game, 0, mode, world, event)


@app.get("/favicon.ico", include_in_schema=False)
async def favicon():
    return FileResponse(ROOT / "ui" / "favicon.ico", media_type="image/x-icon")

# Windows and Python 3.11 may lack a system mapping for WebP.
mimetypes.add_type("image/webp", ".webp")


class GameAssets(StaticFiles):
    """Resolve the three Maya hulls without failed browser probes on case-sensitive hosts."""
    hulls = {"maya-barke": "aegypten-nil-bote.webp", "maya-galeere": "trireme.webp",
             "maya-transportschiff": "trireme.webp"}

    def lookup_path(self, path):
        original = super().lookup_path(path)
        if original[1] is not None:
            return original
        requested = Path(path)
        stem = requested.stem.casefold()
        if stem == "maya-transportschifff":
            stem = "maya-transportschiff"
        if (requested.parent != Path("images") or stem not in self.hulls
                or requested.suffix.casefold() not in (".webp", ".png")):
            return original
        names = [stem]
        if stem == "maya-transportschiff":
            names.append(stem + "f")
        for root in self.all_directories:
            files = {f.name.casefold(): f.name for f in sorted((Path(root) / "images").iterdir()) if f.is_file()}
            for name in names:
                for ext in (".webp", ".png"):
                    if name + ext in files:
                        return super().lookup_path("images/" + files[name + ext])
        return super().lookup_path("images/" + self.hulls[stem])


app.mount("/assets", GameAssets(directory=ROOT/"assets"), name="assets")
app.mount("/",StaticFiles(directory=ROOT/"ui",html=True))
