import unittest
from itertools import combinations

from engine.game import ActionValidator, borders, distance_on, finish, legal, neighbors, new, new_hex, passable, sight, spawn, tile_yields, terrain_features, income, work_breakdown
from rules.catalog import IMPASSABLE, LAND_TERRAINS, YIELDS


def connected_cells(world, candidates):
    remaining = set(candidates)
    frontier = [remaining.pop()]
    while frontier:
        for cell in neighbors(world, frontier.pop()):
            if cell in remaining:
                remaining.remove(cell)
                frontier.append(cell)
    return not remaining


class HexMap(unittest.TestCase):
    def test_hill_mining(self):
        world = new_hex(19)
        p = world["tiles"].index("Hügel")
        self.assertTrue(passable(world, p))
        self.assertEqual(tile_yields(world, p), [0, 2, 3, 0])
        world.setdefault("improvements", {})[str(p)] = {"kind": "MINE", "built_round": 1}
        self.assertEqual(tile_yields(world, p), [0, 3, 4, 0])

    def test_mouth_depth_and_discovery(self):
        for seed in range(32):
            w = new_hex(seed, disease=True)
            tiles = w["tiles"]
            sea = {p for p, kind in enumerate(tiles) if kind == "Meer"}
            river = [p for p, kind in enumerate(tiles) if kind == "Fluss"]
            mouth, = w["delta"]
            self.assertEqual(mouth, river[0])
            self.assertTrue(all(b in neighbors(w, a) for a, b in zip(river, river[1:])))
            shore = {p for p in sea if set(neighbors(w, p)) - sea}
            self.assertTrue(shore.intersection(neighbors(w, mouth)))
            self.assertTrue(sea - shore)
            self.assertEqual(terrain_features(w, sea)["coast"], sorted(shore))
            self.assertEqual(terrain_features(w, sea)["delta"], [])
            self.assertTrue(all(not passable(w, p) for p in sea))
            self.assertEqual(tile_yields(w, mouth), [4, 1, 2, 0])
            self.assertEqual(tile_yields(w, river[1]), [2, 1, 1, 0])
            self.assertEqual(len(w["ruins"]), 4)
            for p in w["ruins"]:
                self.assertEqual(tiles[p], "Aue")
                self.assertEqual(tile_yields(w, p), [1, 1, 0, 2])

    def test_city_uses_delta_and_hill_work(self):
        w = new_hex(19)
        t = w["cities"]["37"]
        p = t["p"]
        w["tiles"][p] = "Fluss"
        before = income(w, t, base=True)
        w["delta"] = [p]
        after = income(w, t, base=True)
        self.assertEqual([a-b for a, b in zip(after, before)], [2, 0, 1, 0])
        work = work_breakdown(w, t)["terrain"]
        w["tiles"][p] = "Hügel"
        self.assertEqual(work_breakdown(w, t)["terrain"], work + 1)
        self.assertEqual(work_breakdown(w, t)["total"], income(w, t)[1])

    def test_seed_and_terrain(self):
        self.assertEqual(new_hex(19), new_hex(19))
        self.assertNotEqual(new_hex(19)["tiles"], new_hex(20)["tiles"])
        for seed in range(20):
            with self.subTest(seed=seed):
                world = new_hex(seed)
                tiles = world["tiles"]
                self.assertEqual(world["grid"], {"width": 17, "height": 13, "layout": "odd-r"})
                self.assertEqual(len(tiles), 221)
                # Sumpf entsteht nur in Partien mit Seuchen (new_hex(..., disease=True)).
                self.assertEqual(set(tiles), set(YIELDS) - {"Sumpf"})
                for terrain in ("Meer", "Fluss"):
                    self.assertTrue(connected_cells(world, [p for p, tile in enumerate(tiles) if tile == terrain]))
                self.assertTrue(
                    connected_cells(world, [p for p, tile in enumerate(tiles) if tile not in IMPASSABLE])
                )
                centers = [town["p"] for town in world["cities"].values()]
                self.assertGreaterEqual(min(distance_on(world, a, b) for a, b in combinations(centers, 2)), 9)
                yields = set()
                for center in centers:
                    claims = [center, *neighbors(world, center)]
                    self.assertTrue(all(tiles[p] not in IMPASSABLE for p in claims))
                    yields.add(tuple(map(sum, zip(*(YIELDS[tiles[p]] for p in claims)))))
                self.assertEqual(len(yields), 1)

    def test_saltpans_are_near_desert_and_starts_stay_balanced(self):
        for seed in range(20):
            with self.subTest(seed=seed):
                world = new_hex(seed)
                tiles = world["tiles"]
                desert = [p for p, terrain in enumerate(tiles) if terrain == "Wüste"]
                cities = [town["p"] for town in world["cities"].values()]
                start_area = {
                    cell for center in cities for cell in (center, *neighbors(world, center))
                }
                saltpans = [p for p, terrain in enumerate(tiles) if terrain == "Salzpfanne"]

                self.assertGreaterEqual(len(saltpans), 10)
                self.assertLessEqual(len(saltpans), 24)
                if seed == 19:
                    self.assertEqual(len(saltpans), 17)
                for center in cities:
                    ring = [center, *neighbors(world, center)]
                    self.assertEqual(sum(tiles[p] == "Salzpfanne" for p in ring), 1)
                for p in saltpans:
                    if p not in start_area:
                        self.assertLessEqual(min(distance_on(world, p, d) for d in desert), 2)

    def test_odd_row_offsets_and_edges(self):
        world = new_hex(19)
        self.assertEqual(neighbors(world, 0), [1, 17])
        self.assertEqual(neighbors(world, 18), [1, 2, 17, 19, 35, 36])
        self.assertEqual(neighbors(world, 35), [17, 18, 34, 36, 51, 52])
        for center in range(len(world["tiles"])):
            self.assertEqual(
                neighbors(world, center),
                [other for other in range(len(world["tiles"])) if distance_on(world, center, other) == 1],
            )

    def test_legacy_square_geometry_and_terrain(self):
        world = new(19)
        self.assertNotIn("grid", world)
        self.assertEqual(len(world["tiles"]), 81)
        self.assertEqual(set(world["tiles"]), set(LAND_TERRAINS))
        self.assertEqual(neighbors(world, 10), [1, 9, 11, 19])
        self.assertEqual(distance_on(world, 10, 0), 2)


class HexRules(unittest.TestCase):
    def setUp(self):
        self.world = new_hex(19)
        self.center = self.world["units"]["A1"]["p"]
        self.diagonal = self.center - 18
        self.two_away = self.center - 35

    def test_movement_borders_sight_and_melee(self):
        world = self.world
        self.assertEqual(borders(world)[self.diagonal], (self.center, "A"))
        self.assertIn(self.two_away, sight(world, "A"))
        move = {"type": "MOVE", "unit": "A1", "to": self.diagonal}
        self.assertIn(move, legal(world, "A"))
        for terrain in IMPASSABLE:
            world["tiles"][self.diagonal] = terrain
            self.assertNotIn(move, legal(world, "A"))
        world["tiles"][self.diagonal] = "Fluss"
        self.assertIn(move, legal(world, "A"))
        world["units"]["B1"]["p"] = self.diagonal
        world["wars"] = ["AB"]
        attack = {"type": "ATTACK", "unit": "A1", "target": "units:B1"}
        after = ActionValidator.run(world, "A", [attack], complete=False)
        self.assertEqual(after["units"]["B1"]["hp"], 4)
        world["units"]["B1"]["p"] = self.two_away
        self.assertNotIn(attack, legal(world, "A"))
        world["units"]["A1"]["k"] = "Schütze"
        self.assertIn(attack, legal(world, "A"))

    def test_unit_production_waits_for_passable_cell(self):
        world = self.world
        del world["units"]["A2"]
        for p in neighbors(world, self.center):
            world["tiles"][p] = "Gebirge"
        town = world["cities"][str(self.center)]
        town.update(build="Wache", work=100)
        finish(world, "A")
        self.assertEqual(town["build"], "Wache")
        world["tiles"][self.diagonal] = "Fluss"
        finish(world, "A")
        self.assertIsNone(town["build"])
        self.assertEqual(world["units"]["A3"]["p"], self.diagonal)

    def test_settlement_requires_passable_land(self):
        world = self.world
        spawn(world, "A", 0, "Siedler")
        settle = {"type": "FOUND_CITY", "unit": "A3"}
        self.assertNotIn(settle, legal(world, "A"))
        world["tiles"][0] = "Gebirge"
        self.assertNotIn(settle, legal(world, "A"))
        world["tiles"][0] = "Wüste"
        self.assertIn(settle, legal(world, "A"))
