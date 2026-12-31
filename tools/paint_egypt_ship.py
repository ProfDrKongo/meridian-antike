#!/usr/bin/env python3
"""Handbemaltes Nil-Boot der Ägypter für Meridian – Antike (prozedural, nur Pillow).

Malt das Sprite assets/images/aegypten-nil-bote.webp (Map-Schlüssel Flussbarke,
UI-Symbol Nil-Bote/Trireme, Fallback der Flotten-Sprites) im Stil der
handgemalten Maya-Einheiten (Civ 3 / AoE II, vgl. assets/images/maya/maya-wache.webp).
Das Licht folgt dem Karten-Sonnenvektor (-19, 26, 11): warmes Hauptlicht von
oben links, kühle Füllung von unten rechts, weiche Kontaktspiegelung auf dem
Wasser des Shaders in ui/world-terrain.js, keine harten Tintenkonturen.

Verwendung:
    python tools/paint_egypt_ship.py --write
    python tools/paint_egypt_ship.py --preview C:/tmp/nilboot.png
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

SS = 3                        # Supersampling
CANVAS = 512
N = CANVAS * SS

SUN = (-0.68, -0.73)          # Bildschirmvektor zum Licht (oben links)
SUN_COLOR = (255, 224, 178)
FILL_COLOR = (50, 58, 76)
SHADOW_COLOR = (30, 24, 28)
HILITE_COLOR = (255, 240, 212)

REPO_ROOT = Path(__file__).resolve().parent.parent
TARGET = REPO_ROOT / "assets" / "images" / "aegypten-nil-bote.webp"


# --------------------------------------------------------------------------- #
# Farbfelder und Masken
# --------------------------------------------------------------------------- #
def lin_grad(w, h, dx, dy):
    """L-Bild 0..255, das zu (dx, dy) hin zunimmt."""
    ang = math.degrees(math.atan2(-dy, dx)) + 90
    d = int(math.hypot(w, h)) + 4
    base = Image.linear_gradient('L').resize((d, d), Image.BILINEAR)
    base = base.rotate(ang, resample=Image.BICUBIC)
    ox, oy = (d - w) // 2, (d - h) // 2
    return base.crop((ox, oy, ox + w, oy + h))


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def shade(c, k):
    """k < 1 dunkler, k > 1 heller."""
    return tuple(max(0, min(255, int(round(v * k)))) for v in c)


def colorize(gray, dark, base, light, mid=0.52):
    return ImageOps.colorize(gray, black=dark, white=light, mid=base,
                             midpoint=int(round(mid * 255)))


def glaze(image, alpha_field, color):
    layer = Image.new('RGBA', image.size, color + (0,))
    layer.putalpha(alpha_field)
    return Image.alpha_composite(image, layer)


def _gain(field, factor, mask=None):
    field = field.point(lambda v: min(255, int(v * factor)))
    return ImageChops.multiply(field, mask) if mask is not None else field


def catmull(points, closed=True, steps=14):
    p = list(points)
    n = len(p)
    out = []
    for i in (range(n) if closed else range(n - 1)):
        p0 = p[(i - 1) % n] if closed else p[max(i - 1, 0)]
        p1 = p[i % n]
        p2 = p[(i + 1) % n] if closed else p[min(i + 1, n - 1)]
        p3 = p[(i + 2) % n] if closed else p[min(i + 2, n - 1)]
        for s in range(steps):
            t = s / steps
            t2, t3 = t * t, t * t * t
            out.append((
                0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
                       + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
                       + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)))
    if not closed:
        out.append(p[-1])
    return out


def _scale(points):
    return [(x * SS, y * SS) for x, y in points]


def curve(points, steps=18):
    """Offene Kurve durch die Stuetzpunkte, fuer Baender und Beschlaege."""
    return catmull(points, False, steps)


def poly(points, smooth=True, steps=14):
    pts = catmull(points, True, steps) if smooth and len(points) > 2 else list(points)
    mask = Image.new('L', (N, N), 0)
    ImageDraw.Draw(mask).polygon(_scale(pts), fill=255)
    return mask


def stroke(points, width, smooth=True, soften=0.0):
    pts = catmull(points, False) if smooth and len(points) > 2 else list(points)
    mask = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(mask)
    d.line(_scale(pts), fill=255, width=max(1, int(round(width * SS))), joint='curve')
    r = width * SS / 2.0
    for x, y in (pts[0], pts[-1]):
        d.ellipse([x * SS - r, y * SS - r, x * SS + r, y * SS + r], fill=255)
    if soften:
        mask = mask.filter(ImageFilter.GaussianBlur(soften * SS))
    return mask


def ellipse(cx, cy, rx, ry, angle=0.0):
    mask = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(mask)
    if angle:
        ca, sa = math.cos(angle), math.sin(angle)
        pts = []
        for i in range(90):
            a = 2 * math.pi * i / 90
            x, y = rx * math.cos(a), ry * math.sin(a)
            pts.append(((cx + x * ca - y * sa) * SS, (cy + x * sa + y * ca) * SS))
        d.polygon(pts, fill=255)
    else:
        d.ellipse([(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS], fill=255)
    return mask


def annulus(cx, cy, outer, inner, angle=0.0):
    return ImageChops.subtract(ellipse(cx, cy, outer[0], outer[1], angle),
                               ellipse(cx, cy, inner[0], inner[1], angle))


def limb_mask(*segments):
    """Verjuengte Kapselkette: Segmente sind (Punkt A, Punkt B, Breite A, Breite B)."""
    mask = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(mask)
    for a, b, wa, wb in segments:
        ax, ay = a[0] * SS, a[1] * SS
        bx, by = b[0] * SS, b[1] * SS
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / length, dx / length
        ra, rb = wa * SS / 2.0, wb * SS / 2.0
        d.polygon([(ax + nx * ra, ay + ny * ra), (bx + nx * rb, by + ny * rb),
                   (bx - nx * rb, by - ny * rb), (ax - nx * ra, ay - ny * ra)], fill=255)
        d.ellipse([ax - ra, ay - ra, ax + ra, ay + ra], fill=255)
        d.ellipse([bx - rb, by - rb, bx + rb, by + rb], fill=255)
    return mask


def perp_grad(a, b):
    """Querrichtung entlang eines Glieds, zur Sonnenseite zeigend."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dy) or 1.0
    px, py = -dy / length, dx / length
    if px * SUN[0] + py * SUN[1] < 0:
        px, py = -px, -py
    return (px, py)


# --------------------------------------------------------------------------- #
# Pinselarbeit und Volumen
# --------------------------------------------------------------------------- #
_noise_cache = {}


def brush(angle=0.0, stretch=1.0):
    """Laengliches Wertrauschen: liest sich als breite Pinselstriche."""
    key = (round(angle, 1), round(stretch, 2))
    if key in _noise_cache:
        return _noise_cache[key]
    wx = max(3, int(N / 34))
    wy = max(3, int(N / (34 * 5.5 * stretch)))
    small = Image.effect_noise((wx, wy), 54)
    grain = small.resize((N, N), Image.BICUBIC).rotate(angle, resample=Image.BICUBIC)
    grain = grain.filter(ImageFilter.GaussianBlur(0.8 * SS))
    _noise_cache[key] = grain
    return grain


def bevel(mask, reach=4.5, blur=5.5, gain=2.6):
    soft = mask.filter(ImageFilter.GaussianBlur(blur * SS))
    dx, dy = SUN[0] * reach * SS, SUN[1] * reach * SS
    toward = ImageChops.offset(soft, int(round(dx)), int(round(dy)))
    away = ImageChops.offset(soft, -int(round(dx)), -int(round(dy)))
    lit = ImageChops.subtract(toward, away).filter(ImageFilter.GaussianBlur(blur * SS * 0.7))
    dark = ImageChops.subtract(away, toward).filter(ImageFilter.GaussianBlur(blur * SS * 0.7))
    return _gain(lit, gain, mask), _gain(dark, gain, mask)


def glow(mask, cx, cy, rx, ry, strength=1.0):
    blob = ellipse(cx, cy, rx, ry).filter(
        ImageFilter.GaussianBlur(max(rx, ry) * 0.5 * SS))
    return _gain(ImageChops.multiply(blob, mask), strength)


def cast(mask, dx, dy, blur, strength=0.26):
    shadow = mask.filter(ImageFilter.GaussianBlur(blur * SS))
    shadow = ImageChops.offset(shadow, int(round(dx * SS)), int(round(dy * SS)))
    return _gain(shadow, strength)


def paint(canvas, mask, dark, base, light, grad=None, mid=0.52, bev=1.0,
          reach=4.5, blur=5.5, gain=2.6, tex=None, cut=None, shadow=None):
    """Eine Form malen: Farbverlauf, weiches Volumen, Pinselglasur."""
    if cut is not None:
        mask = ImageChops.multiply(mask, cut)
    if shadow is not None:
        dx, dy, soft, strength = shadow
        canvas = glaze(canvas, cast(mask, dx, dy, soft, strength), SHADOW_COLOR)
    gx, gy = grad if grad else SUN
    ramp = lin_grad(N, N, gx, gy)
    part = colorize(ramp, dark, base, light, mid=mid).convert('RGBA')
    part.putalpha(mask)
    if bev:
        lit, drk = bevel(mask, reach=reach, blur=blur, gain=gain)
        part = glaze(part, _gain(lit, 0.38 * bev, mask), SUN_COLOR)
        part = glaze(part, _gain(drk, 0.52 * bev, mask), FILL_COLOR)
    if tex:
        angle, strength, stretch = tex
        grain = brush(angle, stretch)
        part = glaze(part, _gain(grain.point(lambda v: max(0, v - 148)), 0.62 * strength, mask),
                     HILITE_COLOR)
        part = glaze(part, _gain(grain.point(lambda v: max(0, 108 - v)), 0.80 * strength, mask),
                     SHADOW_COLOR)
    return Image.alpha_composite(canvas, part)


def coat(canvas, mask, field, color, gain=1.0):
    """Farbe durch ein Feld glasieren, auf die Silhouette beschnitten."""
    alpha = ImageChops.multiply(mask, _gain(field, gain))
    return glaze(canvas, alpha, color)


def weave(canvas, mask, color, alpha=0.30, step=4.0, angle=0.0):
    """Feine Faeden fuer Gewebe, Matte und Seil."""
    lines = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(lines)
    step_px = max(2, int(step * SS))
    for y in range(0, N, step_px):
        d.line([(0, y), (N, y)], fill=255, width=max(1, int(0.9 * SS)))
    if angle:
        lines = lines.rotate(angle, resample=Image.BICUBIC)
    lines = lines.filter(ImageFilter.GaussianBlur(0.4 * SS))
    return glaze(canvas, _gain(ImageChops.multiply(lines, mask), alpha), color)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)



# --------------------------------------------------------------------------- #
# Palette: Papyrus, Zeder, Leinen, aegyptisches Blau und Rotocker
# --------------------------------------------------------------------------- #
SKIN = dict(dark=(66, 32, 20), base=(172, 100, 58), light=(236, 176, 120))
SKIN_DEEP = dict(dark=(40, 20, 14), base=(100, 54, 32), light=(164, 106, 70))
LINEN = dict(dark=(96, 84, 64), base=(208, 192, 158), light=(252, 244, 222))
RED_OCHRE = dict(dark=(88, 30, 22), base=(176, 68, 40), light=(238, 146, 96))
TEAL = dict(dark=(8, 56, 66), base=(38, 142, 138), light=(168, 230, 220))
NEMES = dict(dark=(14, 44, 72), base=(42, 100, 142), light=(152, 198, 224))
GOLD = dict(dark=(104, 64, 14), base=(206, 150, 58), light=(252, 226, 146))
PAPYRUS = dict(dark=(84, 52, 18), base=(196, 148, 68), light=(250, 222, 144))
PAPYRUS_LIT = dict(dark=(112, 78, 30), base=(226, 186, 108), light=(255, 238, 186))
CEDAR = dict(dark=(62, 36, 20), base=(146, 94, 50), light=(222, 170, 108))
DECK = dict(dark=(48, 34, 20), base=(132, 96, 52), light=(206, 166, 100))
TERRA = dict(dark=(82, 36, 24), base=(172, 86, 52), light=(238, 164, 112))
BRONZE = dict(dark=(70, 50, 22), base=(170, 128, 60), light=(248, 216, 144))
ROPE = dict(dark=(72, 60, 42), base=(160, 140, 106), light=(228, 212, 180))
LASH = dict(dark=(8, 50, 60), base=(32, 120, 118), light=(140, 206, 198))
HAIR = dict(dark=(12, 10, 14), base=(38, 32, 32), light=(102, 86, 72))
LEATHER_WRAP = dict(dark=(48, 28, 18), base=(110, 70, 44), light=(176, 128, 86))

# Wasser des Kartenshaders (ui/world-terrain.js): Tuerkis, Tiefblau, Nilgruen.
WATER_DEEP = (10, 62, 96)
WATER_TEAL = (34, 150, 166)
WATER_FOAM = (214, 244, 244)
WATER_GLEAM = (255, 228, 168)
WATER_NILE = (126, 186, 108)


# --------------------------------------------------------------------------- #
# Rumpflinien (512er Raum, nach rechts zeigender Bug)
# --------------------------------------------------------------------------- #
NEAR_GUNWALE = [(108, 344), (150, 380), (206, 402), (268, 410), (332, 402), (386, 380), (428, 352)]
KEEL = [(116, 368), (138, 420), (188, 452), (262, 466), (330, 460), (386, 434), (430, 378)]
FAR_GUNWALE = [(126, 314), (170, 336), (230, 348), (292, 344), (348, 328), (396, 306)]


def body_mask():
    """Ganze Rumpfsilhouette: fernere Reling oben, Kiel unten."""
    return poly(FAR_GUNWALE + KEEL[::-1])


def deck_mask():
    return ImageChops.multiply(poly(FAR_GUNWALE + NEAR_GUNWALE[::-1]), body_mask())


def flank_mask():
    return ImageChops.multiply(poly(NEAR_GUNWALE + KEEL[::-1]), body_mask())


def water_line(upper, lower, x):
    """Nullt die obere und untere Kurve an einer Stelle x (fuer Baender)."""
    def y_of(points):
        pts = curve(points, 22)
        best = min(pts, key=lambda p: abs(p[0] - x))
        return best[1]
    return y_of(upper), y_of(lower)


# --------------------------------------------------------------------------- #
# Wasser: Kontaktspiegelung, Kielwasser und Glanz (alles unter Alpha 128)
# --------------------------------------------------------------------------- #
def water(canvas):
    # weicher Schatten unter dem Rumpf, in der Tiefe des Shaders
    pool = ellipse(272, 462, 204, 27).filter(ImageFilter.GaussianBlur(16 * SS))
    canvas = glaze(canvas, _gain(pool, 0.34), WATER_DEEP)
    hollow = ellipse(272, 462, 140, 12).filter(ImageFilter.GaussianBlur(7 * SS))
    canvas = glaze(canvas, _gain(hollow, 0.36), WATER_DEEP)
    # gespiegelter Rumpf: warmer Ocker im Wasser, weich aufgeloest
    mirror = poly(NEAR_GUNWALE[::-1] + [(160, 486), (266, 494), (372, 482), (432, 462)])
    mirror = ImageChops.multiply(mirror, ellipse(272, 474, 226, 32).filter(
        ImageFilter.GaussianBlur(9 * SS))).filter(ImageFilter.GaussianBlur(9 * SS))
    canvas = glaze(canvas, _gain(mirror, 0.17), PAPYRUS['base'])
    # Kielwasser: Schaumkante am Rumpf, nach achtern breiter
    foam = stroke([(130, 434), (192, 462), (262, 474), (332, 468), (392, 442)], 7.0, soften=2.6)
    canvas = glaze(canvas, _gain(foam, 0.40), WATER_FOAM)
    # Wellenlinien rechts und links des Rumpfes
    for pts, width, strength, color in (
            ([(30, 452), (88, 464), (120, 456)], 5.0, 0.30, WATER_TEAL),
            ([(124, 482), (206, 492), (288, 486)], 5.5, 0.26, WATER_TEAL),
            ([(302, 474), (388, 472), (466, 448)], 5.0, 0.28, WATER_TEAL),
            ([(392, 428), (448, 420), (490, 398)], 4.0, 0.22, WATER_FOAM)):
        wave = stroke(pts, width, soften=1.4)
        canvas = glaze(canvas, _gain(wave, strength), color)
    # Sonnenglanz auf der Lichtseite und ein Hauch Nilgruen am Heck
    gleam = ellipse(156, 452, 44, 7).filter(ImageFilter.GaussianBlur(6 * SS))
    canvas = glaze(canvas, _gain(gleam, 0.30), WATER_GLEAM)
    gleam = ellipse(352, 442, 30, 5).filter(ImageFilter.GaussianBlur(5 * SS))
    canvas = glaze(canvas, _gain(gleam, 0.20), WATER_GLEAM)
    nile = ellipse(72, 456, 52, 12).filter(ImageFilter.GaussianBlur(10 * SS))
    canvas = glaze(canvas, _gain(nile, 0.16), WATER_NILE)
    return canvas




def lens_points(base, tip, bend, width, steps=16):
    """Gekruemmte Linsenform (Blatt, Papyrusdolde, Segel) plus Mittellinie."""
    bx, by = base
    tx, ty = tip
    mx, my = (bx + tx) / 2.0, (by + ty) / 2.0
    dx, dy = tx - bx, ty - by
    length = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / length, dx / length
    cx, cy = mx + nx * bend, my + ny * bend

    def point(t):
        u = 1 - t
        return (u * u * bx + 2 * u * t * cx + t * t * tx,
                u * u * by + 2 * u * t * cy + t * t * ty)

    centre, left, right = [], [], []
    for i in range(steps + 1):
        t = i / steps
        x, y = point(t)
        x0, y0 = point(min(1.0, t + 0.02))
        x1, y1 = point(max(0.0, t - 0.02))
        ddx, ddy = x0 - x1, y0 - y1
        dl = math.hypot(ddx, ddy) or 1.0
        ox, oy = -ddy / dl, ddx / dl
        half = width * (math.sin(math.pi * (t ** 0.78)) ** 0.72) / 2.0
        centre.append((x, y))
        left.append((x + ox * half, y + oy * half))
        right.append((x - ox * half, y - oy * half))
    return left + right[::-1], centre


def leaf(canvas, base, tip, bend, width, palette, shadow=(1.2, 1.6, 3.5, 0.20)):
    """Ein Papyrusdolden- oder Lotosblatt mit Mittelrippe."""
    outline, centre = lens_points(base, tip, bend, width)
    mask = poly(outline, smooth=False)
    if shadow:
        dx, dy, soft, strength = shadow
        canvas = glaze(canvas, cast(mask, dx, dy, soft, strength), SHADOW_COLOR)
    canvas = paint(canvas, mask, palette['dark'], palette['base'], palette['light'],
                   grad=perp_grad(base, tip), mid=0.48, bev=0.85, reach=3.2, blur=4.0,
                   gain=2.4, tex=(math.degrees(math.atan2(tip[1] - base[1], tip[0] - base[0])),
                                   0.5, 1.4))
    vein = stroke(centre, max(1.0, width * 0.12), soften=0.35)
    canvas = glaze(canvas, _gain(ImageChops.multiply(vein, mask), 0.44),
                   shade(palette['light'], 1.06))
    return canvas


def papyrus_fan(canvas, base, angle, length, spread=0.95, count=7, palette=PAPYRUS_LIT):
    """Aufgefaecherte Papyrusdolde am Bootsende."""
    for i in range(count):
        t = i / (count - 1) - 0.5
        a = angle + t * spread
        ln = length * (1.0 - 0.30 * abs(t) * 2)
        tip = (base[0] + math.cos(a) * ln, base[1] + math.sin(a) * ln)
        bend = (2.4 if i % 2 else -2.4) * (0.4 + abs(t)) + t * 3.0
        width = 16.0 - 2.0 * abs(t) * 2
        canvas = leaf(canvas, base, tip, bend, width, palette,
                      (1.4, 1.8, 3.8, 0.24 if i % 2 else 0.16))
    return canvas


def lash(canvas, centre, direction, half, width=9.0, palette=TEAL, shadow=(1.0, 1.4, 2.6, 0.26)):
    """Bindung quer ueber einen Stamm oder Rumpf."""
    dx, dy = direction
    length = math.hypot(dx, dy) or 1.0
    dx, dy = dx / length, dy / length
    a = (centre[0] - dx * half, centre[1] - dy * half)
    b = (centre[0] + dx * half, centre[1] + dy * half)
    mask = limb_mask((a, b, width, width))
    return paint(canvas, mask, palette['dark'], palette['base'], palette['light'],
                 grad=perp_grad(a, b), mid=0.5, bev=0.85, reach=2.2, blur=2.6, gain=2.2,
                 shadow=shadow)


def post(canvas, chain, fan_angle, fan_len, bands=()):
    """Aufstrebender Bootsstamm mit Faserung, Bindungen und Papyrusdolde."""
    mask = limb_mask(*chain)
    a, b = chain[0][0], chain[-1][1]
    canvas = paint(canvas, mask, PAPYRUS['dark'], PAPYRUS['base'], PAPYRUS['light'],
                   grad=perp_grad(a, b), mid=0.5, bev=0.95, reach=6.0, blur=7.0, gain=2.4,
                   tex=(76.0, 0.75, 1.7), shadow=(2.2, 2.8, 6.5, 0.24))
    for shift, strength in ((3.0, 0.34), (-3.0, 0.26)):
        fibre = stroke([(lerp(a, b, 0.16)[0] + shift, lerp(a, b, 0.16)[1]),
                        (lerp(a, b, 0.60)[0] + shift, lerp(a, b, 0.60)[1]),
                        (lerp(a, b, 0.88)[0] + shift * 0.5, lerp(a, b, 0.88)[1])],
                       1.8, soften=0.7)
        canvas = glaze(canvas, _gain(ImageChops.multiply(fibre, mask), strength), PAPYRUS['dark'])
    for centre, direction, half in bands:
        canvas = lash(canvas, centre, direction, half, 8.5, LASH)
    base = chain[-1][1]
    canvas = papyrus_fan(canvas, base, fan_angle, fan_len, spread=0.84, count=7)
    canvas = lash(canvas, (base[0] - math.cos(fan_angle) * 3, base[1] - math.sin(fan_angle) * 3),
                  (math.cos(fan_angle + 1.57), math.sin(fan_angle + 1.57)), 14.0, 8.0, ROPE,
                  (1.4, 1.8, 3.0, 0.30))
    return canvas


def stern_post(canvas):
    chain = [((132, 356), (114, 328), 38, 30), ((114, 328), (104, 300), 30, 23),
             ((104, 300), (100, 274), 23, 17)]
    return post(canvas, chain, math.radians(252), 38,
                bands=[((121, 338), (0.94, -0.34), 17), ((106, 308), (0.98, 0.2), 13)])


def bow_post(canvas):
    chain = [((414, 352), (428, 326), 36, 28), ((428, 326), (437, 300), 28, 21),
             ((437, 300), (441, 276), 21, 16)]
    return post(canvas, chain, math.radians(-58), 36,
                bands=[((421, 339), (0.87, 0.5), 16), ((436, 308), (0.96, 0.28), 12)])


# --------------------------------------------------------------------------- #
# Rumpf: Deck, Aussenflaeche, Zierband, Rails
# --------------------------------------------------------------------------- #
def hull_body(canvas):
    """Grundflaeche des Rumpfes: gebuendelte Papyrusstengel von Reling zu Kiel."""
    mask = body_mask()
    canvas = paint(canvas, mask, PAPYRUS['dark'], PAPYRUS['base'], PAPYRUS['light'],
                   grad=(-0.4, -0.92), mid=0.5, bev=1.0, reach=8.0, blur=9.0, gain=2.4,
                   tex=(68.0, 0.7, 2.4), shadow=(2.4, 3.0, 7.0, 0.26))
    for offset, strength in ((12, 0.26), (26, 0.22)):
        line = stroke([(x, y - offset) for x, y in curve(KEEL, 14)[2:-2]], 2.4, soften=1.0)
        canvas = glaze(canvas, _gain(ImageChops.multiply(line, mask), strength), PAPYRUS['dark'])
    return canvas


def deck(canvas):
    mask = deck_mask()
    canvas = paint(canvas, mask, DECK['dark'], DECK['base'], DECK['light'],
                   grad=(0.1, -1.0), mid=0.42, bev=0.9, reach=6.0, blur=7.0, gain=2.2,
                   tex=(84.0, 0.55, 2.0), shadow=(1.6, 2.0, 5.0, 0.18))
    # Querbohlen: dunkle Faeden quer ueber das Deck
    for t in range(1, 8):
        x = 148 + t * 34
        top, bottom = water_line(FAR_GUNWALE, NEAR_GUNWALE, x)
        seam = stroke([(x - 4, top + 5), (x + 1, (top + bottom) / 2), (x - 4, bottom - 5)],
                      1.8, soften=0.7)
        canvas = glaze(canvas, _gain(ImageChops.multiply(seam, mask), 0.40), DECK['dark'])
    # Licht vom Bug, Schatten unter der fernen Reling
    canvas = glaze(canvas, glow(mask, 208, 364, 72, 24, 0.26), SUN_COLOR)
    canvas = coat(canvas, mask, lin_grad(N, N, 0.12, -1.0), SHADOW_COLOR, 0.32)
    return canvas


def flank(canvas):
    mask = flank_mask()
    canvas = paint(canvas, mask, PAPYRUS['dark'], PAPYRUS['base'], PAPYRUS['light'],
                   grad=(-0.52, -0.85), mid=0.46, bev=1.0, reach=8.0, blur=9.0, gain=2.4,
                   tex=(68.0, 0.7, 2.4))
    # Faserlinien laengs des Rumpfes unterhalb des Zierbandes
    for offset, strength in ((30, 0.26), (40, 0.20)):
        line = stroke([(x, y - offset) for x, y in curve(KEEL, 14)[2:-2]], 2.2, soften=1.0)
        canvas = glaze(canvas, _gain(ImageChops.multiply(line, mask), strength), PAPYRUS['dark'])
    # Zierband unter der Reling: Rotocker, Leinen und Tuerkis im Wechsel
    rail = curve(NEAR_GUNWALE, 26)
    step = 3
    palette = (RED_OCHRE, LINEN, TEAL, GOLD)
    for i in range(0, len(rail) - step, step):
        a, b = rail[i], rail[i + step]
        if not 100 < a[0] < 420:
            continue
        block = poly([(a[0], a[1] + 9), (b[0], b[1] + 9),
                      (b[0], b[1] + 19), (a[0], a[1] + 19)], smooth=False)
        pal = palette[(i // step) % len(palette)]
        tone = shade(pal['base'], 0.84) if pal is LINEN else pal['base']
        canvas = glaze(canvas, _gain(ImageChops.multiply(block, mask), 0.58), tone)
        canvas = glaze(canvas, _gain(ImageChops.multiply(
            stroke([(a[0] + 2, a[1] + 14), (b[0] - 2, b[1] + 14)], 3.4, soften=0.8), block), 0.20),
            pal['light'])
    # Kiel: kuehle Unterseite und dunkler Wasseransatz
    canvas = coat(canvas, mask, lin_grad(N, N, 0.05, 1.0), FILL_COLOR, 0.36)
    keel_shadow = stroke(curve(KEEL, 16), 14.0, soften=3.0)
    canvas = glaze(canvas, _gain(ImageChops.multiply(keel_shadow, mask), 0.36), SHADOW_COLOR)
    return canvas


def bindings(canvas):
    """Senkrechte Papyrusbindungen ueber die Rumpfflaeche."""
    for x in (140, 190, 240, 292, 342, 392):
        top, bottom = water_line(NEAR_GUNWALE, KEEL, x)
        centre = (x + 2, (top + bottom) / 2)
        canvas = lash(canvas, centre, (0.24, 1.0), (bottom - top) / 2 - 4, 8.5, LASH,
                      (1.4, 1.8, 3.2, 0.28))
    return canvas


def far_rail(canvas):
    """Ferne Reling: liegt hinter allem, was im Boot steht."""
    mask = stroke(curve(FAR_GUNWALE, 20), 8.0, soften=0.4)
    return paint(canvas, mask, CEDAR['dark'], shade(CEDAR['base'], 0.84), CEDAR['base'],
                 grad=(-0.4, -0.92), mid=0.62, bev=0.85, reach=2.4, blur=2.8, gain=2.2,
                 tex=(80.0, 0.45, 3.0), shadow=(1.2, 1.6, 3.0, 0.22))


def near_rail(canvas):
    mask = stroke(curve(NEAR_GUNWALE, 20), 9.0, soften=0.4)
    return paint(canvas, mask, CEDAR['dark'], CEDAR['base'], CEDAR['light'],
                 grad=(-0.5, -0.86), mid=0.5, bev=0.9, reach=2.6, blur=3.0, gain=2.4,
                 tex=(80.0, 0.5, 3.0), shadow=(1.6, 2.2, 3.6, 0.26))




# --------------------------------------------------------------------------- #
# Ladung und Steuerpaddel
# --------------------------------------------------------------------------- #
def jar(canvas, cx, cy, rx, ry):
    """Tonamphore mit Henkeln und Zierband."""
    body = poly([(cx - rx * 0.62, cy - ry), (cx + rx * 0.62, cy - ry),
                 (cx + rx, cy - ry * 0.1), (cx + rx * 0.72, cy + ry * 0.72),
                 (cx, cy + ry), (cx - rx * 0.72, cy + ry * 0.72),
                 (cx - rx, cy - ry * 0.1)])
    canvas = paint(canvas, body, TERRA['dark'], TERRA['base'], TERRA['light'],
                   grad=(-0.66, -0.75), mid=0.50, bev=1.0, reach=4.0, blur=4.6, gain=2.4,
                   tex=(86.0, 0.35, 1.2), shadow=(1.8, 2.2, 4.0, 0.30))
    neck = limb_mask(((cx, cy - ry + 2), (cx, cy - ry - ry * 0.42), rx * 0.62, rx * 0.52))
    canvas = paint(canvas, neck, TERRA['dark'], TERRA['base'], TERRA['light'],
                   grad=(-0.66, -0.75), mid=0.5, bev=0.8, reach=2.0, blur=2.4, gain=2.2)
    rim = ellipse(cx, cy - ry - ry * 0.46, rx * 0.62, ry * 0.18)
    canvas = paint(canvas, rim, TERRA['dark'], shade(TERRA['base'], 0.9), TERRA['light'],
                   grad=SUN, mid=0.5, bev=0.9, reach=1.8, blur=2.0, gain=2.2)
    for side in (-1, 1):
        handle = limb_mask(((cx + side * rx * 0.60, cy - ry * 0.88),
                            (cx + side * rx * 0.96, cy - ry * 0.54),
                            rx * 0.30, rx * 0.26),
                           ((cx + side * rx * 0.96, cy - ry * 0.54),
                            (cx + side * rx * 0.82, cy - ry * 0.14),
                            rx * 0.26, rx * 0.20))
        canvas = paint(canvas, handle, TERRA['dark'], TERRA['base'], TERRA['light'],
                       grad=SUN, mid=0.5, bev=0.7, reach=1.6, blur=1.8, gain=2.0,
                       shadow=(1.0, 1.4, 2.4, 0.24))
    for y, colour in ((cy - ry * 0.18, TEAL['base']), (cy + ry * 0.28, LINEN['base'])):
        band = stroke([(cx - rx, y), (cx, y + ry * 0.1), (cx + rx, y)], ry * 0.16, soften=0.5)
        canvas = glaze(canvas, _gain(ImageChops.multiply(band, body), 0.62), colour)
    canvas = glaze(canvas, glow(body, cx - rx * 0.36, cy - ry * 0.30, rx * 0.38, ry * 0.30, 0.42),
                   SUN_COLOR)
    return canvas


def basket(canvas, cx, cy, rx, ry):
    body = poly([(cx - rx, cy - ry * 0.7), (cx, cy - ry), (cx + rx, cy - ry * 0.7),
                 (cx + rx * 0.8, cy + ry * 0.5), (cx, cy + ry), (cx - rx * 0.8, cy + ry * 0.5)])
    canvas = paint(canvas, body, DECK['dark'], DECK['base'], DECK['light'],
                   grad=(-0.6, -0.8), mid=0.52, bev=0.95, reach=3.4, blur=4.0, gain=2.3,
                   tex=(20.0, 0.7, 1.2), shadow=(1.6, 2.0, 3.6, 0.28))
    canvas = weave(canvas, body, shade(DECK['dark'], 0.70), 0.30, 4.4, 0.0)
    canvas = weave(canvas, body, shade(DECK['light'], 1.06), 0.17, 4.4, 90.0)
    rim = stroke([(cx - rx, cy - ry * 0.66), (cx, cy - ry * 0.96), (cx + rx, cy - ry * 0.66)],
                 ry * 0.30, soften=0.4)
    canvas = paint(canvas, rim, DECK['dark'], DECK['base'], DECK['light'], grad=SUN, mid=0.5,
                   bev=0.8, reach=2.0, blur=2.4, gain=2.2, shadow=(1.0, 1.4, 2.4, 0.26))
    return canvas


def scroll(canvas, a, b):
    """Versiegelte Papyrusrolle mit Bronzekappen, wie im 3D-Modell des Nil-Boots."""
    body = limb_mask((a, b, 15, 14))
    canvas = paint(canvas, body, LINEN['dark'], LINEN['base'], LINEN['light'],
                   grad=perp_grad(a, b), mid=0.5, bev=0.95, reach=2.6, blur=3.0, gain=2.3,
                   tex=(104.0, 0.5, 2.0), shadow=(1.6, 2.0, 3.4, 0.28))
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy) or 1.0
    ux, uy = dx / ln, dy / ln
    for t, w in ((0.10, 17), (0.92, 16)):
        cx, cy = a[0] + dx * t, a[1] + dy * t
        cap = limb_mask(((cx - ux * 4, cy - uy * 4), (cx + ux * 4, cy + uy * 4), w, w))
        canvas = paint(canvas, cap, BRONZE['dark'], BRONZE['base'], BRONZE['light'],
                       grad=perp_grad(a, b), mid=0.5, bev=0.85, reach=2.0, blur=2.4, gain=2.4,
                       shadow=(0.8, 1.2, 2.0, 0.24))
    seal = limb_mask(((a[0] + dx * 0.44, a[1] + dy * 0.44),
                      (a[0] + dx * 0.52, a[1] + dy * 0.52), 16, 16))
    canvas = glaze(canvas, _gain(ImageChops.multiply(seal, body), 0.58), RED_OCHRE['base'])
    return canvas


def cargo(canvas):
    # Korb mit Nilwaren, Matte und Amphoren liegen achter dem Spaeher im Boot
    canvas = basket(canvas, 160, 376, 15, 11)
    mat_a, mat_b = (190, 388), (232, 379)
    mat = limb_mask((mat_a, mat_b, 16, 15))
    canvas = paint(canvas, mat, LINEN['dark'], LINEN['base'], LINEN['light'],
                   grad=perp_grad(mat_a, mat_b), mid=0.5, bev=0.95, reach=3.0,
                   blur=3.4, gain=2.3, tex=(104.0, 0.6, 2.4), shadow=(1.6, 2.0, 4.0, 0.28))
    for t in (0.32, 0.68):
        canvas = lash(canvas, lerp(mat_a, mat_b, t), (0.19, 0.98), 11.0, 6.0, RED_OCHRE,
                      (0.8, 1.2, 2.0, 0.24))
    canvas = jar(canvas, 254, 372, 15, 20)
    canvas = jar(canvas, 278, 379, 13, 17)
    canvas = scroll(canvas, (358, 380), (390, 368))
    return canvas


def steering_oar(canvas):
    """Steuerpaddel am Heck, Blatt im Wasser."""
    top, bottom = (168, 306), (122, 400)
    wood = dict(dark=shade(CEDAR['dark'], 0.86), base=shade(CEDAR['base'], 0.80),
                light=shade(CEDAR['light'], 0.86))
    shaft = limb_mask((top, bottom, 5.8, 8.6))
    canvas = paint(canvas, shaft, wood['dark'], wood['base'], wood['light'],
                   grad=perp_grad(top, bottom), mid=0.46, bev=0.9, reach=2.0, blur=2.4,
                   gain=2.5, tex=(100.0, 0.6, 2.6), shadow=(1.6, 2.0, 3.8, 0.26))
    grip = limb_mask(((top[0] - 3, top[1] + 17), (top[0] - 6, top[1] + 36), 9.8, 9.8))
    canvas = paint(canvas, grip, LEATHER_WRAP['dark'], LEATHER_WRAP['base'], LEATHER_WRAP['light'],
                   grad=perp_grad(top, bottom), mid=0.5, bev=0.8, reach=1.6, blur=2.0,
                   gain=2.2, shadow=(1.0, 1.4, 2.2, 0.22))
    # schmales, blaetterfoermiges Ruderblatt im Wasser
    outline, _ = lens_points((bottom[0] + 2, bottom[1] - 6), (90, 442), 5.0, 22.0)
    blade = poly(outline, smooth=False)
    canvas = paint(canvas, blade, wood['dark'], wood['base'], wood['light'],
                   grad=perp_grad(bottom, (92, 440)), mid=0.44, bev=0.9, reach=2.4,
                   blur=2.8, gain=2.4, tex=(96.0, 0.5, 2.2), shadow=(1.2, 1.6, 3.0, 0.24))
    canvas = lash(canvas, (147, 358), (0.84, 0.54), 10.0, 6.0, ROPE, (0.8, 1.2, 2.0, 0.26))
    return canvas



# --------------------------------------------------------------------------- #
# Spaeher am Bug: Nemes-Tuch, Leinenkilt, Speer
# --------------------------------------------------------------------------- #
def limb(canvas, points, widths, palette=SKIN, shadow=None, tex=(80.0, 0.6, 1.2)):
    segs = [(points[i], points[i + 1], widths[i], widths[i + 1]) for i in range(len(points) - 1)]
    mask = limb_mask(*segs)
    canvas = paint(canvas, mask, palette['dark'], palette['base'], palette['light'],
                   grad=perp_grad(points[0], points[-1]), mid=0.54, bev=0.9, reach=4.0,
                   blur=4.8, gain=2.5, tex=tex, shadow=shadow)
    return canvas, mask


def sandal(canvas, cx, cy, width=20):
    shape = [(cx - width * 0.9, cy - 3), (cx - width * 0.2, cy - 6), (cx + width * 0.7, cy - 4),
             (cx + width, cy + 2), (cx + width * 0.4, cy + 5), (cx - width * 0.7, cy + 4)]
    mask = poly(shape)
    canvas = paint(canvas, mask, LEATHER_WRAP['dark'], LEATHER_WRAP['base'],
                   LEATHER_WRAP['light'], grad=SUN, mid=0.48, bev=0.85, reach=2.4,
                   blur=2.8, gain=2.2, shadow=(1.0, 1.4, 2.6, 0.30))
    strap = stroke([(cx - width * 0.5, cy - 5), (cx + width * 0.1, cy + 2)], 2.6, soften=0.4)
    canvas = glaze(canvas, _gain(ImageChops.multiply(strap, mask), 0.5), GOLD['base'])
    return canvas


def scout_body(canvas):
    # Beine und Sandalen
    canvas, _ = limb(canvas, [(338, 302), (334, 344), (332, 376)], (21, 15, 13),
                     shadow=(1.4, 1.8, 3.6, 0.24))
    canvas, _ = limb(canvas, [(354, 302), (360, 342), (358, 376)], (21, 15, 13),
                     shadow=(1.4, 1.8, 3.6, 0.24))
    canvas = sandal(canvas, 331, 379, 19)
    canvas = sandal(canvas, 360, 379, 20)

    # Leinenkilt mit Falten und Schurz
    kilt = poly([(328, 252), (364, 252), (370, 288), (372, 322), (350, 344), (320, 336),
                 (316, 300)])
    canvas = paint(canvas, kilt, LINEN['dark'], LINEN['base'], LINEN['light'],
                   grad=(-0.44, -0.9), mid=0.52, bev=0.95, reach=4.5, blur=5.2, gain=2.4,
                   tex=(86.0, 0.8, 1.5), shadow=(2.2, 2.6, 4.6, 0.28))
    for x in (330, 338, 346, 354, 362):
        pleat = stroke([(x, 262), (x - 1, 300), (x - 2, 336)], 3.0, soften=1.0)
        canvas = glaze(canvas, _gain(ImageChops.multiply(pleat, kilt), 0.20), FILL_COLOR)
    apron = poly([(341, 258), (353, 258), (356, 318), (347, 330), (338, 316)])
    canvas = paint(canvas, apron, LINEN['dark'], LINEN['light'], HILITE_COLOR,
                   grad=(-0.4, -0.92), mid=0.55, bev=0.9, reach=3.0, blur=3.4, gain=2.2,
                   shadow=(1.4, 1.8, 3.4, 0.26))
    for line, colour in (([(340, 300), (347, 306), (355, 300)], TEAL['base']),
                         ([(339, 286), (347, 292), (355, 286)], RED_OCHRE['base'])):
        band = stroke(line, 4.0, soften=0.5)
        canvas = glaze(canvas, _gain(ImageChops.multiply(band, apron), 0.68), colour)
    canvas = coat(canvas, kilt, lin_grad(N, N, 0.45, 0.9), FILL_COLOR, 0.22)

    # Brustkorb mit Hals
    torso = poly([(332, 212), (346, 205), (360, 212), (365, 236), (362, 258), (330, 258),
                  (326, 236)])
    canvas = paint(canvas, torso, SKIN['dark'], SKIN['base'], SKIN['light'],
                   grad=(-0.62, -0.78), mid=0.5, bev=1.0, reach=5.0, blur=5.6, gain=2.5,
                   tex=(76.0, 0.4, 1.0), shadow=(1.8, 2.2, 4.6, 0.24))
    canvas = coat(canvas, torso, lin_grad(N, N, 0.42, 0.9), FILL_COLOR, 0.26)
    canvas = glaze(canvas, glow(torso, 336, 224, 12, 14, 0.34), SUN_COLOR)
    for line, strength in (([(338, 240), (346, 243), (356, 240)], 0.28),
                           ([(336, 250), (346, 253), (358, 250)], 0.22)):
        rib = stroke(line, 3.0, soften=1.0)
        canvas = glaze(canvas, _gain(ImageChops.multiply(rib, torso), strength), SKIN_DEEP['base'])
    # Wesekh-Kragen: Gold, Tuerkis und Rotocker
    for pts, width, colour, strength in (
            ([(322, 211), (334, 226), (346, 230), (358, 226), (368, 211)], 10.0, GOLD['base'], 0.82),
            ([(323, 218), (334, 233), (346, 237), (358, 233), (367, 218)], 7.0, TEAL['base'], 0.78),
            ([(325, 225), (335, 240), (346, 243), (357, 240), (366, 225)], 4.6,
             RED_OCHRE['base'], 0.72)):
        collar = stroke(pts, width, soften=0.6)
        canvas = glaze(canvas, _gain(ImageChops.multiply(collar, torso), strength), colour)
    return canvas



def scout_gear(canvas):
    """Speer mit Quaste, rechter Arm und Hand an der Huefte."""
    shaft = limb_mask(((315, 384), (320, 96), 7.0, 5.6))
    canvas = paint(canvas, shaft, CEDAR['dark'], CEDAR['base'], CEDAR['light'],
                   grad=perp_grad((315, 384), (320, 96)), mid=0.5, bev=0.85, reach=2.0,
                   blur=2.4, gain=2.4, tex=(90.0, 0.7, 3.0), shadow=(1.6, 2.0, 3.4, 0.22))
    blade = poly([(320, 100), (311, 86), (313, 72), (322, 56), (331, 72), (330, 86), (324, 100)])
    canvas = paint(canvas, blade, BRONZE['dark'], BRONZE['base'], BRONZE['light'],
                   grad=perp_grad((318, 100), (326, 56)), mid=0.48, bev=1.0, reach=2.6,
                   blur=3.0, gain=2.8, tex=(104.0, 0.4, 1.0), shadow=(1.4, 1.8, 3.0, 0.22))
    ridge = stroke([(320, 98), (322, 78), (323, 60)], 2.2, soften=0.6)
    canvas = glaze(canvas, _gain(ImageChops.multiply(ridge, blade), 0.42), BRONZE['dark'])
    edge = stroke([(313, 88), (314, 72), (322, 57)], 2.2, soften=0.7)
    canvas = glaze(canvas, _gain(ImageChops.multiply(edge, blade), 0.5), HILITE_COLOR)
    canvas = leaf(canvas, (321, 102), (305, 130), 4.0, 10.0, RED_OCHRE, (1.0, 1.4, 2.6, 0.22))
    canvas = leaf(canvas, (323, 104), (319, 134), -3.0, 8.0, TEAL, (1.0, 1.4, 2.6, 0.22))
    # rechter Arm (sonnenabgewandt), Hand an der Huefte
    canvas, arm = limb(canvas, [(359, 218), (369, 256), (365, 294)], (16, 12, 10),
                       shadow=(1.6, 2.0, 4.0, 0.30))
    hand = ellipse(364, 301, 8.0, 8.6)
    canvas = paint(canvas, hand, SKIN['dark'], SKIN['base'], SKIN['light'], grad=SUN, mid=0.48,
                   bev=1.0, reach=3.0, blur=3.4, gain=2.4, shadow=(1.4, 1.8, 3.0, 0.30))
    return canvas


def scout_head(canvas):
    canvas, _ = limb(canvas, [(346, 200), (346, 214)], [15, 16], palette=SKIN_DEEP)
    face = ellipse(346, 175, 15.0, 18.0)
    canvas = paint(canvas, face, SKIN_DEEP['dark'], SKIN['base'], SKIN['light'],
                   grad=(-0.78, -0.62), mid=0.52, bev=1.0, reach=4.0, blur=4.6, gain=2.4,
                   tex=(74.0, 0.22, 1.0))
    canvas = coat(canvas, face, lin_grad(N, N, 0.34, 0.94), FILL_COLOR, 0.30)
    canvas = glaze(canvas, glow(face, 338, 170, 8, 11, 0.38), SUN_COLOR)
    socket = ellipse(352, 178, 7.0, 4.6).filter(ImageFilter.GaussianBlur(2.6 * SS))
    canvas = glaze(canvas, _gain(ImageChops.multiply(socket, face), 0.34), (78, 44, 36))
    cheek = ellipse(352, 186, 6.0, 5.0).filter(ImageFilter.GaussianBlur(2.8 * SS))
    canvas = glaze(canvas, _gain(ImageChops.multiply(cheek, face), 0.24), (170, 88, 64))
    nose = poly([(355, 173), (359.6, 184), (354.4, 187.6), (352.4, 178)])
    canvas = paint(canvas, nose, SKIN['dark'], SKIN['base'], SKIN['light'],
                   grad=(-0.5, -0.86), mid=0.56, bev=0.8, reach=1.2, blur=1.4, gain=1.8)
    under = ellipse(356, 190, 4.6, 2.4).filter(ImageFilter.GaussianBlur(1.8 * SS))
    canvas = glaze(canvas, _gain(ImageChops.multiply(under, face), 0.24), (80, 40, 30))
    canvas = glaze(canvas, _gain(ImageChops.multiply(
        stroke([(341, 186), (346, 190), (353, 190)], 3.4, soften=1.1), face), 0.30),
        SUN_COLOR)
    canvas = paint(canvas, ellipse(351.9, 177.6, 4.2, 2.3), (160, 150, 132), (206, 196, 172),
                   (240, 232, 212), grad=SUN, mid=0.5, bev=0.6, reach=1.0, blur=1.2, gain=1.4)
    canvas = paint(canvas, ellipse(352.8, 177.6, 2.1, 2.1), (26, 18, 16), (44, 29, 22),
                   (92, 62, 42), grad=SUN, mid=0.5, bev=0.0)
    canvas = glaze(canvas, _gain(ellipse(353.6, 176.9, 0.7, 0.6), 0.55), HILITE_COLOR)
    canvas = glaze(canvas, _gain(stroke([(345, 173.2), (351, 171.6), (358, 174.4)], 2.6, soften=0.4),
                                 0.82), (36, 26, 22))
    canvas = glaze(canvas, _gain(stroke([(346, 181), (352, 182), (357, 180)], 1.6, soften=0.5),
                                 0.40), (78, 40, 30))
    canvas = glaze(canvas, _gain(stroke([(349, 194), (356, 194.6)], 2.0, soften=0.4), 0.42),
                   (124, 56, 42))
    canvas = glaze(canvas, _gain(stroke([(346, 200), (356, 202)], 2.6, soften=0.9), 0.20),
                   (62, 30, 24))
    return canvas



def scout_dress(canvas):
    """Nemes-Tuch mit blauen Streifen, Goldstirnband und der Arm am Speer."""
    # Hinterkopf- und Seitenklappe des Tuches, dann die Kappe ueber dem Schaedel
    flag = ellipse(327, 188, 10.0, 27.0)
    cap = ellipse(346, 146, 21.0, 17.0)
    lap_l = limb_mask(((327, 178), (319, 240), 16, 13))
    lap_r = limb_mask(((361, 178), (368, 236), 15, 12))
    nemes = ImageChops.lighter(ImageChops.lighter(flag, cap), ImageChops.lighter(lap_l, lap_r))
    for mask, shadow in ((flag, (1.6, 2.0, 4.0, 0.28)), (lap_l, (1.6, 2.0, 4.0, 0.30)),
                         (lap_r, (1.6, 2.0, 4.0, 0.30)), (cap, (1.4, 1.8, 3.6, 0.26))):
        canvas = glaze(canvas, cast(mask, *shadow), SHADOW_COLOR)
    canvas = paint(canvas, nemes, LINEN['dark'], LINEN['base'], LINEN['light'],
                   grad=(-0.66, -0.75), mid=0.52, bev=1.0, reach=4.0, blur=4.6, gain=2.4,
                   tex=(84.0, 0.5, 1.6))
    stripes = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(stripes)
    for y in range(122, 262, 9):
        d.line([(0, y * SS), (N, (y + 3.2) * SS)], fill=255, width=int(4.6 * SS))
    stripes = stripes.filter(ImageFilter.GaussianBlur(0.45 * SS))
    canvas = glaze(canvas, _gain(ImageChops.multiply(stripes, nemes), 0.86), NEMES['base'])
    canvas = glaze(canvas, _gain(ImageChops.multiply(
        stroke([(322, 196), (330, 190), (332, 160)], 6.0, soften=1.6), nemes), 0.24),
        FILL_COLOR)
    canvas = glaze(canvas, _gain(ImageChops.multiply(
        stroke([(360, 186), (366, 200), (366, 222)], 5.0, soften=1.4), nemes), 0.26),
        FILL_COLOR)
    # Goldstirnband mit Uräus-Scheibe
    band = stroke([(326, 158), (346, 153), (366, 158)], 5.4, soften=0.5)
    canvas = paint(canvas, band, GOLD['dark'], GOLD['base'], GOLD['light'], grad=SUN,
                   mid=0.5, bev=0.85, reach=2.0, blur=2.4, gain=2.2, shadow=(1.0, 1.4, 2.4, 0.22))
    disc = ellipse(346, 148, 4.4, 4.4)
    canvas = paint(canvas, disc, TEAL['dark'], TEAL['base'], TEAL['light'], grad=(-0.7, -0.7),
                   mid=0.5, bev=1.0, reach=1.8, blur=2.0, gain=2.4, shadow=(0.9, 1.2, 2.0, 0.28))
    canvas = glaze(canvas, glow(disc, 344, 146, 1.8, 1.8, 0.8), HILITE_COLOR)
    # linker Arm, Hand tief am Speerschaft
    canvas, arm = limb(canvas, [(333, 219), (325, 252), (318, 268)], (16, 12, 10),
                       shadow=(1.4, 1.8, 3.4, 0.24))
    hand = ellipse(317, 268, 8.6, 9.2)
    canvas = paint(canvas, hand, SKIN['dark'], SKIN['base'], SKIN['light'], grad=(-0.7, -0.7),
                   mid=0.48, bev=1.0, reach=3.0, blur=3.4, gain=2.4, shadow=(1.2, 1.6, 2.8, 0.28))
    for line in ([(311, 265), (322, 268)], [(311, 272), (322, 275)]):
        canvas = glaze(canvas, _gain(stroke(line, 1.6, soften=0.5), 0.42), (84, 42, 30))
    canvas = glaze(canvas, glow(hand, 312, 263, 4, 4, 0.40), SUN_COLOR)
    return canvas


def scout(canvas):
    canvas = scout_body(canvas)
    canvas = scout_gear(canvas)
    canvas = scout_head(canvas)
    canvas = scout_dress(canvas)
    return canvas



# --------------------------------------------------------------------------- #
# Komposition, Nachbearbeitung und Anker
# --------------------------------------------------------------------------- #
# Spaehergroesse und Standpunkt: Fuesse auf dem Deck, hinter der nahen Reling
SCOUT_SCALE = 0.76
SCOUT_FEET = (346, 379)
SCOUT_DEST = (336, 386)


def placed(canvas, painter, scale, anchor, dest):
    """Malt eine Figur auf eine eigene Ebene, skaliert sie und setzt sie nach `dest`."""
    layer = painter(Image.new('RGBA', (N, N), (0, 0, 0, 0)))
    if scale != 1.0:
        edge = int(round(N * scale))
        layer = layer.resize((edge, edge), Image.LANCZOS)
    ox = int(round((dest[0] - anchor[0] * scale) * SS))
    oy = int(round((dest[1] - anchor[1] * scale) * SS))
    canvas.alpha_composite(layer, (ox, oy))
    return canvas


def figure(canvas):
    canvas = hull_body(canvas)
    canvas = deck(canvas)
    canvas = far_rail(canvas)
    canvas = cargo(canvas)
    canvas = flank(canvas)
    canvas = bindings(canvas)
    canvas = steering_oar(canvas)
    canvas = near_rail(canvas)
    canvas = stern_post(canvas)
    canvas = bow_post(canvas)
    canvas = placed(canvas, scout, SCOUT_SCALE, SCOUT_FEET, SCOUT_DEST)
    return canvas


def finish(canvas):
    alpha = canvas.getchannel('A')
    sun = lin_grad(N, N, SUN[0], SUN[1])
    canvas = glaze(canvas, _gain(ImageChops.multiply(sun, alpha), 0.08), SUN_COLOR)
    canvas = glaze(canvas, _gain(ImageChops.multiply(ImageOps.invert(sun), alpha), 0.10),
                   FILL_COLOR)
    # Sonnenkante entlang der linken oberen Silhouette, kuehles Licht gegenueber
    solid = alpha.point([255 if v >= 205 else 0 for v in range(256)])
    rim = ImageChops.subtract(solid, solid.filter(ImageFilter.MinFilter(9)))
    rim = rim.filter(ImageFilter.GaussianBlur(0.7 * SS))
    canvas = glaze(canvas, _gain(ImageChops.multiply(rim, sun), 0.42), SUN_COLOR)
    canvas = glaze(canvas, _gain(ImageChops.multiply(rim, ImageOps.invert(sun)), 0.20),
                   (150, 178, 198))
    # Wasser bekommt den kuehlen Zug des Shaders, der Rumpf bleibt warm
    canvas = coat(canvas, solid, lin_grad(N, N, 0.0, 1.0), SHADOW_COLOR, 0.10)
    canvas = canvas.filter(ImageFilter.GaussianBlur(0.24 * SS))
    small = canvas.resize((CANVAS, CANVAS), Image.LANCZOS)
    # Pinselwerk vereinheitlichen, wie es ein gemaltes Sprite in Kartengroesse liest
    rgb = small.convert('RGB')
    rgb = Image.blend(rgb, rgb.filter(ImageFilter.GaussianBlur(0.8)), 0.30)
    rgb = Image.merge('RGB', [ImageOps.posterize(c, 6) for c in rgb.split()])
    grain = Image.effect_noise((CANVAS, CANVAS), 22)
    rgb = Image.blend(rgb, Image.merge('RGB', (grain, grain, grain)), 0.055)
    out = rgb.convert('RGBA')
    out.putalpha(small.getchannel('A'))
    return out


def foot_anchor(image):
    """Spiegelt world-sprites.mjs opaqueFoot, damit das Sprite wie die Originale sitzt."""
    pixels = image.convert('RGBA').resize((128, 128), Image.BILINEAR).load()
    minimum = max(2, -(-128 * 25 // 1000))
    for y in range(127, 63, -1):
        count = 0
        for x in range(128):
            if pixels[x, y][3] >= 128 and (count := count + 1) >= minimum:
                return None if y == 127 else round((y + 1) / 128, 4)
    return None


def build():
    # Wasserlage zuerst und auf Alpha < 128 begrenzt: opaqueFoot ueberspringt sie
    # damit sicher und der Anker bleibt die Rumpfunterkante.
    sheet = water(Image.new('RGBA', (N, N), (0, 0, 0, 0)))
    well = ellipse(272, 458, 190, 30).filter(ImageFilter.GaussianBlur(13 * SS))
    alpha = ImageChops.multiply(sheet.getchannel('A'), well)
    sheet.putalpha(alpha.point(lambda v: min(v, 92)))
    return finish(figure(sheet))


def preview(image, background=(23, 109, 142)):
    plate = Image.new('RGBA', image.size, background + (255,))
    plate.alpha_composite(image)
    return plate.convert('RGB')


def main(argv=None):
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--write", action="store_true",
                        help="WebP nach assets/images/aegypten-nil-bote.webp schreiben")
    parser.add_argument("--preview", type=Path,
                        help="Vorschau-PNG auf Wasserhintergrund (ausserhalb des Manifests)")
    parser.add_argument("--quality", type=int, default=92,
                        help="WebP-Qualitaet 1-100 (Standard: 92)")
    args = parser.parse_args(argv)
    if not 1 <= args.quality <= 100:
        parser.error("--quality muss zwischen 1 und 100 liegen")

    out = build()
    alpha = out.getchannel('A')
    bbox = alpha.point([255 if v > 12 else 0 for v in range(256)]).getbbox()
    anchor = foot_anchor(out)
    print('bbox', bbox, 'foot', anchor, 'size', out.size)
    if args.preview:
        args.preview.parent.mkdir(parents=True, exist_ok=True)
        preview(out).save(args.preview)
        print('preview', args.preview)
    if args.write:
        TARGET.parent.mkdir(parents=True, exist_ok=True)
        stage = TARGET.with_name(TARGET.stem + '.tmp.webp')
        out.save(stage, format="WEBP", quality=args.quality, method=6)
        stage.replace(TARGET)
        print('written', TARGET)
    return 0


if __name__ == "__main__":
    sys.exit(main())

