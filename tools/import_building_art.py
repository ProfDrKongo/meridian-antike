"""Import hand-painted building artworks into assets/images/buildings/*.webp and wonder-apadana.webp.

Usage:
    python tools/import_building_art.py <mapping.json>

mapping.json format:
    {
        "bibliothek": "C:/path/to/generated/bibliothek.jpg",
        "wonder-apadana": "C:/path/to/generated/apadana.jpg",
        ...
    }

- Standard buildings: center-crop 1:1, LANCZOS resize to 512x512, soft radial edge blend into
  #101e2d so thumbnails harmonize seamlessly with the cool slate-blue City Screen cards, save WebP.
- wonder-apadana: center-crop 16:9, LANCZOS resize to 960x540, save WebP to assets/images/wonder-apadana.webp.
- Updates ui/assets/buildings/manifest.json style_guide to document the hand-painted Civ 3 / AoE II style.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
BUILDINGS_DIR = ROOT / "assets" / "images" / "buildings"
WONDERS_DIR = ROOT / "assets" / "images"
UI_MANIFEST = ROOT / "ui" / "assets" / "buildings" / "manifest.json"
BG_COLOR = (16, 30, 45)


def soft_edge_vignette(img: Image.Image, inner: float = 0.72, outer: float = 1.02) -> Image.Image:
    """Subtly blend outer corners into the City Screen slate-blue background without clipping the building."""
    w, h = img.size
    rgba = img.convert("RGBA")
    overlay = Image.new("RGBA", (w, h), (*BG_COLOR, 0))
    px = overlay.load()
    if px is None:
        raise ValueError("Cannot initialize the vignette pixel buffer")
    cx, cy = w * 0.5, h * 0.5
    inv_rx = 1.0 / (w * 0.5)
    inv_ry = 1.0 / (h * 0.5)
    span = max(0.001, outer - inner)
    for y in range(h):
        ny = (y - cy) * inv_ry
        ny2 = ny * ny
        for x in range(w):
            nx = (x - cx) * inv_rx
            d = math.sqrt(nx * nx + ny2)
            if d > inner:
                t = min(1.0, (d - inner) / span)
                a = int(215 * (t * t * (3.0 - 2.0 * t)))
                px[x, y] = (*BG_COLOR, a)
    rgba.alpha_composite(overlay)
    return rgba.convert("RGB")


def process_building(src: Path, dst: Path, size: int = 512) -> None:
    with Image.open(src) as im:
        fitted = ImageOps.fit(im.convert("RGB"), (size, size), method=Image.Resampling.LANCZOS)
    blended = soft_edge_vignette(fitted)
    dst.parent.mkdir(parents=True, exist_ok=True)
    blended.save(dst, "WEBP", quality=90, method=6)


def process_wonder(src: Path, dst: Path, size: tuple[int, int] = (960, 540)) -> None:
    with Image.open(src) as im:
        fitted = ImageOps.fit(im.convert("RGB"), size, method=Image.Resampling.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    fitted.save(dst, "WEBP", quality=90, method=6)


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python tools/import_building_art.py <mapping.json>")
    mapping_path = Path(sys.argv[1])
    mapping = json.loads(mapping_path.read_text("utf8"))
    if not isinstance(mapping, dict) or not mapping:
        raise SystemExit("mapping.json must be a non-empty JSON object")

    imported = 0
    for slug, src_str in sorted(mapping.items()):
        src = Path(src_str)
        if not src.exists():
            raise SystemExit(f"Source file not found for {slug}: {src}")
        if slug == "wonder-apadana":
            dst = WONDERS_DIR / "wonder-apadana.webp"
            process_wonder(src, dst)
        elif slug in ("observatorium", "stufenpyramide"):
            dst = BUILDINGS_DIR.parent / "maya" / f"{slug}.webp"
            process_building(src, dst)
        else:
            dst = BUILDINGS_DIR / f"{slug}.webp"
            process_building(src, dst)
        imported += 1
        print(f"OK {slug} -> {dst.relative_to(ROOT).as_posix()} ({dst.stat().st_size} bytes)")

    if UI_MANIFEST.exists():
        doc = json.loads(UI_MANIFEST.read_text("utf8"))
        doc["style_guide"] = {
            "style": "hand-painted 2D isometric strategy architecture (Civilization III / Age of Empires II)",
            "perspective": "3/4-isometric",
            "backdrop": "dark slate-blue/petrol (#101e2d -> #122334)",
            "materials": [
                "weathered limestone",
                "rough sandstone",
                "clay bricks",
                "terracotta roof tiles",
                "carved cedar timber",
                "bronze accents",
                "turquoise water",
                "Mediterranean cypresses & palms",
            ],
            "wonders": "monumental proportions with antique gold/ivory highlights (960x540 widescreen splashes)",
            "constraints": "square 512x512 webp buildings, soft contact shadow, no text, no frames, no watermarks",
        }
        UI_MANIFEST.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", "utf8")

    print(f"Imported {imported} artworks.")


if __name__ == "__main__":
    main()
