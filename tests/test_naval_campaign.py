"""Transport, harbor, naval combat and a recorded crossing on the five-player Earth map."""
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from audit import verify
from engine import game, naval, resources, strategy
from rules.catalog import WATER_UNITS


def recruit(w, side, p, kind):
    game.spawn(w, side, p, kind)
    return next(reversed(w["units"]))


def orders(w, *actions):
    return game.ActionValidator.run(w, w["active"], list(actions), complete=False)


class NavalCampaign(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.earth = game.new_hex(19, human_player="E", culture=True, disease=True,
                                 map_config=dict(map_type="world_map", size="large"))
        cls.earth.update(active="E", player="E")

    def setUp(self):
        # The unmodified seed has an Atlantic crossing on row 5. Separate the
        # test fleet from the homeland, with neutral landing sites on both sides.
        self.w = deepcopy(self.earth)
        self.w["civs"]["E"]["tech"] = ["Archiv", "Bogen", "Optik"]

    def test_ship_domains_and_intermediate_tiles(self):
        w = self.w
        self.assertTrue(naval.is_deep_sea(w, 133))
        for kind in WATER_UNITS:
            with self.subTest(kind=kind):
                with self.assertRaises(ValueError):
                    game.spawn(w, "E", 131, kind)
                if kind not in ("Großtransporter", "Kriegsgaleone"):
                    with self.assertRaises(ValueError):
                        game.spawn(w, "E", 133, kind)
                    ship = recruit(w, "E", 132, kind)
                    self.assertNotIn(133, game.stack_move_destinations(w, "E", [ship]))
                    with self.assertRaises(ValueError):
                        orders(w, dict(type="MOVE", unit=ship, to=133))
        # Isolate two coastal cells behind an impassable land strip.
        for p in game.nearby_on(w, 132, 2):
            w["tiles"][p] = "Hügel"
        w["tiles"][132] = w["tiles"][134] = "Meer"
        ship = recruit(w, "E", 132, "Großtransporter")
        self.assertNotIn(134, game.stack_move_destinations(w, "E", [ship]))
        with self.assertRaises(ValueError):
            orders(w, dict(type="MOVE", unit=ship, to=134))

    def test_open_borders_grant_berthing_but_war_revokes_it(self):
        w = self.w
        game.city(w, "D", 131)
        ship = recruit(w, "E", 132, "Galeere")
        move = dict(type="MOVE", unit=ship, to=131)
        with self.assertRaises(ValueError):
            orders(w, move)
        w["diplomacy"][game.diplomacy_pair_key("D", "E")]["open_borders"] = True
        self.assertEqual(orders(w, move)["units"][ship]["p"], 131)
        w["wars"].append(game.pair("D", "E"))
        with self.assertRaises(ValueError):
            orders(w, move)

    def test_slots_embark_and_collective_landing_are_atomic(self):
        w = self.w
        ship = recruit(w, "E", 132, "Großtransporter")
        rider, guard, catapult = [recruit(w, "E", 131, k) for k in ("Reiter", "Holkan", "Katapult")]
        embark = [dict(type="EMBARK", unit=uid, ship=ship) for uid in (rider, guard, catapult)]
        with self.assertRaisesRegex(ValueError, "Frachtraum"):
            orders(w, *embark)
        self.assertFalse(w["units"][ship]["cargo_ids"])
        loaded = orders(w, *embark[:2])
        self.assertEqual(naval.ship_cargo_used(loaded, loaded["units"][ship]), 3)
        self.assertEqual(naval.unit_slot_cost("Katapult"), 2)
        land = dict(type="DISEMBARK_ALL", ship=ship, to=131)
        with self.assertRaises(ValueError):
            orders(loaded, land)
        game.finish(loaded, "E")
        loaded["active"] = "E"
        self.assertFalse(game.stack_move_destinations(loaded, "E", [guard]))
        with self.assertRaises(ValueError):
            orders(loaded, dict(type="MOVE", unit=guard, to=131))
        enemy = recruit(loaded, "B", 131, "Wache")
        with self.assertRaises(ValueError):
            orders(loaded, land)
        loaded["units"][enemy]["p"] = 130
        loaded["wars"].append(game.pair("B", "E"))
        landed = orders(loaded, land)
        self.assertFalse(landed["units"][ship]["cargo_ids"])
        for uid in (rider, guard):
            u = landed["units"][uid]
            self.assertEqual((u["p"], u["used"], u.get("loaded_in")), (131, True, None))

    def test_port_landing_preserves_movement_except_in_enemy_control(self):
        w = self.w
        game.city(w, "E", 131)
        ship = recruit(w, "E", 131, "Flussbarke")
        uid = recruit(w, "E", 131, "Holkan")
        w = orders(w, dict(type="EMBARK", unit=uid, ship=ship))
        game.finish(w, "E")
        w["active"] = "E"
        land = dict(type="DISEMBARK", unit=uid, to=131)
        self.assertFalse(orders(w, land)["units"][uid]["used"])
        recruit(w, "A", 130, "Wache")
        w["wars"].append(game.pair("A", "E"))
        self.assertTrue(orders(w, land)["units"][uid]["used"])

    def test_storm_and_chinese_capacity_without_maya_deep_sea_bonus(self):
        w = self.w
        for c in "ABCDE":
            with self.subTest(c=c):
                w["civs"][c]["tech"] = ["Optik"]
                ship = recruit(w, c, 133, "Großtransporter")
                u = w["units"][ship]
                self.assertEqual(naval.ship_capacity(w, c, u["k"]), 4 if c == "C" else 3)
                for turn in (1, 2):
                    w["round"] = turn
                    self.assertEqual(naval.storm_attrition_damage(w, c, u), int(c != "C" or turn == 1))
                w["civs"][c]["tech"].append("Signal")
                w["round"] = 3
                self.assertEqual(naval.storm_attrition_damage(w, c, u), 0)

    def test_storm_sinks_carrier_and_passengers(self):
        w = self.w
        ship = recruit(w, "E", 132, "Großtransporter")
        uid = recruit(w, "E", 131, "Siedler")
        w["units"][ship]["hp"] = 1
        w = orders(w, dict(type="EMBARK", unit=uid, ship=ship), dict(type="MOVE", unit=ship, to=133))
        game.finish(w, "E")
        self.assertNotIn(ship, w["units"])
        self.assertNotIn(uid, w["units"])

    def test_egyptian_early_barge_sight_and_delta_protection(self):
        for c in ("A", "E"):
            w = deepcopy(self.w)
            w["active"] = c
            w["civs"][c]["tech"] = []
            game.city(w, c, 131)
            self.assertEqual(dict(type="PRODUCE", city="131", item="Flussbarke") in game.legal(w, c), c == "A")
            ship = recruit(w, c, 132, "Flussbarke")
            self.assertEqual(136 in game.sight(w, c), c == "A")
            uid = recruit(w, c, 131, "Bauarbeiter")
            w = orders(w, dict(type="EMBARK", unit=uid, ship=ship))
            game.finish(w, c)
            w["active"] = c
            w["tiles"][131] = "Fluss"
            w["cities"].pop("131")
            w["delta"].append(131)
            landed = orders(w, dict(type="DISEMBARK", unit=uid, to=131))
            self.assertEqual(w["units"][uid]["hp"] - landed["units"][uid]["hp"], int(c != "A"))

    def test_port_construction_gold_work_and_israeli_repair(self):
        for c in ("D", "E"):
            w = deepcopy(self.w)
            w["active"] = c
            w["marine_resources"] = {}
            game.city(w, c, 131)
            game.city(w, c, 128)
            for menu in (game.legal, game.legal_admin):
                projects = {a["city"] for a in menu(w, c) if a.get("item") == "Hafen"}
                self.assertIn("131", projects)
                self.assertNotIn("128", projects)
            town = w["cities"]["131"]
            town["build"] = "Galeere"
            before = game.income(w, town)
            town["buildings"].append("Hafen")
            after = game.income(w, town)
            self.assertEqual(after[1] - before[1], 3)
            self.assertEqual(after[2] - before[2], 3 if c == "D" else 2)
            ship = recruit(w, c, 132, "Galeere")
            w["units"][ship].update(hp=1, used=True)
            town["work"] = 100
            game.finish(w, c)
            self.assertEqual(w["units"][ship]["hp"], 4 if c == "D" else 3)
            fleet = [u for u in w["units"].values() if u["k"] == "Galeere"]
            self.assertEqual(len(fleet), 2)
            self.assertTrue(all(game.unit_can_enter(w, c, u["k"], u["p"]) for u in fleet))

    def test_resources_generation_improvement_and_ai_orders(self):
        for w in (self.w, game.new_hex(19)):
            self.assertEqual(set(w["marine_resources"].values()), set(resources.MARINE_CATALOG))
            self.assertTrue(all(naval.is_coastal_water(w, int(p)) for p in w["marine_resources"]))
        for name, (imp,) in resources.MARINE_CATALOG.items():
            with self.subTest(resource=name):
                w = deepcopy(self.w)
                w["marine_resources"]["132"] = name
                ship = recruit(w, "E", 132, "Flussbarke")
                before = game.tile_yields(w, 132)
                self.assertGreater(sum(before), 0)
                action = dict(type="BUILD", unit=ship, improvement=imp)
                plan = dict(mode="EXPAND", target=None, expires_turn=3)
                actions = strategy.expand(w, "E", plan)
                self.assertIn(action, actions)
                after = strategy.apply_plan(w, "E", plan, actions)
                self.assertGreater(sum(game.tile_yields(after, 132)), sum(before))
                self.assertTrue(game.unit_can_enter(after, "E", "Flussbarke", after["units"][ship]["p"]))

    def test_persian_ram_reef_cover_and_hidden_passenger_losses(self):
        for c in ("B", "E"):
            w = deepcopy(self.w)
            w["marine_resources"] = {}
            w["active"] = "D"
            target = recruit(w, "D", 132, "Galeere")
            passenger = recruit(w, "D", 131, "Wache")
            w = orders(w, dict(type="EMBARK", unit=passenger, ship=target))
            w["active"] = c
            w["wars"].append(game.pair("D", c))
            ram = recruit(w, c, 108, "Galeere")
            attack = dict(type="ATTACK", unit=ram, target=f"units:{target}")
            with self.assertRaises(ValueError):
                orders(w, dict(attack, target=f"units:{passenger}"))
            sunk = orders(w, attack)
            if c == "B":
                self.assertNotIn(target, sunk["units"])
                self.assertNotIn(passenger, sunk["units"])
            else:
                self.assertEqual(sunk["units"][target]["hp"], 2)
            w["marine_resources"]["132"] = "Korallenriffe"
            self.assertEqual(orders(w, attack)["units"][target]["hp"], 1 if c == "B" else 3)

    def test_coastal_bombardment_and_blockade(self):
        for c in ("B", "E"):
            w = deepcopy(self.w)
            w["active"] = c
            w["wars"].append(game.pair(c, "D"))
            game.city(w, "D", 136)
            town = w["cities"]["136"]
            town["buildings"].append("Hafen")
            gold = game.income(w, town)[2]
            galley = recruit(w, c, 135, "Galeere")
            self.assertFalse(naval.is_city_blockaded(w, town))
            gunship = recruit(w, c, 135, "Kriegsgaleone")
            self.assertTrue(naval.is_city_blockaded(w, town))
            self.assertLess(game.income(w, town)[2], gold)
            w["tiles"][162] = "Aue"  # remove the only coastal connection of tile 137
            inland = recruit(w, "D", 137, "Wache")
            attack = dict(type="ATTACK", unit=gunship, target="cities:136")
            with self.assertRaises(ValueError):
                orders(w, dict(attack, target=f"units:{inland}"))
            with self.assertRaises(ValueError):
                orders(w, dict(attack, unit=galley))
            result = orders(w, attack)
            self.assertEqual(town["hp"] - result["cities"]["136"]["hp"], 5 if c == "B" else 4)

    def test_maya_atlantic_crossing_preview_undo_save_and_replay(self):
        async def idle(world, model_name):
            actions = [dict(type="END_TURN")]
            return game.ActionValidator.run(world, world["active"], actions), dict(actions=actions, source="test")

        w = self.w
        ship = recruit(w, "E", 132, "Großtransporter")
        passengers = [recruit(w, "E", 131, kind) for kind in ("Holkan", "Siedler", "Bauarbeiter")]
        board = [dict(type="EMBARK", ship=ship, unit=uid) for uid in passengers]
        crossing = [*board, dict(type="MOVE", unit=ship, to=133)]
        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "DB", Path(tmp) / "crossing.db"), patch.object(app, "decide", idle):
            with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                app.save("crossing", 0, "human", w, {})
                url = "/step?game=crossing&n=0"
                for actions, expected in ((crossing, passengers), (board[:1], passengers[:1]), ([], [])):
                    preview = client.post(url + "&preview=true", json=actions)
                    self.assertEqual(preview.status_code, 200, preview.text[:200])
                    self.assertEqual(preview.json()["v"]["units"][ship]["cargo_ids"], expected)
                self.assertEqual(app.load("crossing")[2]["units"][ship]["p"], 132)
                step = client.post(url, json=crossing)
                self.assertEqual(step.status_code, 200, step.text[:200])
                self.assertEqual(verify("crossing"), 1)
                saved = client.get("/api/save/export?game=crossing").json()
                restored = client.post("/api/save/import", json=saved)
                self.assertEqual(restored.status_code, 200, restored.text[:200])
                gid = restored.json()["game"]
                n, _, world, _ = app.load(gid)
                self.assertEqual(world["units"][ship]["hp"], 9)
                self.assertEqual(world["units"][ship]["cargo_ids"], passengers)
                for uid in passengers:
                    self.assertEqual(world["units"][uid]["loaded_in"], ship)
                    self.assertEqual(world["units"][uid]["p"], 133)
                for _ in range(4):
                    response = client.post(f"/step?game={gid}&n={n}", json=[])
                    self.assertEqual(response.status_code, 200, response.text[:200])
                    n += 1
                land = [dict(type="MOVE", unit=ship, to=135), dict(type="DISEMBARK_ALL", ship=ship, to=136)]
                response = client.post(f"/step?game={gid}&n={n}", json=land)
                self.assertEqual(response.status_code, 200, response.text[:200])
                self.assertEqual(verify(gid), n + 1)
                units = app.load(gid)[2]["units"]
                self.assertFalse(units[ship]["cargo_ids"])
                self.assertEqual(units[ship]["p"], 135)
                for uid in passengers:
                    self.assertEqual(units[uid]["p"], 136)
                    self.assertNotIn("loaded_in", units[uid])
