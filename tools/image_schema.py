"""Shared release manifest constraints. Only standard library dependencies."""
import json
from urllib.parse import unquote

SECTIONS = ("images", "sprites", "units")
FIELDS = ("file", "path", "fallback")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Doppelter JSON-Schlüssel: {key}")
        result[key] = value
    return result


def parse(raw):
    data = json.loads(raw, object_pairs_hook=unique_object)
    json.dumps(data, allow_nan=False)
    return data


def filename(value):
    name = unquote(value).removeprefix("/assets/images/")
    parts = name.casefold().split("/")
    if ("inbox" in parts or name.casefold().endswith("-1.webp")
            or any(part in {"", ".", ".."} for part in parts)
            or any(char in name for char in "\\:%?#\x00")
            or not name.endswith(".webp")):
        raise ValueError(f"Kein Release-WebP: {value}")
    return name


def validate(data):
    if not isinstance(data, dict) or not any(k in data for k in SECTIONS):
        raise ValueError("Bildabschnitt fehlt")

    def section(entries, key):
        if not isinstance(entries, dict) or not entries:
            raise ValueError(f"Ungültiger Bildabschnitt: {key}")
        for label, item in entries.items():
            where = f"{key}.{label}"
            if not label.strip() or not isinstance(item, dict):
                raise ValueError(f"Ungültiger Eintrag: {where}")
            if "file" not in item and "civs" not in item:
                raise ValueError(f"Datei oder Fraktionsvarianten fehlen: {where}")
            for field in FIELDS:
                if field in item:
                    if not isinstance(item[field], str):
                        raise ValueError(f"Pfad erwartet: {where}.{field}")
                    name = filename(item[field])
                    if field == "path" and name != item.get("file"):
                        raise ValueError(f"Abweichender Pfad: {where}")
            if "footAnchorY" in item:
                y = item["footAnchorY"]
                if type(y) not in (int, float) or not 0 <= y <= 1:
                    raise ValueError(f"Ungültiger Fußanker: {where}")
            if "civs" in item:
                section(item["civs"], where + ".civs")

    for key in SECTIONS:
        if key in data:
            section(data[key], key)
