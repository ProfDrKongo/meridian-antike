"""Hand-authored odd-r geography for the 25 by 19 large board."""
from random import Random

# West to east. Fixed cells preserve the isthmus, ocean gaps, deserts and ridges.
# ? shallow coast, ~ tributary, m upland, g mixed lowland, s grassland.
MASK = (
    "......?hh?......?h?......",
    ".?fghg.hh...?h.?ffffgh?..",
    "?ffmfff?h...hf?fffhffff?.",
    ".h^fg~ff..?.hfafffghhfg?.",
    "..^sarf?..f.afhgssssraf..",
    "..msarf...?ahmh.ssh~raa.?",
    "..^dar?....g.h..ahssrar.h",
    "...mh..?......gahm^^^^rf.",
    "....af....hdddra.dhaafr?.",
    ".....g?...dddard.d?.a.f..",
    ".....fffg.sgsara....f....",
    "....?^rrr..affrf??.?.g.g?",
    ".....^f~f?..ffgh?....?f.f",
    ".....^agf?..sagh...?haa?.",
    ".....^ag?...?gh...faddah.",
    ".....ma?.....g....?hddaf.",
    ".....^a............gg?f.?",
    ".....h?................h.",
    ".....?..h^^hh^^h^^hh..?..",  # Antarctic coast, separated by the Southern Ocean
)
TERRAIN = {".": "Meer", "^": "Gebirge", "h": "Hügel", "f": "Forst",
           "r": "Fluss", "d": "Wüste", "a": "Aue"}
# Nile, North American prairie, East Asia and South American lowlands.
STARTS = ((13, 9), (4, 4), (21, 4), (6, 13))


def world_terrain(cfg, width, height, *, include_maya=False):
    if len(MASK) != height or any(len(row) != width for row in MASK):
        raise ValueError("Die Weltkarte benötigt das große Raster mit 25 × 19 Feldern.")
    rng = Random(cfg["seed"] * 1009 + 73)
    shore = {"low": .8, "normal": .45, "high": .12}[cfg["water"]]
    peaks = {"young": .85, "normal": .5, "old": .12}[cfg["age"]]
    rain = {"arid": .2, "temperate": .5, "wet": .8}[cfg["climate"]]
    tiles = []
    for symbol in "".join(MASK):
        roll = rng.random()
        if symbol == "?":
            tile = "Aue" if roll < shore else "Meer"
        elif symbol == "~":
            tile = "Fluss" if roll < rain else "Aue"
        elif symbol == "m":
            tile = "Gebirge" if roll < peaks else "Hügel"
        elif symbol == "g":
            tile = "Forst" if roll < rain else "Hügel"
        elif symbol == "s":
            tile = "Aue" if roll < .5 + rain / 2 else "Wüste"
        else:
            tile = TERRAIN[symbol]
        tiles.append(tile)
    starts = STARTS
    if include_maya:
        # Yucatan on the narrow isthmus. Keep a coastal opening and two
        # permanent land neighbours even at the highest sea level.
        # Move the American neighbours north and south for six hexes of clearance.
        starts = (STARTS[0], (4, 2), STARTS[2], (6, 14), (5, 8))
        tiles[2 * width + 4] = "Aue"
        tiles[width + 4] = "Forst"
        tiles[14 * width + 6] = "Aue"
        tiles[15 * width + 6] = "Forst"
        tiles[7 * width + 4] = "Forst"
        tiles[7 * width + 5] = "Aue"
        tiles[9 * width + 5] = "Forst"
        # A limestone ridge and a river give Palenque a solvent opening
        # without an artificial treasury bonus or a land bridge to Africa.
        tiles[8 * width + 6] = "Hügel"
        tiles[9 * width + 4] = "Fluss"
    return tiles, [y * width + x for x, y in starts], 8 * width + 14
