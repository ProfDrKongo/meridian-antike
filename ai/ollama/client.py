import asyncio
import json
import os
import time
from pathlib import Path
import httpx
from jsonschema import Draft202012Validator, ValidationError
from ai.state import StateSerializer
from engine.game import ActionValidator
from rules.catalog import END, YIELDS
from rules.antike import BUILDINGS, SPECIAL, tech_catalog

ROOT = Path(__file__).parent
SCHEMA = json.loads((ROOT/"turn.schema.json").read_text(encoding="utf-8"))
GUARD = Draft202012Validator(SCHEMA)
PROFILES = json.loads((ROOT.parent.parent/"rules/personas.json").read_text(encoding="utf-8"))
SYSTEM = (ROOT/"system.txt").read_text(encoding="utf-8")
MODEL = os.getenv("MODEL","qwen2.5:7b")
LIMIT = asyncio.Semaphore(max(1,min(3,int(os.getenv("CONCURRENCY","1")))))
TIMEOUT = max(1,min(180,float(os.getenv("TIMEOUT","45"))))

def compact(data):
    return json.dumps(data,ensure_ascii=False,separators=(",",":"))

def check(plan):
    err = next(GUARD.iter_errors(plan),None)
    if err:
        raise ValueError(f"{err.json_path}: {err.message[:200]}")
    if not plan["reason"].strip():
        raise ValueError("Kurze Begründung fehlt")

OUTPUT = (
    'Nur JSON mit reason und actions. Kopiere 1–3 kompatible Aktionen aus options. '
    'Höchstens 8 Aktionen, danach genau einmal {"type":"END_TURN"}. Keine weiteren Felder.',
    'Nur JSON mit reason und option. Wähle genau eine Nummer vor dem | aus options. '
    'option ist eine ganze Zahl. Python beendet danach den Zug.',
)


def snapshots(view):
    """Apply the same action window to both requests, including retry overhead."""
    def numbered(options):
        return [f"{i} | {compact(a)}" for i, a in enumerate(options)]

    options = view["options"]
    if len(compact(dict(view, options=numbered(options))).encode()) > 12000:
        rest = options[1:]
        offset = (view["round"] * 31) % max(1, len(rest))
        rest = rest[offset:] + rest[:offset]
        lo, hi = 0, len(rest)
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if len(compact(dict(view, options=numbered([END] + rest[:mid]))).encode()) <= 12000:
                lo = mid
            else:
                hi = mid - 1
        options = [END] + rest[:lo]
    return (options, compact(dict(view, options=options)),
            compact(dict(view, options=numbered(options))))


async def decide(w,client,timeout=TIMEOUT):
    c = w["active"]
    special = SPECIAL[c]
    building = special["building"]
    rules = dict(tech=tech_catalog(c), terrain=YIELDS, special=special,
                 buildings={building: BUILDINGS[building]})
    system = SYSTEM.replace("@PROFILE@",compact(PROFILES[c])).replace("@RULES@",compact(rules))
    options, snapshot, retry_snapshot = snapshots(StateSerializer.snapshot(w,c))
    log = []
    feedback = ""
    for attempt in range(2):
        request_snapshot = snapshot if attempt==0 else retry_snapshot
        messages = [dict(role="system",content=system.replace("@OUTPUT@", OUTPUT[attempt])),
                    dict(role="user",content=request_snapshot)]
        if feedback:
            messages.append(dict(role="user",content="Korrektur: "+feedback))
        record = dict(attempt=attempt+1,model=MODEL)
        if os.getenv("LOG_PROMPTS")=="1":
            record["messages"] = messages
        log.append(record)
        start = time.monotonic()
        try:
            if len(request_snapshot.encode())>12000:
                raise ValueError("Snapshot über 12 kB")
            schema = SCHEMA
            if attempt==1:
                if not options:
                    raise ValueError("Keine erlaubten Aktionen verfügbar")
                schema = dict(
                    type="object",
                    additionalProperties=False,
                    properties=dict(
                        reason=dict(type="string",minLength=1,maxLength=160),
                        option=dict(type="integer",enum=list(range(len(options)))),
                    ),
                    required=["reason","option"],
                )
            async with asyncio.timeout(timeout):
                async with LIMIT:
                    r = await client.post("http://127.0.0.1:11434/api/chat",json=dict(
                        model=MODEL,messages=messages,format=schema,stream=False,
                        keep_alive=os.getenv("KEEP_ALIVE","10m"),
                        options=dict(temperature=0,num_ctx=16384,num_predict=512)))
                    r.raise_for_status()
                    data = r.json()
            record.update(tokensIn=data.get("prompt_eval_count"),tokensOut=data.get("eval_count"))
            if data.get("done") is not True or data.get("done_reason")=="length":
                raise ValueError("Antwort unvollständig. Kürze den Plan.")
            raw = data["message"]["content"]
            record["response"] = raw[:2200]
            plan = json.loads(raw)
            if attempt==0:
                check(plan)
                for index,a in enumerate(plan["actions"],1):
                    if a not in options:
                        raise ValueError(f"Aktion {index} illegal: nur Objekte aus options kopieren.")
                actions = plan["actions"]
            else:
                Draft202012Validator(schema).validate(plan)
                if not plan["reason"].strip():
                    raise ValueError("Kurze Begründung fehlt")
                actions = [options[int(plan["option"])]]
                if actions[0] != END:
                    actions.append(END)
                plan = dict(reason=plan["reason"],actions=actions)
            next_state = ActionValidator.run(w,c,actions)
            return next_state,dict(source="Ollama",attempts=log,**plan)
        except (TimeoutError,httpx.HTTPError,ValidationError,ValueError,TypeError,KeyError,AttributeError,RecursionError) as e:
            feedback = (type(e).__name__+": "+str(e))[:340]
            record["error"] = feedback
        finally:
            record["ms"] = round((time.monotonic()-start)*1000)
    return ActionValidator.run(w,c,[END]),dict(source="Fallback",attempts=log,
        reason="Zwei Fehlversuche. Zug ausgesetzt.",actions=[END])
