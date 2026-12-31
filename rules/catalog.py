# food, work, gold, knowledge
LAND_TERRAINS = ("Aue", "Forst", "Salzpfanne", "Hügel")
RUIN_YIELD = (1, 1, 0, 2)
DELTA_BONUS = (2, 0, 1, 0)
LEGACY_TERRAIN_ALIASES = {"Glas": "Ruinen", "Salz": "Salzpfanne"}
YIELDS = {"Hügel":[0,2,3,0],"Aue":[3,1,0,0],"Forst":[1,3,0,0],"Salzpfanne":[1,1,2,0],
          "Meer":[0,0,0,0],"Gebirge":[0,0,0,0],"Wüste":[0,1,0,0],"Fluss":[2,1,1,0],"Sumpf":[1,0,0,1]}
IMPASSABLE = frozenset(("Meer", "Gebirge"))
WATER_TERRAINS = frozenset(("Meer", "Fluss"))
WATER_UNITS = frozenset(("Nil-Bote", "Trireme", "Flussbarke", "Galeere", "Großtransporter", "Kriegsgaleone"))


def is_water_unit(kind: str | None) -> bool:
    return kind in WATER_UNITS


def base_terrain(terrain):
    """Old save tokens remain intact internally for replaying historical actions."""
    kind = canonical_terrain(terrain)
    return "Aue" if kind == "Ruinen" else kind


def canonical_terrain(terrain: str) -> str:
    return LEGACY_TERRAIN_ALIASES.get(terrain, terrain)


# work, gold, damage, range, required tech
UNITS = {"Wache":[9,2,4,1,None],"Bote":[6,1,2,1,None],
         "Siedler":[14,5,0,0,None],"Schütze":[12,4,3,2,"Bogen"],
         "Reiter":[16,5,5,1,"Reiterei"],
         "Katapult":[18,6,7,2,"Belagerung"],
         "Streitwagen":[14,5,6,1,"Wagenbau"],
         "Nil-Bote":[8,2,2,1,"Optik"],
         "Unsterbliche":[12,4,5,1,"Reichsstraße"],
         "Königsbote":[10,3,3,1,"Reiterei"],
         "Armbrustschütze":[15,5,4,2,"Mechanik"],
         "Han-Pionier":[12,3,0,0,"Maurer"],
         "Holkan":[12,3,4,1,"Kalenderkunde"],
         "Schleuderer":[10,3,4,2,"Schriftrollen"],
         "Makkabäer":[13,4,5,1,"Maurer"],
         "Flussbarke":[8,2,1,1,"Archiv"],
         "Galeere":[11,3,4,1,"Bogen"],
         "Großtransporter":[16,5,2,1,"Optik"],
         "Kriegsgaleone":[20,6,6,2,"Belagerung"],
         "Bauarbeiter":(8,2,0,0,None)}
# Imported fleets may use the sprite name. Keep the existing recruitment list.
UNITS["Trireme"] = UNITS["Nil-Bote"].copy()
# science cost, dependencies
TECH = {"Bogen":[12,[]],"Archiv":[16,[]],"Gilde":[18,[]],
        "Optik":[26,["Archiv","Bogen"]],"Signal":[85,["Optik","Gilde"]],
        "Wagenbau":[12,["Bogen"]],"Reichsstraße":[12,["Bogen"]],"Mechanik":[12,["Bogen"]],
        "Kalenderkunde":[12,["Bogen"]],
        "Schriftrollen":[12,["Bogen"]],
        "Reiterei":[18,["Bogen"]],"Belagerung":[34,["Maurer"]],
        "Maurer":(30,[])}
# Preserve the original action set and prerequisites when replaying old frames.
LEGACY_TECH = TECH.copy()
TECH.update({
    "Reiterei": [18, ["rad"]],
    "bronzeverarbeitung": [8, []],
    "steinmetzkunst": [8, []],
    "alphabet": [8, []],
    "keramik": [9, []],
    "rad": [9, []],
    "ehrenkodex": [10, []],
    "feierliche_bestattung": [8, []],
    "eisenverarbeitung": [18, ["bronzeverarbeitung"]],
    "mathematik": [16, ["steinmetzkunst"]],
    "bauwesen": [32, ["eisenverarbeitung","mathematik"]],
    "waehrung": [24, ["mathematik"]],
    "schrift": [14, ["alphabet"]],
    "philosophie": [22, ["schrift"]],
    "gesetzgebung": [22, ["schrift"]],
    "literatur": [22, ["schrift"]],
    "kartenanfertigung": [24, ["schrift","keramik"]],
    "mystik": [14, ["feierliche_bestattung"]],
    "polytheismus": [22, ["mystik"]],
    "republik": [36, ["philosophie","gesetzgebung"]],
    "monarchie": [36, ["ehrenkodex","polytheismus"]],
})

IMPROVEMENTS = (
    "FARM", "MINE", "ROAD",
    "IRRIGATION", "QUARRY", "LUMBER_CAMP",
    "TRADING_POST", "DRAIN_MARSH", "CLEAR_FOREST", "REPAIR",
)

ROAD_BUILD_MULTIPLIER = {
    "Aue": 1.0,
    "Fluss": 1.0,
    "Wüste": 1.0,
    "Forst": 1.5,
    "Salzpfanne": 1.5,
    "Sumpf": 1.5,
    "Ruinen": 1.5,
    "Gebirge": 3.0,
}

def road_build_cost(terrain):
    """Return rounded integer turn/work factor for building a road on terrain."""
    mult = ROAD_BUILD_MULTIPLIER.get(canonical_terrain(terrain), 1.0)
    return max(1, int(round(mult)))

N = 9
END = {"type":"END_TURN"}
