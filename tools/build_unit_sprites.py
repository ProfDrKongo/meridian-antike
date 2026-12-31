#!/usr/bin/env python3
"""
Automatisierte Sprite-Pipeline für Meridian – Antike.
Legt Rohbilder (PNG/WebP/JPG) aus assets/images/inbox/ als zugeschnittene,
quadratische WebP-Sprites in assets/images/ ab, berechnet footAnchorY
und aktualisiert assets/images/manifest.json.

Voraussetzung:
    pip install pillow

Verwendung:
    python tools/build_unit_sprites.py
    python tools/build_unit_sprites.py --test
    python tools/build_unit_sprites.py --size 512 --bottom-margin 0.04
"""

from __future__ import annotations

import argparse
from contextlib import ExitStack
import shutil
import hashlib
import tempfile
import json
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image

if __package__:
    from . import image_schema
else:
    import image_schema


REPO_ROOT = Path(__file__).resolve().parent.parent
IMAGES_DIR = REPO_ROOT / "assets" / "images"
INBOX_DIR = IMAGES_DIR / "inbox"
MANIFEST_PATH = IMAGES_DIR / "manifest.json"

SUPPORTED_EXTS = {".png", ".webp", ".jpg", ".jpeg"}
ANCHOR_MIN = 0.84
ANCHOR_MAX = 0.98


def normalize_stem(stem: str) -> str:
    """Normalisiert Dateinamen zu kleingeschriebenem kebab-case (z. B. 'persia-wache')."""
    cleaned = stem.strip().lower()
    cleaned = (
        cleaned.replace("ä", "ae")
        .replace("ö", "oe")
        .replace("ü", "ue")
        .replace("ß", "ss")
    )
    cleaned = re.sub(r"[^a-z0-9]+", "-", cleaned)
    return cleaned.strip("-")


def trim_transparent(img: Image.Image, alpha_threshold: int = 12) -> Image.Image:
    """Schneidet transparente Ränder anhand des Alpha-Kanals zu."""
    rgba = img.convert("RGBA")
    alpha = rgba.getchannel("A")
    mask = alpha.point([255 if p > alpha_threshold else 0 for p in range(256)])
    bbox = mask.getbbox()
    if bbox is None:
        raise ValueError("Keine sichtbaren Pixel im Sprite")
    return rgba.crop(bbox)


def fit_to_square_canvas(
    img: Image.Image,
    canvas_size: int = 512,
    bottom_margin: float = 0.04,
    side_padding: float = 0.06,
) -> tuple[Image.Image, float]:
    """
    Skaliert das zugeschnittene Motiv proportional in eine 1:1-Leinwand,
    richtet es unten mittig aus und berechnet footAnchorY.
    """
    max_w = int(canvas_size * (1.0 - 2 * side_padding))
    max_h = int(canvas_size * (1.0 - bottom_margin - side_padding))

    w, h = img.size
    if w == 0 or h == 0:
        raise ValueError("Bild hat ungültige Abmessungen (0).")

    scale = min(max_w / w, max_h / h)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))

    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))

    offset_x = (canvas_size - new_w) // 2
    offset_y = int(round(canvas_size * (1.0 - bottom_margin) - new_h))
    offset_y = max(0, min(offset_y, canvas_size - new_h))

    canvas.alpha_composite(resized, (offset_x, offset_y))

    alpha = canvas.getchannel("A")
    mask = alpha.point([255 if p > 12 else 0 for p in range(256)])
    bbox = mask.getbbox()
    if bbox:
        foot_y = bbox[3] / float(canvas_size)
    else:
        foot_y = 1.0 - bottom_margin

    foot_anchor_y = round(max(ANCHOR_MIN, min(ANCHOR_MAX, foot_y)), 4)
    return canvas, foot_anchor_y


def load_manifest(path: Path) -> dict:
    if not path.exists():
        return {"images": {}}
    with path.open("r", encoding="utf-8") as f:
        data = image_schema.parse(f.read())
    if not isinstance(data, dict):
        raise ValueError(f"Unerwartetes manifest.json-Format: {path}")
    return data


def save_manifest(path: Path, data: dict) -> None:
    with path.open("w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def register_in_manifest(
    manifest: dict, key: str, rel_filename: str, foot_anchor_y: float
) -> None:
    """
    Trägt das Sprite passend in manifest.json ein.
    Unterstützt sowohl {"sprites": {...}} und {"units": {...}} als auch {"images": {...}}.
    """
    entry = {
        "file": rel_filename,
        "footAnchorY": foot_anchor_y,
    }
    # Protect faction mappings, labels and fallback URLs.
    sections = [manifest[k] for k in image_schema.SECTIONS if k in manifest]
    records = []

    def collect(items, nested=False):
        for name, record in items.items():
            current = record.get("file", "")
            if (not nested and name == key) or current.casefold() == rel_filename.casefold():
                if "civs" in record or (current and current.casefold() != rel_filename.casefold()
                                        and (IMAGES_DIR / image_schema.filename(current)).exists()):
                    raise ValueError(f"Namenskonflikt im Manifest: {key}")
                records.append(record)
            if "civs" in record:
                collect(record["civs"], nested=True)

    for section in sections:
        collect(section)
    if not records:
        target = sections[0] if sections else manifest.setdefault("images", {})
        target[key] = entry
    for record in records:
        record.update(entry)
        if "path" in record:
            record["path"] = "/assets/images/" + rel_filename


def process_inbox(
    canvas_size: int,
    bottom_margin: float,
    quality: int,
    backup: Path,
    rollback: ExitStack,
    dry_run: bool,
) -> dict[Path, bytes]:
    manifest = load_manifest(MANIFEST_PATH)
    if INBOX_DIR.is_symlink():
        raise ValueError("Inbox darf keine Verknüpfung sein")
    if not INBOX_DIR.exists():
        if MANIFEST_PATH.exists():
            image_schema.validate(manifest)
        return {}
    candidates = sorted(
        p
        for p in INBOX_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )
    if not candidates:
        if MANIFEST_PATH.exists():
            image_schema.validate(manifest)
        print(f"Keine neuen Dateien in {INBOX_DIR} gefunden.")
        return {}

    keys = [normalize_stem(src.stem) for src in candidates]
    if not all(keys) or len(set(keys)) != len(keys):
        raise ValueError("Leere oder doppelte Sprite-Namen")
    sources = {}
    with tempfile.TemporaryDirectory(dir=backup) as tmp:
        stage = Path(tmp)
        for src, key in zip(candidates, keys):
            if src.is_symlink() or key.endswith("-1"):
                raise ValueError(f"Archivkandidat oder Verknüpfung: {src.name}")
            sources[src] = hashlib.sha256(src.read_bytes()).digest()
            name = f"{key}.webp"
            with Image.open(src) as img:
                final, anchor = fit_to_square_canvas(
                    trim_transparent(img), canvas_size=canvas_size, bottom_margin=bottom_margin)
                register_in_manifest(manifest, key, name, anchor)
                final.save(stage / name, format="WEBP", quality=quality, method=6)

        # Publish only after every input decoded. Keep identical files and mtimes.
        image_schema.validate(manifest)
        save_manifest(stage / MANIFEST_PATH.name, manifest)
        for name in [f"{key}.webp" for key in keys] + [MANIFEST_PATH.name]:
            output = IMAGES_DIR / name
            if output.exists() and output.read_bytes() == (stage / name).read_bytes():
                continue
            if output.is_symlink():
                raise ValueError(f"Ziel ist eine Verknüpfung: {name}")
            if dry_run:
                print(f"Geplant: {name}")
                continue
            if output.exists():
                saved = backup / name
                shutil.copy2(output, saved)
                rollback.callback(saved.replace, output)
            else:
                rollback.callback(output.unlink, missing_ok=True)
            (stage / name).replace(output)
            print(f"Aktualisiert: {name}")
    return sources



def run_js_tests() -> int:
    cmd = ["node", "--test", "tests/unit_graphics.test.mjs"]
    if (REPO_ROOT / "tests/research_tree.test.mjs").exists():
        cmd.append("tests/research_tree.test.mjs")
    print(f"\nStarte Test: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=REPO_ROOT)
    return result.returncode


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Verarbeitet Einheiten-Sprites aus assets/images/inbox/."
    )
    parser.add_argument(
        "--size", type=int, default=512, help="Kantenlänge der 1:1-WebP-Ausgabe (Standard: 512)"
    )
    parser.add_argument(
        "--bottom-margin", type=float, default=0.04, help="Unterer Randanteil (Standard: 0.04)"
    )
    parser.add_argument(
        "--quality", type=int, default=90, help="WebP-Qualität 1–100 (Standard: 90)"
    )
    parser.add_argument(
        "--delete-source", action="store_true", help="Rohdateien nach Erfolg aus inbox löschen"
    )
    parser.add_argument(
        "--test", action="store_true", help="Danach node --test tests/unit_graphics.test.mjs ausführen"
    )
    parser.add_argument("--dry-run", action="store_true", help="Konvertierung ohne Veröffentlichung prüfen")
    parser.add_argument("--audit", action="store_true", help="Release-Dateien und Manifest prüfen")
    args = parser.parse_args()
    if args.dry_run and args.delete_source:
        parser.error("--dry-run und --delete-source schließen sich aus")
    if not 2 <= args.size <= 16383:
        parser.error("--size muss zwischen 2 und 16383 liegen (WebP)")
    if not 0 <= args.bottom_margin < 0.94 or int(args.size * (0.94 - args.bottom_margin)) < 1:
        parser.error("--bottom-margin muss Platz für mindestens eine Pixelzeile lassen")
    if not 1 <= args.quality <= 100:
        parser.error("--quality muss zwischen 1 und 100 liegen")

    try:
        # Keep backups outside the audited image tree, on the same filesystem.
        with tempfile.TemporaryDirectory(dir=None if args.dry_run else IMAGES_DIR.parent) as tmp, ExitStack() as rollback:
            sources = process_inbox(
                canvas_size=args.size,
                bottom_margin=args.bottom_margin,
                quality=args.quality,
                backup=Path(tmp), rollback=rollback, dry_run=args.dry_run,
            )
            if args.audit:
                if __package__:
                    from . import audit_images
                else:
                    import audit_images
                issues = [f for f in audit_images.audit()["findings"]
                          if f["kind"] not in audit_images.INFO]
                for f in issues:
                    print(f"{f['kind']} {f['file']}:{f['line']} {f['value']}")
                print(f"Asset-Prüfung: {len(issues)} Befunde")
                if issues:
                    return 1
            if args.test:
                if not args.audit and (REPO_ROOT / "tools/audit_images.py").exists():
                    status = subprocess.run([sys.executable, "tools/audit_images.py"], cwd=REPO_ROOT).returncode
                    if status:
                        return status
                status = run_js_tests()
                if status:
                    return status
            if args.delete_source:
                for src, digest in sources.items():
                    if src.is_symlink() or hashlib.sha256(src.read_bytes()).digest() != digest:
                        raise ValueError(f"Quelle nach Verarbeitung geändert: {src.name}")
            rollback.pop_all()
        if args.delete_source:
            for src in sources:
                src.unlink()
    except Exception as exc:
        print(f"Fehler: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())


