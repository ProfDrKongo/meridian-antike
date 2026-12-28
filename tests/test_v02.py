"""Integration checks for empire-specific research and production."""

from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import app
from ai.ollama.client import check
from ai.state import StateSerializer
from engine.game import ActionValidator, city, economy_summary, finish, income, legal, new, spawn
from rules.antike import BUILDINGS, SPECIAL, catalog, costs
from rules.catalog import END, TECH, UNITS


EMPIRES = {
    "A": ("10", "Wagenbau", "Streitwagen", "Nilometer"),
    "B": ("16", "Reichsstraße", "Unsterbliche", "Satrapenpalast"),
    "C": ("67", "Mechanik", "Armbrustschütze", "Akademie"),
}


def production(city_id, item):
    return dict(type="PRODUCE", city=city_id, item=item)


class EmpireFeatures(unittest.TestCase):
    def test_research_unlocks_own_options_and_catalog_filters_units(self):
        for empire, (city_id, tech, unit, building) in EMPIRES.items():
            with self.subTest(empire=empire):
                world = new(19)
                world["active"] = empire
                economy = world["civs"][empire]
                research = dict(type="RESEARCH", tech=tech)
                self.assertEqual(
                    tuple(SPECIAL[empire][key] for key in ("tech", "unit", "building")),
                    (tech, unit, building),
                )
                self.assertTrue(SPECIAL[empire]["effect"])
                self.assertIn("Bogen", TECH[tech][1])
                self.assertEqual(UNITS[unit][-1], tech)
                self.assertEqual(BUILDINGS[building][-1], tech)
                self.assertNotIn(research, legal(world, empire))
                economy["tech"].append("Bogen")
                options = legal(world, empire)
                self.assertIn(research, options)
                for item in (unit, building):
                    self.assertNotIn(production(city_id, item), options)
                economy["science"] = TECH[tech][0]
                unlocked = ActionValidator.run(world, empire, [research, END])
                unlocked["active"] = empire
                unlocked["civs"][empire]["gold"] = 100
                options = legal(unlocked, empire)
                self.assertIn(production(city_id, unit), options)
                self.assertIn(production(city_id, building), options)
                self.assertNotIn(research, options)

                for rival, (_, rival_tech, rival_unit, rival_building) in EMPIRES.items():
                    if rival == empire:
                        continue
                    self.assertNotIn(dict(type="RESEARCH", tech=rival_tech), options)
                    self.assertNotIn(rival_unit, catalog(empire))
                    unlocked["civs"][empire]["tech"].append(rival_tech)
                    for item in (rival_unit, rival_building):
                        with self.assertRaises(ValueError):
                            ActionValidator.run(
                                unlocked, empire, [production(city_id, item)], complete=False,
                            )
                self.assertIn(unit, catalog(empire))
                self.assertIn("Schütze", catalog(empire))

    def test_gold_and_work_costs_in_shared_production_queue(self):
        for empire, (city_id, tech, unit, building) in EMPIRES.items():
            for item, price in ((unit, costs(empire, unit)), (building, BUILDINGS[building])):
                with self.subTest(empire=empire, item=item):
                    world = new(19)
                    world["active"] = empire
                    world["civs"][empire]["tech"] = ["Bogen", tech]
                    work_cost, gold_cost = price[:2]
                    action = production(city_id, item)
                    if gold_cost > 0:
                        world["civs"][empire]["gold"] = gold_cost - 1
                        self.assertNotIn(action, legal(world, empire))
                    world["civs"][empire]["gold"] = gold_cost
                    queued = ActionValidator.run(world, empire, [action], complete=False)
                    target = queued["cities"][city_id]
                    self.assertEqual(queued["civs"][empire]["gold"], 0)
                    self.assertEqual(target["build"], item)
                    self.assertNotIn(production(city_id, "Wache"), legal(queued, empire))
                    work = income(queued, target)[1]
                    if work_cost > work:
                        target["work"] = work_cost - work - 1
                        unfinished = deepcopy(queued)
                        finish(unfinished, empire)
                        self.assertEqual(unfinished["cities"][city_id]["build"], item)
                        self.assertEqual(unfinished["cities"][city_id]["work"], work_cost - 1)
                    target["work"] = max(0, work_cost - work)
                    before = set(queued["units"])
                    finish(queued, empire)
                    self.assertIsNone(target["build"])
                    self.assertEqual(target["work"], 0)
                    created = set(queued["units"]) - before
                    if item == unit:
                        self.assertEqual([queued["units"][key]["k"] for key in created], [unit])
                        self.assertEqual(target.get("buildings", []), [])
                    else:
                        self.assertFalse(created)
                        self.assertEqual(target["buildings"], [building])
                        queued["active"] = empire
                        queued["civs"][empire]["gold"] = 100
                        self.assertNotIn(action, legal(queued, empire))
                        city(queued, empire, 40)
                        self.assertIn(production("40", item), legal(queued, empire))

    def test_building_income_starts_after_completion(self):
        for empire, (city_id, tech, _, building) in EMPIRES.items():
            with self.subTest(empire=empire):
                world = new(19)
                world["active"] = empire
                economy = world["civs"][empire]
                economy["tech"] = ["Bogen", tech]
                economy["gold"] = 100
                target = world["cities"][city_id]
                base = income(world, target)
                work_cost, gold_cost = BUILDINGS[building][:2]
                target["work"] = max(0, work_cost - base[1])
                result = ActionValidator.run(world, empire, [production(city_id, building), END])
                upkeep = economy_summary(world, empire)["upkeep"]["total"]
                self.assertEqual(
                    result["civs"][empire]["gold"],
                    100 - gold_cost + base[2] - upkeep,
                )
                self.assertEqual(result["civs"][empire]["science"], base[3])
                finished = result["cities"][city_id]
                baseline = deepcopy(finished)
                baseline["buildings"] = []
                without = income(result, baseline)
                bonuses = {"A": [0, 2, 0, 1], "B": [0, 0, 2, 0], "C": [0, 0, 0, 1]}
                self.assertEqual(income(result, finished), [
                    base_yield + bonus for base_yield, bonus in zip(without, bonuses[empire])
                ])
                if empire == "A":
                    result["tiles"] = ["Forst"] * len(result["tiles"])
                    self.assertEqual(income(result, finished), income(result, baseline))

    def test_building_completes_when_all_spawn_cells_are_occupied(self):
        world = new(19)
        world["civs"]["A"]["tech"] = ["Bogen", "Wagenbau"]
        world["civs"]["A"]["gold"] = 100
        for position in (1, 9, 19):
            spawn(world, "A", position, "Wache")
        target = world["cities"]["10"]
        target["work"] = BUILDINGS["Nilometer"][0]
        result = ActionValidator.run(world, "A", [production("10", "Nilometer"), END])
        self.assertEqual(result["cities"]["10"]["buildings"], ["Nilometer"])

    def test_special_units_attack_at_catalog_range_and_capture_clears_buildings(self):
        for empire, (_, _, unit, _) in EMPIRES.items():
            with self.subTest(empire=empire):
                world = new(19)
                enemy = "B" if empire == "A" else "A"
                enemy_city, _, _, enemy_building = EMPIRES[enemy]
                world["active"] = empire
                world["wars"] = ["".join(sorted((empire, enemy)))]
                damage, reach = UNITS[unit][2:4]
                if unit == "Armbrustschütze":
                    damage += 1
                position = 40
                spawn(world, empire, position, unit)
                attacker = f"{empire}3"
                spawn(world, enemy, position + reach, "Wache")
                target_id = f"{enemy}3"
                strike = dict(type="ATTACK", unit=attacker, target=f"units:{target_id}")
                options = legal(world, empire)
                self.assertIn(strike, options)
                world["units"][target_id]["p"] += 1
                self.assertNotIn(strike, legal(world, empire))
                world["units"][target_id]["p"] -= 1
                world["units"][target_id]["hp"] = damage + 1
                hit = ActionValidator.run(world, empire, [strike], complete=False)
                self.assertEqual(hit["units"][target_id]["hp"], 1)
                self.assertNotIn(strike, legal(hit, empire))

                world["units"][attacker]["p"] = int(enemy_city) + 9
                del world["units"][f"{enemy}1"]
                world["cities"][enemy_city].update(
                    buildings=[enemy_building], build="Wache", work=5, hp=1,
                )
                capture = dict(type="ATTACK", unit=attacker, target=f"cities:{enemy_city}")
                captured = ActionValidator.run(world, empire, [capture], complete=False)
                target = captured["cities"][enemy_city]
                self.assertEqual(target["c"], empire)
                self.assertEqual(target["buildings"], [])
                self.assertIsNone(target["build"])
                self.assertEqual(target["work"], 0)

    def test_snapshot_hides_enemy_buildings_and_keeps_own_production_visible(self):
        world = new(19)
        world["cities"]["10"]["buildings"] = ["Nilometer"]
        world["cities"]["16"]["buildings"] = ["Satrapenpalast"]
        world["cities"]["67"]["buildings"] = ["Akademie"]
        spawn(world, "A", 15, "Wache")
        snapshot = StateSerializer.snapshot(world, "A")
        self.assertEqual(snapshot["cities"]["10"]["buildings"], ["Nilometer"])
        self.assertEqual(set(snapshot["cities"]), {"10"})
        self.assertTrue(any(enemy[0] == "cities:16" for enemy in snapshot["visibleEnemies"]))
        self.assertFalse(any(enemy[0] == "cities:67" for enemy in snapshot["visibleEnemies"]))
        self.assertNotIn("Satrapenpalast", str(snapshot))
        self.assertNotIn("Akademie", str(snapshot))
        human = app.view("example", 1, "human", world, {
            "actor": "B", "actions": [production("16", "Satrapenpalast"), END],
        })
        self.assertNotIn("actions", human["event"])
        self.assertEqual(human["v"]["cities"]["10"]["buildings"], ["Nilometer"])

    def test_building_preview_commit_and_replay_through_http(self):
        world = new(19)
        world["player"] = "A"
        world["civs"]["A"]["tech"] = ["Bogen", "Wagenbau"]
        world["civs"]["A"]["gold"] = 100
        capital = world["cities"]["10"]
        capital["work"] = BUILDINGS["Nilometer"][0]
        del capital["buildings"]  # An older frame carries no building field.
        action = production("10", "Nilometer")

        with TemporaryDirectory() as directory:
            with patch.object(app, "DB", Path(directory) / "test.db"):
                app.save("legacy", 0, "human", world, {})
                with TestClient(app.app, headers={"X-Meridian": "1"}) as client:
                    base_url = "?game=legacy&n=0"
                    original = client.get("/frame" + base_url).json()
                    self.assertIn(action, original["v"]["options"])
                    preview = client.post("/step" + base_url + "&preview=true", json=[action])
                    self.assertEqual(preview.status_code, 200)
                    self.assertEqual(preview.json()["v"]["cities"]["10"]["build"], "Nilometer")
                    self.assertEqual(client.get("/frame" + base_url).json(), original)
                    committed = client.post("/step" + base_url, json=[action])
                    self.assertEqual(committed.status_code, 200)
                    self.assertEqual(committed.json()["v"]["cities"]["10"]["buildings"], ["Nilometer"])
                    self.assertEqual(client.get("/frame?game=legacy&n=1").json(), committed.json())

    def test_plan_schema_accepts_new_actions_and_rejects_malformed_actions(self):
        for city_id, tech, unit, building in EMPIRES.values():
            with self.subTest(tech=tech):
                check(dict(reason="Neue Optionen", actions=[
                    dict(type="RESEARCH", tech=tech),
                    production(city_id, unit), production(city_id, building), END,
                ]))
                for malformed in (
                    production(city_id, "Unbekannt"),
                    dict(type="RESEARCH", tech=tech, city=city_id),
                    dict(type="PRODUCE", item=building),
                ):
                    with self.assertRaises(ValueError):
                        check(dict(reason="Ungültig", actions=[malformed, END]))


if __name__ == "__main__":
    unittest.main()
