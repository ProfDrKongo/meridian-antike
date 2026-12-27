"""Explicit live test, not part of offline unittest discovery."""
import asyncio
import httpx
from engine.game import new_hex
from ai.ollama.client import decide

async def main():
    w = new_hex(19)
    async with httpx.AsyncClient(timeout=None,trust_env=False) as client:
        for i in range(3):
            c = w["active"]
            w,event = await decide(w,client)
            print(c,event["source"],event["reason"],event["actions"])
            for a in event["attempts"]:
                print(a["ms"],"ms",a.get("tokensIn"),a.get("tokensOut"),a.get("error","OK"))
            if event["source"]!="Ollama":
                raise SystemExit("Live-Test fehlgeschlagen: Fallback")

if __name__=="__main__":
    asyncio.run(main())
