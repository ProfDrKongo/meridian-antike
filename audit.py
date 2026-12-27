"""Recompute every stored turn without calling Ollama."""
import sys
from app import load
from engine.game import ActionValidator

def normalize(state):
    # Pre-0.2 frames omit the empty building list, including newly founded cities.
    for town in state["cities"].values():
        town.setdefault("buildings", [])
    return state


def verify(game):
    head = load(game)[0]
    state = normalize(load(game,0)[2])
    for i in range(1,head+1):
        _,_,expected,event = load(game,i)
        state = ActionValidator.run(state,event["actor"],event["actions"])
        if state!=normalize(expected):
            raise ValueError(f"Abweichung bei Zug {i}")
    return head

if __name__=="__main__":
    print(verify(sys.argv[1]),"Züge identisch")
