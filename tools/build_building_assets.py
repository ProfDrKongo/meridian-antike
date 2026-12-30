"""Reproducible 3/4-isometric building asset generator and manifest builder for Meridian · Antike.

Generates 256x256 supersampled (512x512 -> LANCZOS) WebP illustrations for all 35 buildings
into assets/images/buildings/<slug>.webp, registers them in assets/images/manifest.json,
and writes ui/assets/buildings/manifest.json covering generated buildings, custom artwork and wonders.

Style rules:
- Consistent 3/4 isometric elevated viewpoint matching the world map
- Cool slate-blue / petrol backdrop gradient (no heavy brown background)
- Soft ground shadow, antique limestone / sandstone / terracotta / cedar / bronze / water / foliage
- No text, no borders, no frames, no watermarks
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from rules.antike import BASIC_BUILDINGS, UNIQUE_BUILDINGS, WONDERS  # noqa: E402
from rules.disease import BUILDINGS as DISEASE_BUILDINGS  # noqa: E402
from rules.high_cultures import MONUMENTS, PROJECTS  # noqa: E402

OUT_DIR = ROOT / "assets" / "images" / "buildings"
ASSET_MANIFEST = ROOT / "assets" / "images" / "manifest.json"
UI_MANIFEST = ROOT / "ui" / "assets" / "buildings" / "manifest.json"

SIZE = 512
FINAL_SIZE = 256

# Antique material palette (light top, warm mid left, cool shaded right)
LIMESTONE = ((236, 228, 210), (206, 196, 174), (154, 150, 140))
SANDSTONE = ((226, 206, 168), (196, 172, 132), (144, 126, 102))
TERRACOTTA = ((208, 138, 104), (182, 112, 82), (132, 78, 60))
CLAY = ((198, 162, 128), (168, 132, 102), (120, 96, 76))
CEDAR = ((156, 118, 86), (128, 92, 66), (86, 62, 46))
BRONZE = ((220, 184, 106), (186, 148, 76), (126, 98, 52))
SLATE_ROOF = ((112, 136, 158), (82, 104, 126), (56, 74, 94))
WATER = ((108, 192, 222), (68, 148, 182), (42, 104, 136))
FOLIAGE = ((114, 166, 122), (82, 132, 94), (52, 92, 66))
GOLD_TRIM = ((246, 218, 142), (214, 178, 94), (152, 122, 60))
DARK_OPEN = (26, 36, 48)

BUILDING_SPECS: list[tuple[str, str, str, str, str]] = [
    # (name, slug, kind, archetype, icon)
    # Basic buildings (rules/antike.py)
    ("Kornspeicher", "kornspeicher", "Gebäude", "silo", "🌾"),
    ("Bibliothek", "bibliothek", "Gebäude", "library", "📚"),
    ("Markt", "markt", "Gebäude", "market", "🏪"),
    ("Kaserne", "kaserne", "Gebäude", "barracks", "⚔"),
    ("Stadtmauer", "stadtmauer", "Gebäude", "wall", "🧱"),
    ("Aquädukt", "aquaedukt", "Gebäude", "viaduct", "🌉"),
    # Unique realm buildings (rules/antike.py)
    ("Nilometer", "nilometer", "Sondergebäude", "nilometer", "📏"),
    ("Satrapenpalast", "satrapenpalast", "Sondergebäude", "palace_hall", "👑"),
    ("Akademie", "akademie", "Sondergebäude", "academy_pavilion", "🎓"),
    ("Lehrhaus", "lehrhaus", "Sondergebäude", "study_house", "📜"),
    # High culture projects (rules/high_cultures.py)
    ("Lagerhaus", "lagerhaus", "Gebäude", "warehouse", "▥"),
    ("Werkstatt", "werkstatt", "Gebäude", "workshop", "⚒"),
    ("Karawanserei", "karawanserei", "Gebäude", "caravanserai", "🐪"),
    ("Münzstätte", "muenzstaette", "Gebäude", "mint", "🪙"),
    ("Brunnen", "brunnen", "Gebäude", "well", "⛲"),
    ("Zisterne", "zisterne", "Gebäude", "cistern", "💧"),
    ("Badeanlage", "badeanlage", "Gebäude", "bathhouse", "♨"),
    ("Heilhaus", "heilhaus", "Gebäude", "clinic", "⚕"),
    ("Archiv", "archiv", "Gebäude", "archive", "📜"),
    ("Schreibschule", "schreibschule", "Gebäude", "school", "✒"),
    ("Theater", "theater", "Gebäude", "theater", "🎭"),
    ("Versammlungshalle", "versammlungshalle", "Gebäude", "assembly", "⚖"),
    ("Heiligtum", "heiligtum", "Gebäude", "sanctuary", "✧"),
    ("Tempel", "tempel", "Gebäude", "temple", "🏛"),
    ("Festplatz", "festplatz", "Gebäude", "festival", "☀"),
    ("Wachturm", "wachturm", "Gebäude", "watchtower", "♜"),
    ("Arsenal", "arsenal", "Gebäude", "arsenal", "⚔"),
    ("Rathaus", "rathaus", "Gebäude", "townhall", "⚖"),
    ("Gerichtshaus", "gerichtshaus", "Gebäude", "courthouse", "⚖"),
    ("Palast", "palast", "Gebäude", "grand_palace", "♛"),
    ("Töpferei", "toepferei", "Gebäude", "pottery", "🏺"),
    ("Hafenlager", "hafenlager", "Gebäude", "harbor", "⚓"),
    # Additional disease buildings (rules/disease.py)
    ("Speicherhof", "speicherhof", "Gebäude", "storehouse", "🏺"),
    ("Entwässerung", "entwaesserung", "Gebäude", "drainage", "🌿"),
    ("Abwasserkanal", "abwasserkanal", "Gebäude", "sewer", "🚰"),
]

WONDER_SPECS: list[tuple[str, str, str, str, str]] = [
    ("Große Pyramiden", "wonder-pyramiden", "Weltwunder", "/assets/images/wonder-pyramiden.webp", "▲"),
    ("Große Bibliothek", "wonder-bibliothek", "Weltwunder", "/assets/images/wonder-bibliothek.webp", "📜"),
    ("Hängende Gärten", "wonder-gaerten", "Weltwunder", "/assets/images/wonder-gaerten.webp", "🌿"),
    ("Apadana von Persepolis", "wonder-apadana", "Weltwunder", "/assets/images/wonder-apadana.webp", "👑"),
    ("Terrakotta-Armee", "wonder-terrakotta", "Weltwunder", "/assets/images/wonder-terrakotta.webp", "🗿"),
    ("Große Mauer", "wonder-mauer", "Weltwunder", "/assets/images/wonder-mauer.webp", "🧱"),
    ("Großer Leuchtturm", "wonder-leuchtturm", "Weltwunder", "/assets/images/wonder-leuchtturm.webp", "🗼"),
    ("Seidenstraßen-Tor", "wonder-seidenstrasse", "Weltwunder", "/assets/images/wonder-seidenstrasse.webp", "🪙"),
    ("Tempel von Karnak", "wonder-karnak", "Kultur-Monument", "/assets/images/wonder-karnak.webp", "☥"),
    ("Königlicher Garten", "wonder-garten", "Kultur-Monument", "/assets/images/wonder-garten.webp", "🌴"),
    ("Kaiserliches Observatorium", "wonder-observatorium", "Kultur-Monument", "/assets/images/wonder-observatorium.webp", "☾"),
    ("Tempel von Jerusalem", "wonder-jerusalem", "Kultur-Monument", "/assets/images/wonder-jerusalem.webp", "✦"),
    ("Monumentales Wasserwerk", "wonder-wasserwerk", "Kultur-Monument", "/assets/images/wonder-wasserwerk.webp", "🌊"),
]


def iso(x: float, y: float, z: float, ox: float = 256.0, oy: float = 342.0) -> tuple[float, float]:
    """3/4 isometric projection matching elevated strategy view."""
    sx = ox + (x - y) * 1.0
    sy = oy + (x + y) * 0.52 - z * 1.0
    return (sx, sy)


def make_backdrop() -> Image.Image:
    """Cool slate-blue / petrol radial studio backdrop without any border or text."""
    img = Image.new("RGBA", (SIZE, SIZE), (12, 23, 36, 255))
    px = img.load()
    if px is None:
        raise ValueError("Cannot initialize the backdrop pixel buffer")
    cx, cy = SIZE * 0.5, SIZE * 0.42
    for y in range(SIZE):
        ny = (y - cy) / (SIZE * 0.65)
        for x in range(SIZE):
            nx = (x - cx) / (SIZE * 0.68)
            d = min(1.0, math.sqrt(nx * nx + ny * ny))
            # Center petrol highlight -> deep slate edge
            r = int(34 * (1 - d) + 11 * d)
            g = int(60 * (1 - d) + 22 * d)
            b = int(84 * (1 - d) + 35 * d)
            px[x, y] = (r, g, b, 255)
    return img


def add_ground_shadow(base: Image.Image, rx: int = 160, ry: int = 76, cy: int = 352) -> None:
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse((256 - rx, cy - ry, 256 + rx, cy + ry), fill=(5, 10, 16, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(22))
    base.alpha_composite(shadow)


def box(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    z: float,
    w: float,
    d: float,
    h: float,
    mat: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]],
    ox: float = 256.0,
    oy: float = 342.0,
    outline: tuple[int, int, int] | None = (32, 42, 52),
) -> None:
    top_c, left_c, right_c = mat
    # Left face (facing front-left: y = y+d)
    p_l = [
        iso(x, y + d, z, ox, oy),
        iso(x + w, y + d, z, ox, oy),
        iso(x + w, y + d, z + h, ox, oy),
        iso(x, y + d, z + h, ox, oy),
    ]
    # Right face (facing front-right: x = x+w)
    p_r = [
        iso(x + w, y, z, ox, oy),
        iso(x + w, y + d, z, ox, oy),
        iso(x + w, y + d, z + h, ox, oy),
        iso(x + w, y, z + h, ox, oy),
    ]
    # Top face (z = z+h)
    p_t = [
        iso(x, y, z + h, ox, oy),
        iso(x + w, y, z + h, ox, oy),
        iso(x + w, y + d, z + h, ox, oy),
        iso(x, y + d, z + h, ox, oy),
    ]
    draw.polygon(p_l, fill=left_c, outline=outline)
    draw.polygon(p_r, fill=right_c, outline=outline)
    draw.polygon(p_t, fill=top_c, outline=outline)


def pitched_roof(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    z: float,
    w: float,
    d: float,
    rh: float,
    mat: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]],
    ox: float = 256.0,
    oy: float = 342.0,
) -> None:
    top_c, left_c, right_c = mat
    mx = x + w * 0.5
    # Back-to-front ridge along y axis
    ridge_back = iso(mx, y - 4, z + rh, ox, oy)
    ridge_front = iso(mx, y + d + 4, z + rh, ox, oy)
    fl = iso(x - 6, y + d + 4, z, ox, oy)
    fr = iso(x + w + 6, y + d + 4, z, ox, oy)
    br = iso(x + w + 6, y - 4, z, ox, oy)
    bl = iso(x - 6, y - 4, z, ox, oy)
    draw.polygon([bl, ridge_back, ridge_front, fl], fill=top_c, outline=(40, 44, 52))
    draw.polygon([ridge_back, br, fr, ridge_front], fill=right_c, outline=(40, 44, 52))
    draw.polygon([fl, ridge_front, fr], fill=left_c, outline=(40, 44, 52))


def cylinder(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    z: float,
    r: float,
    h: float,
    mat: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]],
    ox: float = 256.0,
    oy: float = 342.0,
) -> None:
    top_c, left_c, right_c = mat
    bx, by = iso(x, y, z, ox, oy)
    tx, ty = iso(x, y, z + h, ox, oy)
    rx, ry = r * 1.15, r * 0.58
    draw.ellipse((bx - rx, by - ry, bx + rx, by + ry), fill=right_c, outline=(36, 44, 52))
    draw.rectangle((bx - rx, ty, bx, by), fill=left_c)
    draw.rectangle((bx, ty, bx + rx, by), fill=right_c)
    draw.ellipse((bx - rx, by - ry, bx + rx, by + ry), fill=None, outline=(36, 44, 52), width=2)
    draw.ellipse((tx - rx, ty - ry, tx + rx, ty + ry), fill=top_c, outline=(36, 44, 52), width=2)


def dome(
    draw: ImageDraw.ImageDraw,
    x: float,
    y: float,
    z: float,
    r: float,
    mat: tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]],
    ox: float = 256.0,
    oy: float = 342.0,
) -> None:
    top_c, left_c, right_c = mat
    cx, cy = iso(x, y, z, ox, oy)
    rx, ry = r * 1.2, r * 1.05
    draw.pieslice((cx - rx, cy - ry, cx + rx, cy + ry), 180, 360, fill=left_c, outline=(38, 46, 54))
    draw.pieslice((cx - rx * 0.72, cy - ry * 0.92, cx + rx * 0.55, cy + ry * 0.6), 195, 340, fill=top_c)
    draw.ellipse((cx - rx, cy - r * 0.36, cx + rx, cy + r * 0.36), fill=right_c, outline=(38, 46, 54))


def draw_door(draw: ImageDraw.ImageDraw, x: float, y: float, z: float, w: float, h: float, side: str = "left") -> None:
    if side == "left":
        pts = [iso(x, y, z), iso(x + w, y, z), iso(x + w, y, z + h), iso(x, y, z + h)]
    else:
        pts = [iso(x, y, z), iso(x, y + w, z), iso(x, y + w, z + h), iso(x, y, z + h)]
    draw.polygon(pts, fill=DARK_OPEN, outline=(52, 60, 68))


def draw_column_row(draw: ImageDraw.ImageDraw, x0: float, y0: float, dx: float, dy: float, count: int, z: float, h: float, r: float = 7.0) -> None:
    for i in range(count):
        cylinder(draw, x0 + i * dx, y0 + i * dy, z, r, h, LIMESTONE)


def draw_tree(draw: ImageDraw.ImageDraw, x: float, y: float, z: float, scale: float = 1.0) -> None:
    cylinder(draw, x, y, z, 5 * scale, 24 * scale, CEDAR)
    cx, cy = iso(x, y, z + 30 * scale)
    rr = 20 * scale
    draw.ellipse((cx - rr, cy - rr * 0.9, cx + rr, cy + rr * 0.7), fill=FOLIAGE[1], outline=(36, 58, 42))
    draw.ellipse((cx - rr * 0.65, cy - rr * 0.85, cx + rr * 0.4, cy + rr * 0.2), fill=FOLIAGE[0])


def draw_plinth(draw: ImageDraw.ImageDraw, mat=LIMESTONE, w: float = 210, d: float = 210, h: float = 16) -> None:
    box(draw, -w * 0.5, -d * 0.5, 0, w, d, h, mat)


def render_archetype(archetype: str) -> Image.Image:
    base = make_backdrop()
    add_ground_shadow(base)
    draw = ImageDraw.Draw(base)

    if archetype == "silo":
        draw_plinth(draw, CLAY, 196, 180, 14)
        cylinder(draw, -46, -24, 14, 42, 118, CLAY)
        dome(draw, -46, -24, 132, 39, TERRACOTTA)
        cylinder(draw, 44, -18, 14, 38, 102, SANDSTONE)
        dome(draw, 44, -18, 116, 35, TERRACOTTA)
        box(draw, -50, 32, 14, 96, 48, 36, SANDSTONE)
        pitched_roof(draw, -50, 32, 50, 96, 48, 22, CEDAR)
        draw_door(draw, -10, 80, 14, 22, 24, "left")

    elif archetype == "library":
        draw_plinth(draw, LIMESTONE, 220, 180, 18)
        box(draw, -92, -62, 18, 184, 120, 86, SANDSTONE)
        draw_column_row(draw, -76, 62, 38, 0, 5, 18, 82, 8)
        box(draw, -98, -68, 104, 196, 132, 16, LIMESTONE)
        pitched_roof(draw, -92, -62, 120, 184, 120, 44, TERRACOTTA)
        box(draw, -20, -20, 120, 40, 40, 22, BRONZE)
        draw_door(draw, -14, 58, 18, 28, 42, "left")

    elif archetype == "market":
        draw_plinth(draw, SANDSTONE, 224, 200, 14)
        box(draw, -96, -74, 14, 192, 68, 52, CLAY)
        pitched_roof(draw, -96, -74, 66, 192, 68, 26, TERRACOTTA)
        for ix, col in ((-74, TERRACOTTA), (-22, BRONZE), (30, WATER), (74, FOLIAGE)):
            box(draw, ix, 18, 14, 42, 42, 24, CEDAR)
            box(draw, ix - 4, 14, 38, 50, 50, 10, col)
        draw_door(draw, -12, -6, 14, 24, 32, "left")

    elif archetype == "barracks":
        draw_plinth(draw, LIMESTONE, 220, 196, 14)
        box(draw, -94, -72, 14, 188, 134, 68, SANDSTONE)
        # Corner watch battlements
        for bx in (-94, 56):
            box(draw, bx, -72, 82, 38, 38, 28, LIMESTONE)
            box(draw, bx, 24, 82, 38, 38, 34, LIMESTONE)
        box(draw, -66, -44, 82, 132, 76, 18, TERRACOTTA)
        box(draw, -14, 62, 14, 34, 10, 44, CEDAR)
        draw_door(draw, -10, 62, 14, 24, 34, "left")
        # Bronze shields on wall
        for sx in (-60, -28, 40):
            draw.ellipse((iso(sx, 63, 46)[0] - 8, iso(sx, 63, 46)[1] - 8, iso(sx, 63, 46)[0] + 8, iso(sx, 63, 46)[1] + 8), fill=BRONZE[0], outline=BRONZE[2])

    elif archetype == "wall":
        draw_plinth(draw, CLAY, 240, 120, 12)
        box(draw, -110, -28, 12, 220, 46, 84, LIMESTONE)
        # Crenellations
        for cx in range(-108, 104, 28):
            box(draw, cx, -28, 96, 16, 14, 16, SANDSTONE)
            box(draw, cx, 4, 96, 16, 14, 16, SANDSTONE)
        box(draw, -34, -38, 12, 68, 66, 118, LIMESTONE)
        for cx in (-34, -6, 20):
            box(draw, cx, -38, 130, 14, 14, 16, LIMESTONE)
            box(draw, cx, 14, 130, 14, 14, 16, LIMESTONE)
        draw_door(draw, -14, 28, 12, 28, 48, "left")
        pitched_roof(draw, -24, -22, 130, 48, 40, 18, TERRACOTTA)

    elif archetype == "viaduct":
        draw_plinth(draw, CLAY, 240, 116, 12)
        # Lower stone piers
        for px in (-104, -52, 0, 52):
            box(draw, px, -24, 12, 26, 48, 68, LIMESTONE)
        box(draw, -110, -26, 80, 220, 52, 24, LIMESTONE)
        # Upper arcade
        for px in (-98, -60, -22, 16, 54, 88):
            box(draw, px, -18, 104, 18, 36, 46, SANDSTONE)
        box(draw, -110, -22, 150, 220, 44, 18, LIMESTONE)
        # Flowing water channel on top
        box(draw, -106, -12, 168, 212, 24, 5, WATER, outline=None)

    elif archetype == "nilometer":
        draw_plinth(draw, SANDSTONE, 200, 190, 16)
        # Sunken water shaft
        box(draw, -76, -54, 16, 152, 128, 18, LIMESTONE)
        box(draw, -54, -32, 34, 108, 84, 6, WATER, outline=(36, 84, 112))
        # Graduated limestone tower with obelisk cap
        box(draw, -32, -62, 16, 64, 48, 116, LIMESTONE)
        for gz in (42, 62, 82, 102):
            box(draw, -34, -14, gz, 68, 4, 5, BRONZE, outline=None)
        box(draw, -18, -50, 132, 36, 26, 36, GOLD_TRIM)
        draw_door(draw, -10, -14, 34, 20, 28, "left")

    elif archetype == "palace_hall":
        draw_plinth(draw, LIMESTONE, 232, 196, 18)
        box(draw, -96, -72, 18, 192, 130, 86, SANDSTONE)
        draw_column_row(draw, -76, 60, 38, 0, 5, 18, 86, 8)
        box(draw, -104, -78, 104, 208, 144, 16, GOLD_TRIM)
        box(draw, -66, -48, 120, 132, 92, 34, TERRACOTTA)
        draw_door(draw, -16, 58, 18, 32, 48, "left")
        # Twin flanking gold braziers
        cylinder(draw, -84, 78, 18, 9, 26, BRONZE)
        cylinder(draw, 84, 78, 18, 9, 26, BRONZE)

    elif archetype == "academy_pavilion":
        draw_plinth(draw, LIMESTONE, 212, 196, 16)
        box(draw, -84, -68, 16, 168, 124, 64, LIMESTONE)
        # Curved-edge Chinese pavilion roof
        box(draw, -98, -80, 80, 196, 148, 14, SLATE_ROOF)
        box(draw, -74, -56, 94, 148, 102, 24, CEDAR)
        box(draw, -88, -68, 118, 176, 126, 14, SLATE_ROOF)
        pitched_roof(draw, -68, -50, 132, 136, 92, 34, SLATE_ROOF)
        draw_column_row(draw, -62, 60, 41, 0, 4, 16, 64, 6)
        draw_door(draw, -16, 56, 16, 32, 38, "left")

    elif archetype == "study_house":
        draw_plinth(draw, SANDSTONE, 216, 184, 16)
        box(draw, -86, -62, 16, 172, 116, 72, LIMESTONE)
        box(draw, -92, -68, 88, 184, 128, 14, GOLD_TRIM)
        dome(draw, 0, -4, 102, 46, SANDSTONE)
        box(draw, -52, 54, 16, 104, 14, 24, LIMESTONE)
        draw_door(draw, -16, 68, 16, 32, 40, "left")
        draw_tree(draw, -82, 46, 16, 0.8)

    elif archetype == "warehouse":
        draw_plinth(draw, CLAY, 224, 184, 14)
        box(draw, -96, -66, 14, 192, 124, 66, CLAY)
        pitched_roof(draw, -96, -66, 80, 192, 124, 34, CEDAR)
        draw_door(draw, -48, 58, 14, 36, 40, "left")
        draw_door(draw, 18, 58, 14, 36, 40, "left")
        box(draw, 68, 66, 14, 26, 26, 22, CEDAR)

    elif archetype == "workshop":
        draw_plinth(draw, CLAY, 218, 188, 14)
        box(draw, -90, -58, 14, 134, 112, 62, SANDSTONE)
        pitched_roof(draw, -90, -58, 76, 134, 112, 30, CEDAR)
        # Chimney stack
        box(draw, 44, -46, 14, 42, 42, 126, TERRACOTTA)
        box(draw, 38, -52, 140, 54, 54, 12, LIMESTONE)
        draw_door(draw, -36, 54, 14, 32, 38, "left")
        # Anvil / timber yard
        box(draw, 34, 36, 14, 42, 26, 18, BRONZE)

    elif archetype == "caravanserai":
        draw_plinth(draw, SANDSTONE, 234, 212, 14)
        # Outer courtyard walls
        box(draw, -104, -92, 14, 208, 36, 56, SANDSTONE)
        box(draw, -104, -56, 14, 36, 142, 56, SANDSTONE)
        box(draw, 68, -56, 14, 36, 142, 56, SANDSTONE)
        box(draw, -104, 54, 14, 78, 36, 56, SANDSTONE)
        box(draw, 26, 54, 14, 78, 36, 56, SANDSTONE)
        # Central courtyard basin + shade canopies
        box(draw, -24, -20, 14, 48, 44, 8, WATER, outline=(42, 92, 120))
        box(draw, -66, -12, 56, 36, 40, 8, TERRACOTTA)
        box(draw, 30, -12, 56, 36, 40, 8, BRONZE)

    elif archetype == "mint":
        draw_plinth(draw, LIMESTONE, 210, 184, 16)
        box(draw, -84, -64, 16, 168, 120, 74, LIMESTONE)
        box(draw, -90, -70, 90, 180, 132, 14, BRONZE)
        dome(draw, 0, -4, 104, 48, GOLD_TRIM)
        draw_column_row(draw, -64, 60, 42, 0, 4, 16, 74, 7)
        draw_door(draw, -14, 56, 16, 28, 38, "left")

    elif archetype == "well":
        draw_plinth(draw, LIMESTONE, 180, 180, 14)
        cylinder(draw, 0, 0, 14, 58, 42, LIMESTONE)
        cylinder(draw, 0, 0, 50, 46, 8, WATER)
        box(draw, -54, -8, 56, 12, 14, 72, CEDAR)
        box(draw, 42, -8, 56, 12, 14, 72, CEDAR)
        pitched_roof(draw, -64, -36, 128, 128, 72, 34, TERRACOTTA)
        box(draw, -48, -6, 98, 96, 8, 8, CEDAR)

    elif archetype == "cistern":
        draw_plinth(draw, LIMESTONE, 224, 198, 16)
        box(draw, -92, -72, 16, 184, 144, 44, LIMESTONE)
        box(draw, -74, -54, 60, 148, 108, 6, WATER, outline=(36, 90, 118))
        # Vaulted stone cover corner + columns
        box(draw, -92, -72, 60, 76, 144, 46, SANDSTONE)
        box(draw, -96, -76, 106, 192, 16, 10, LIMESTONE)
        draw_column_row(draw, -82, 70, 54, 0, 4, 16, 42, 6)

    elif archetype == "bathhouse":
        draw_plinth(draw, LIMESTONE, 226, 200, 16)
        box(draw, -94, -74, 16, 188, 92, 68, LIMESTONE)
        dome(draw, -36, -28, 84, 44, SLATE_ROOF)
        dome(draw, 38, -28, 84, 34, TERRACOTTA)
        box(draw, -82, 22, 16, 164, 62, 16, LIMESTONE)
        box(draw, -66, 30, 32, 132, 44, 5, WATER, outline=(42, 92, 120))
        draw_column_row(draw, -74, 18, 48, 0, 4, 16, 68, 7)

    elif archetype == "clinic":
        draw_plinth(draw, LIMESTONE, 212, 188, 16)
        box(draw, -86, -62, 16, 172, 118, 72, LIMESTONE)
        pitched_roof(draw, -86, -62, 88, 172, 118, 34, SLATE_ROOF)
        draw_column_row(draw, -62, 60, 41, 0, 4, 16, 72, 7)
        draw_door(draw, -14, 56, 16, 28, 40, "left")
        draw_tree(draw, -88, 48, 16, 0.85)
        draw_tree(draw, 84, 48, 16, 0.78)

    elif archetype == "archive":
        draw_plinth(draw, LIMESTONE, 216, 192, 16)
        box(draw, -88, -64, 16, 176, 120, 82, SANDSTONE)
        box(draw, -94, -70, 98, 188, 132, 16, LIMESTONE)
        box(draw, -60, -42, 114, 120, 78, 30, TERRACOTTA)
        draw_column_row(draw, -72, 58, 36, 0, 5, 16, 82, 7)
        draw_door(draw, -16, 56, 16, 32, 40, "left")

    elif archetype == "school":
        draw_plinth(draw, SANDSTONE, 208, 184, 14)
        box(draw, -82, -56, 14, 164, 104, 62, SANDSTONE)
        pitched_roof(draw, -82, -56, 76, 164, 104, 30, TERRACOTTA)
        draw_column_row(draw, -58, 52, 38, 0, 4, 14, 62, 6)
        draw_door(draw, -12, 48, 14, 24, 36, "left")
        box(draw, -66, 62, 14, 42, 18, 16, CEDAR)

    elif archetype == "theater":
        draw_plinth(draw, LIMESTONE, 234, 200, 14)
        # Tiered semicircular stone amphitheater
        cylinder(draw, 0, -14, 14, 96, 22, LIMESTONE)
        cylinder(draw, 0, -14, 36, 80, 22, SANDSTONE)
        cylinder(draw, 0, -14, 58, 62, 20, LIMESTONE)
        cylinder(draw, 0, -14, 78, 42, 10, SANDSTONE)
        # Stage house across front
        box(draw, -86, 42, 14, 172, 38, 52, LIMESTONE)
        pitched_roof(draw, -86, 42, 66, 172, 38, 22, TERRACOTTA)

    elif archetype == "assembly":
        draw_plinth(draw, LIMESTONE, 220, 194, 16)
        box(draw, -92, -62, 16, 184, 120, 70, SANDSTONE)
        pitched_roof(draw, -92, -62, 86, 184, 120, 34, SLATE_ROOF)
        draw_column_row(draw, -76, 62, 30, 0, 6, 16, 70, 6)
        draw_door(draw, -18, 58, 16, 36, 42, "left")

    elif archetype == "sanctuary":
        draw_plinth(draw, LIMESTONE, 204, 192, 16)
        box(draw, -62, -52, 16, 124, 104, 62, LIMESTONE)
        box(draw, -68, -58, 78, 136, 116, 14, GOLD_TRIM)
        pitched_roof(draw, -62, -52, 92, 124, 104, 34, TERRACOTTA)
        draw_column_row(draw, -48, 58, 32, 0, 4, 16, 62, 6)
        cylinder(draw, 0, 74, 16, 12, 20, BRONZE)

    elif archetype == "temple":
        draw_plinth(draw, LIMESTONE, 232, 204, 22)
        box(draw, -96, -72, 22, 192, 136, 86, LIMESTONE)
        draw_column_row(draw, -78, 66, 31, 0, 6, 22, 86, 7)
        box(draw, -102, -78, 108, 204, 148, 18, GOLD_TRIM)
        pitched_roof(draw, -96, -72, 126, 192, 136, 46, LIMESTONE)
        draw_door(draw, -18, 64, 22, 36, 52, "left")

    elif archetype == "festival":
        draw_plinth(draw, SANDSTONE, 230, 210, 12)
        box(draw, -64, -56, 12, 128, 112, 12, LIMESTONE)
        # Four festive corner standards / canopies
        for px, py, col in ((-74, -66, TERRACOTTA), (58, -66, BRONZE), (-74, 48, WATER), (58, 48, GOLD_TRIM)):
            box(draw, px, py, 12, 14, 14, 68, CEDAR)
            box(draw, px - 14, py - 14, 80, 42, 42, 12, col)
        cylinder(draw, 0, 0, 24, 28, 16, BRONZE)
        draw_tree(draw, -92, 0, 12, 0.72)
        draw_tree(draw, 92, 0, 12, 0.72)

    elif archetype == "watchtower":
        draw_plinth(draw, CLAY, 178, 178, 14)
        box(draw, -46, -46, 14, 92, 92, 142, LIMESTONE)
        box(draw, -54, -54, 156, 108, 108, 22, SANDSTONE)
        for cx in (-54, -18, 18):
            box(draw, cx, -54, 178, 18, 16, 16, LIMESTONE)
            box(draw, cx, 38, 178, 18, 16, 16, LIMESTONE)
        draw_door(draw, -12, 46, 14, 24, 34, "left")
        # Torch brazier on top
        cylinder(draw, 0, 0, 178, 12, 18, BRONZE)

    elif archetype == "arsenal":
        draw_plinth(draw, LIMESTONE, 226, 198, 14)
        box(draw, -98, -68, 14, 196, 128, 72, LIMESTONE)
        box(draw, -98, -68, 86, 48, 48, 40, SANDSTONE)
        box(draw, 50, -68, 86, 48, 48, 40, SANDSTONE)
        box(draw, -52, -48, 86, 104, 86, 20, SLATE_ROOF)
        draw_door(draw, -20, 60, 14, 40, 44, "left")
        box(draw, 46, 66, 14, 38, 16, 22, BRONZE)

    elif archetype == "townhall":
        draw_plinth(draw, LIMESTONE, 224, 196, 18)
        box(draw, -94, -64, 18, 188, 124, 78, SANDSTONE)
        draw_column_row(draw, -70, 62, 35, 0, 5, 18, 78, 7)
        box(draw, -98, -68, 96, 196, 132, 16, LIMESTONE)
        box(draw, -36, -34, 112, 72, 64, 48, LIMESTONE)
        dome(draw, 0, -2, 160, 34, SLATE_ROOF)
        draw_door(draw, -16, 60, 18, 32, 44, "left")

    elif archetype == "courthouse":
        draw_plinth(draw, LIMESTONE, 222, 196, 20)
        box(draw, -92, -64, 20, 184, 124, 82, LIMESTONE)
        draw_column_row(draw, -78, 64, 26, 0, 7, 20, 82, 6)
        pitched_roof(draw, -96, -68, 102, 192, 132, 42, SLATE_ROOF)
        box(draw, -28, 60, 14, 56, 26, 6, SANDSTONE)
        draw_door(draw, -16, 60, 20, 32, 44, "left")

    elif archetype == "grand_palace":
        draw_plinth(draw, LIMESTONE, 244, 214, 20)
        box(draw, -110, -80, 20, 220, 144, 72, SANDSTONE)
        box(draw, -66, -62, 92, 132, 104, 52, LIMESTONE)
        box(draw, -114, -84, 92, 228, 152, 12, GOLD_TRIM)
        dome(draw, 0, -10, 144, 48, GOLD_TRIM)
        dome(draw, -84, -36, 104, 26, SLATE_ROOF)
        dome(draw, 84, -36, 104, 26, SLATE_ROOF)
        draw_column_row(draw, -60, 68, 30, 0, 5, 20, 72, 6)
        draw_door(draw, -18, 64, 20, 36, 46, "left")

    elif archetype == "pottery":
        draw_plinth(draw, CLAY, 210, 186, 14)
        box(draw, -84, -56, 14, 114, 100, 56, CLAY)
        pitched_roof(draw, -84, -56, 70, 114, 100, 28, TERRACOTTA)
        # Round brick kiln
        cylinder(draw, 54, -18, 14, 38, 52, TERRACOTTA)
        dome(draw, 54, -18, 66, 36, TERRACOTTA)
        # Amphora jars outside
        for ax, ay in ((-42, 62), (-16, 68), (12, 64)):
            cylinder(draw, ax, ay, 14, 9, 20, TERRACOTTA)

    elif archetype == "harbor":
        # Water basin + stone quay + warehouse
        box(draw, -120, -100, 0, 240, 200, 12, WATER, outline=(36, 86, 116))
        box(draw, -118, -98, 12, 236, 104, 20, LIMESTONE)
        box(draw, -92, -82, 32, 136, 70, 60, SANDSTONE)
        pitched_roof(draw, -92, -82, 92, 136, 70, 28, SLATE_ROOF)
        draw_door(draw, -40, -12, 32, 28, 34, "left")
        # Wooden pier & small merchant boat
        box(draw, 54, 6, 12, 32, 82, 10, CEDAR)
        box(draw, -52, 42, 12, 82, 28, 14, CEDAR)
        box(draw, -14, 52, 26, 8, 8, 62, CEDAR)
        draw.polygon([iso(-10, 56, 84), iso(22, 56, 62), iso(-10, 56, 38)], fill=LIMESTONE[0], outline=(80, 74, 64))

    elif archetype == "storehouse":
        draw_plinth(draw, CLAY, 226, 198, 14)
        box(draw, -96, -74, 14, 192, 72, 64, SANDSTONE)
        pitched_roof(draw, -96, -74, 78, 192, 72, 28, TERRACOTTA)
        box(draw, -88, 10, 14, 68, 64, 48, CLAY)
        pitched_roof(draw, -88, 10, 62, 68, 64, 22, CEDAR)
        cylinder(draw, 46, 38, 14, 34, 66, CLAY)
        dome(draw, 46, 38, 80, 32, TERRACOTTA)

    elif archetype == "drainage":
        draw_plinth(draw, FOLIAGE, 232, 204, 14)
        # Intersecting clean drainage canals with stone embankments
        box(draw, -110, -24, 14, 220, 48, 8, LIMESTONE)
        box(draw, -110, -14, 20, 220, 28, 4, WATER, outline=None)
        box(draw, -24, -96, 14, 48, 192, 8, LIMESTONE)
        box(draw, -14, -96, 20, 28, 192, 4, WATER, outline=None)
        # Small sluice gate & reeds
        box(draw, -32, -32, 14, 64, 16, 48, LIMESTONE)
        draw_tree(draw, -78, -68, 14, 0.72)
        draw_tree(draw, 76, 60, 14, 0.68)

    elif archetype == "sewer":
        draw_plinth(draw, LIMESTONE, 224, 196, 14)
        # Cutaway stone masonry block showing clean vaulted sewer tunnel
        box(draw, -96, -64, 14, 192, 124, 66, LIMESTONE)
        box(draw, -96, -64, 80, 192, 124, 14, SANDSTONE)
        # Tunnel opening on front-left
        draw_door(draw, -36, 60, 14, 72, 48, "left")
        box(draw, -30, 56, 16, 60, 12, 8, WATER, outline=None)
        # Ventilation grate + sluice wheel
        box(draw, -24, -22, 94, 48, 44, 12, BRONZE)
        cylinder(draw, 58, -14, 94, 18, 22, LIMESTONE)

    return base.resize((FINAL_SIZE, FINAL_SIZE), Image.Resampling.LANCZOS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    UI_MANIFEST.parent.mkdir(parents=True, exist_ok=True)

    # Verify inventory completeness against live rule tables
    rule_buildings = set(BASIC_BUILDINGS) | set(UNIQUE_BUILDINGS) | set(PROJECTS) | set(DISEASE_BUILDINGS)
    # Preserve the hand-authored Maya releases when rebuilding the procedural set.
    custom = {"Observatorium": ("observatorium", "✦"), "Stufenpyramide": ("stufenpyramide", "▲")}
    spec_buildings = {name for name, *_ in BUILDING_SPECS} | set(custom)
    missing_b = rule_buildings - spec_buildings
    extra_b = spec_buildings - rule_buildings
    if missing_b or extra_b:
        raise SystemExit(f"Building inventory mismatch! missing={missing_b} extra={extra_b}")

    rule_wonders = set(WONDERS) | set(MONUMENTS)
    spec_wonders = {name for name, *_ in WONDER_SPECS}
    missing_w = rule_wonders - spec_wonders
    extra_w = spec_wonders - rule_wonders
    if missing_w or extra_w:
        raise SystemExit(f"Wonder inventory mismatch! missing={missing_w} extra={extra_w}")

    asset_manifest = json.loads(ASSET_MANIFEST.read_text("utf8"))
    images_section = asset_manifest.setdefault("images", {})
    ui_entries: dict[str, dict] = {}
    for name, (slug, icon) in custom.items():
        rel = f"maya/{slug}.webp"
        if not (ROOT / "assets" / "images" / rel).is_file():
            raise SystemExit(f"Missing Maya artwork: {rel}")
        images_section[f"maya-{slug}"] = {"file": rel}
        ui_entries[name] = dict(id=name, slug=slug, kind="Sondergebäude",
                                path=f"/assets/images/{rel}", monumental=False, icon=icon)

    for name, slug, kind, archetype, icon in BUILDING_SPECS:
        out_path = OUT_DIR / f"{slug}.webp"
        img = render_archetype(archetype)
        img.save(out_path, "WEBP", quality=90, method=6)
        rel = f"buildings/{slug}.webp"
        images_section[f"building-{slug}"] = {"file": rel}
        ui_entries[name] = {
            "id": name,
            "slug": slug,
            "kind": kind,
            "path": f"/assets/images/{rel}",
            "monumental": False,
            "icon": icon,
        }

    for name, slug, kind, path, icon in WONDER_SPECS:
        ui_entries[name] = {
            "id": name,
            "slug": slug,
            "kind": kind,
            "path": path,
            "monumental": True,
            "icon": icon,
        }

    ASSET_MANIFEST.write_text(json.dumps(asset_manifest, indent=2, ensure_ascii=False) + "\n", "utf8")
    ui_doc = {
        "schema_version": 1,
        "style_guide": {
            "perspective": "3/4-isometric",
            "backdrop": "slate-blue/petrol (#0c1724 -> #223c54)",
            "materials": ["limestone", "sandstone", "terracotta", "clay", "cedar", "bronze", "water", "foliage"],
            "wonders": "monumental proportions with antique gold/ivory highlights",
            "constraints": "square 256x256 webp, soft ground shadow, no text, no frames, no watermarks",
        },
        "entries": ui_entries,
    }
    UI_MANIFEST.write_text(json.dumps(ui_doc, indent=2, ensure_ascii=False) + "\n", "utf8")
    print(f"Generated {len(BUILDING_SPECS)} building artworks and mapped {len(WONDER_SPECS)} wonders.")


if __name__ == "__main__":
    main()
