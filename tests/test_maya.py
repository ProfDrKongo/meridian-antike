"""Maya rules, military matchups, AI contracts and reversible production."""
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from ai.ollama.client import PROFILES, check
from audit import verify
from engine import culture, disease, game, strategy
from rules.antike import BUILDING_EFFECTS, CIV_IDS, SPECIAL, UNIT_EFFECTS, catalog, city_hp, tech_catalog
from rules.catalog import END


class Maya(unittest.TestCase):
    def setUp(self):
        self.w = game.new_hex(19, human_player="E", network=True, culture=True, disease=True)
        self.w.update(active="E", player="E")
        self.cid, self.t = next(iter(game.owned(self.w, "E", "cities").items()))
        self.p = self.t["p"]
        self.f = self.w["civs"]["E"]

    def test_matrix_and_exclusive_projects(self):
        self.assertEqual(CIV_IDS, tuple("ABCDE"))
        self.assertEqual([city_hp(c) for c in CIV_IDS], [14, 10, 12, 13, 11])
        self.assertEqual([catalog(c)["Siedler"][0] for c in CIV_IDS], [14, 12, 17, 16, 14])
        buildings = SPECIAL["E"].get("buildings", [])
        self.assertEqual(buildings, ["Observatorium", "Stufenpyramide"])
        self.assertEqual(len({PROFILES[c]["trait"] for c in CIV_IDS}), 5)
        self.assertEqual(catalog("E")["Holkan"], [12, 3, 4, 1, "Kalenderkunde"])
        for c in CIV_IDS:
            self.assertEqual("Holkan" in catalog(c), c == "E")
            self.assertEqual("Kalenderkunde" in tech_catalog(c), c == "E")
            self.w["civs"][c]["tech"] = ["Bogen", "Kalenderkunde", "Maurer"]
            available = {a["item"] for a in game.legal_admin(self.w, c) if a["type"] == "PRODUCE"}
            for item in ["Holkan", *buildings]:
                self.assertEqual(item in available, c == "E")
                text = (UNIT_EFFECTS | BUILDING_EFFECTS)[item]
                self.assertNotIn(item.casefold(), text.casefold())
                check(dict(reason="Test", actions=[dict(type="PRODUCE", city=self.cid, item=item), END]))
        self.assertEqual([game.build_cost(self.w, "E", item) for item in buildings], [18, 24])

    def test_calendar_and_pyramid_do_not_raise_work_defense_or_hygiene(self):
        w, t = self.w, self.t
        w["round"] = 4
        base = game.income(w, t)
        defense = game.city_max_hp(w, t)
        self.f["tech"] = ["Kalenderkunde"]
        self.assertEqual(culture.effects(w, t)["culture"], 1)
        t["buildings"].append("Observatorium")
        self.assertEqual([x-y for x,y in zip(game.income(w, t), base)], [1, 0, 0, 2])
        w["round"] = 5
        self.assertEqual(game.income(w, t)[0], base[0])
        before = culture.upkeep(w, t)
        t["buildings"].append("Stufenpyramide")
        self.assertEqual(culture.upkeep(w, t), before + 2)
        self.assertEqual(game.city_max_hp(w, t), defense)
        self.assertEqual(culture.effects(w, t)["culture"], 4)
        culture.end_turn(w, "E")
        self.assertEqual(self.f["prestige"], 1)
        t["pop"] = 3
        w["tiles"][self.p] = "Forst"
        exposed = disease.triggers(w, t)["malaria"]
        t["buildings"].append("Brunnen")
        self.assertEqual(exposed - disease.triggers(w, t)["malaria"], 10)

    def test_sacbe_and_remote_administration(self):
        w, t = self.w, self.t
        q = game.neighbors(w, self.p)[0]
        w["tiles"][q] = "Forst"
        base = game.income(w, t)[0]
        w["roads"][str(q)] = dict(kind="ROAD")
        self.assertEqual(game.income(w, t)[0], base + 1)
        w["roads"][str(q)]["pillaged"] = True
        self.assertEqual(game.income(w, t)[0], base)
        free = [x for x in range(len(w["tiles"])) if str(x) not in w["cities"] and game.passable(w,x)]
        far = max(free, key=lambda x: game.distance_on(w, self.p, x))
        game.city(w,"E",far)
        remote = w["cities"][str(far)]
        before = culture.upkeep(w,remote)
        for x in [p for p in free if p != far][:2]:
            game.city(w,"E",x)
        self.assertEqual(culture.upkeep(w,remote), before+1)
        self.assertEqual(culture.upkeep(w,t), before)

    def test_luxury_requires_an_intact_connection(self):
        w = self.w
        q = game.neighbors(w,self.p)[0]
        dest = next(p for p in game.neighbors(w,q) if game.distance_on(w,self.p,p)==2)
        game.city(w,"E",dest)
        w["resources"] = {}
        w["roads"][str(q)] = {"kind":"ROAD"}
        base = game.road_trade_routes(w,"E")[0]["gold"]
        w["resources"][self.cid] = "Stein"
        self.assertEqual(game.road_trade_routes(w,"E")[0]["gold"], base+1)
        w["resources"][self.cid] = "Edelsteine"
        self.assertEqual(game.road_trade_routes(w,"E")[0]["gold"], base+2)
        w["roads"][str(q)]["pillaged"] = True
        self.assertFalse(game.road_trade_routes(w,"E"))

    def test_holkan_damage_in_cover_and_on_plains(self):
        def hit(kind, victim, source, target):
            w = deepcopy(self.w)
            q = game.neighbors(w,self.p)[0]
            w["tiles"][self.p], w["tiles"][q] = source, target
            attacker = "E" if kind == "Holkan" else "B"
            defender = "B" if attacker == "E" else "E"
            game.spawn(w,attacker,self.p,kind)
            game.spawn(w,defender,q,victim)
            u, v = attacker+"4", defender+"4"
            hp = w["units"][v]["hp"]
            game.apply(w,attacker,dict(type="ATTACK", unit=u,target="units:"+v))
            return hp-w["units"][v]["hp"]
        for terrain in ("Hügel","Forst","Sumpf"):
            self.assertEqual(hit("Holkan","Wache",terrain,"Aue"),5)
        self.assertEqual(hit("Wache","Holkan","Aue","Hügel"),3)
        self.assertEqual(hit("Schütze","Holkan","Aue","Hügel"),3)
        self.assertEqual(hit("Reiter","Holkan","Aue","Aue"),6)
        self.assertEqual(hit("Reiter","Holkan","Aue","Hügel"),5)

    def test_mobility_and_no_ocean_or_cavalry_privilege(self):
        w = self.w
        w["tiles"] = ["Aue"]*len(w["tiles"])
        unit = w["units"]["E1"]
        self.assertEqual(len(game._destinations(w,"E",unit,set())),6)
        w["tiles"][self.p] = "Forst"
        self.assertGreater(len(game._destinations(w,"E",unit,set())),6)
        w["tiles"][self.p] = "Meer"
        self.assertFalse(game.unit_can_enter(w,"E","Holkan",self.p))
        self.assertEqual(catalog("E")["Reiter"],catalog("C")["Reiter"])
        self.assertNotIn("Unsterbliche",catalog("E"))

    def test_ai_research_and_legal_execution(self):
        self.f["tech"] = ["Bogen"]
        plan = dict(mode="RESEARCH",target=None,expires_turn=4)
        actions = strategy.expand(self.w,"E",plan)
        self.assertIn(dict(type="RESEARCH",tech="Kalenderkunde"),actions)
        strategy.apply_plan(self.w,"E",plan,actions)

    def test_preview_undo_and_replay_of_recruits_and_buildings(self):
        self.f["tech"] = ["Bogen","Kalenderkunde","Maurer"]
        self.t.update(buildings=["Observatorium","Stufenpyramide"], work=11)
        with tempfile.TemporaryDirectory() as tmp, patch.object(app,"DB",Path(tmp)/"maya.db"):
            app.save("maya",0,"human",self.w,{})
            with TestClient(app.app, headers={"X-Meridian":"1"}) as client:
                url = "/step?game=maya&n=0"
                build = dict(type="PRODUCE",city=self.cid,item="Holkan")
                for orders, expected in (([build],"Holkan"),([],None)):
                    frame = client.post(url+"&preview=true",json=orders).json()
                    self.assertEqual(frame["v"]["cities"][self.cid]["build"],expected)
                self.assertEqual(app.load("maya")[0],0)
                response = client.post(url,json=[build])
                self.assertEqual(response.status_code,200,response.text[:120])
                self.assertEqual(verify("maya"),1)
                saved = client.get("/api/save/export?game=maya").json()
                restored = client.post("/api/save/import",json=saved).json()
                world = app.load(restored["game"])[2]
                self.assertEqual(world["civs"]["E"]["traits"],self.f["traits"])
                self.assertEqual(world["cities"][self.cid]["buildings"],self.t["buildings"])
                self.assertEqual(world["units"]["E4"]["k"],"Holkan")
