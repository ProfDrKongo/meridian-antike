"""Four-realm hex maps. Each goods category gets the same deposit budget."""
from dataclasses import dataclass

from rules.disease import SUMP_SITES


@dataclass(frozen=True)
class MapSize:
    width: int
    height: int
    deposits_per_category: int
    swamps: int

    @property
    def starts(self):
        return tuple(row * self.width + col
                     for row in (2, self.height - 2)
                     for col in (3, self.width - 4))


TINY_MAP_SIZE = MapSize(13, 9, 10, 4)

MAP_SIZES = {
    "small": MapSize(15, 11, 15, 6),
    "medium": MapSize(17, 13, 20, SUMP_SITES),
    "large": MapSize(25, 19, 43, 17),
}

ALL_MAP_SIZES = {
    "tiny": TINY_MAP_SIZE,
    **MAP_SIZES,
}

RECOMMENDED_REALMS = {
    "tiny": "2 Reiche",
    "small": "3–4 Reiche",
    "medium": "4–6 Reiche",
    "large": "6–8 Reiche",
}
