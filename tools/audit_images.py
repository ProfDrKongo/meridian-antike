"""Read-only JSON audit. Exit 1 for findings, 2 for unreadable inputs."""
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import unquote

if __package__:
    from . import image_schema
else:
    import image_schema


ROOT = Path(__file__).resolve().parents[1]
LEGACY = re.compile(r"\.(?:jpe?g|png)\b", re.I)
FIELDS = ("file", "path", "fallback")


INFO = {"vendor", "model_package", "negative_assertion"}
TECH_FILES = {name: "tech-" + name.lower().replace("ß", "ss") + ".webp"
              for name in ("Bogen", "Archiv", "Gilde", "Wagenbau", "Reichsstraße",
                           "Schriftrollen", "Reiterei", "Optik", "Belagerung", "Signal")}
TECH_FILES.update(Maurer="israel-bauarbeiter.webp", Mechanik="china-han-pionier.webp")


def audit(root=ROOT) -> dict:
    images = root / "assets/images"
    manifest = images / "manifest.json"
    raw = manifest.read_text("utf8")
    data = image_schema.parse(raw)
    findings = []

    def report(kind, path, line, value):
        findings.append(dict(kind=kind, file=path.relative_to(root).as_posix(),
                             line=line, value=value))

    try:
        image_schema.validate(data)
    except ValueError as exc:
        report("release_schema", manifest, 1, str(exc))

    files = {}
    for p in sorted(images.rglob("*")):
        name = p.relative_to(images).as_posix()
        if ("inbox" in name.lower().split("/") or name.lower().endswith("-1.webp")
                or not p.is_file()):
            continue
        if p.suffix.lower() in {".webp", ".jpeg", ".jpg", ".png"}:
            files.setdefault(name.casefold(), []).append(name)

    used = set()
    # JSON object keys occur in source order, including disabled model slots.
    tokens = iter(re.finditer(r'"(?:[^"\\]|\\.)*"\s*:', raw))
    lines = {}

    def index(node):
        if isinstance(node, dict):
            for key, value in node.items():
                lines[id(node), key] = raw.count("\n", 0, next(tokens).start()) + 1
                index(value)
        elif isinstance(node, list):
            for value in node:
                index(value)

    index(data)

    def visit(entry, key, line):
        if not isinstance(entry, dict) or not ("file" in entry or "civs" in entry):
            report("schema", manifest, line, key)
            return
        for field, value in entry.items():
            if field == "civs":
                section(value, key + ".civs", lines[id(entry), field])
            if field not in FIELDS:
                continue
            line = lines[id(entry), field]
            if not isinstance(value, str):
                report("schema", manifest, line, key + "." + field)
                continue
            name = unquote(value.split("?")[0]).removeprefix("/assets/images/")
            if field == "path" and name != entry.get("file"):
                report("path_mismatch", manifest, line, value)
            if "inbox" in name.lower().split("/") or name.lower().endswith("-1.webp"):
                report("raw_reference", manifest, line, value)
                continue
            if not name or any(x in name for x in ("\\", ":")) or any(
                    part in {"", ".", ".."} for part in name.split("/")):
                report("invalid_path", manifest, line, value)
                continue
            used.add(name.casefold())
            actual = files.get(name.casefold(), [])
            if not actual:
                report("missing", manifest, line, [key, name])
            elif actual != [name]:
                report("case", manifest, line, [name, actual])

    def section(entries, key, line):
        if not isinstance(entries, dict) or not entries:
            report("schema", manifest, line, key)
            return
        for label, entry in entries.items():
            visit(entry, key + "." + label, lines[id(entries), label])

    if not isinstance(data, dict) or not data.keys() & {"sprites", "images", "units"}:
        report("schema", manifest, 1, "images/sprites/units")
    else:
        for key in data:
            if key in {"sprites", "images", "units"}:
                section(data[key], key, lines[id(data), key])
    for name in sorted(files.keys() - used):
        for value in files[name]:
            package = value.split("/")[0] in {
                "Stilisierte Natur", "Medieval Village MegaKit[Standard]",
                "Modular Character Outfits - Fantasy[Standard]",
            }
            report("model_package" if package else "unlisted", images / value, None, value)

    tree = root / "ui/research-tree.mjs"
    if tree.exists() or root == ROOT:
        source = tree.read_text("utf8")
        block = re.search(r"TECH_IMAGES\s*=\s*Object.freeze\(\{([^}]*)\}", source)
        for tech, filename in TECH_FILES.items():
            match = block and re.search(rf"""\b{tech}\s*:\s*['"]([^'"]+)['"]""", block[1])
            entry = data.get("images", {}).get(filename[:-5]) if isinstance(data, dict) and isinstance(data.get("images"), dict) else None
            if (not match or match[1] != "/assets/images/" + filename
                    or not isinstance(entry, dict) or entry.get("file") != filename):
                line = source.count("\n", 0, block.start(1) + match.start()) + 1 if block and match else 1
                report("tech_mapping", tree, line, [tech, filename])

    for key in sorted(used):
        for name in files.get(key, []):
            if not name.endswith(".webp"):
                report("format", images / name, None, name)
                continue
            with (images / name).open("rb") as stream:
                header = stream.read(16)
                size = stream.seek(0, 2)
            if (header[:4] != b"RIFF" or header[8:12] != b"WEBP"
                    or header[12:16] not in {b"VP8 ", b"VP8L", b"VP8X"}
                    or int.from_bytes(header[4:8], "little") + 8 != size):
                report("invalid_webp", images / name, None, name)

    for folder in ("ui", "engine", "tests"):
        for path in sorted((root / folder).rglob("*")):
            if path.suffix.lower() not in {".js", ".mjs", ".ts", ".css", ".html", ".py", ".json"}:
                continue
            for n, text in enumerate(path.read_text("utf8").splitlines(), 1):
                for match in LEGACY.finditer(text):
                    kind = "vendor" if "vendor" in path.relative_to(root).parts else "legacy"
                    if folder == "tests" and text.lstrip().startswith("assert.doesNotMatch("):
                        kind = "negative_assertion"
                    report(kind, path, n, text[max(0, match.start()-48):match.end()].strip())
    return dict(counts=dict(Counter(f["kind"] for f in findings)), findings=findings)


if __name__ == "__main__":
    try:
        result = audit()
    except (OSError, ValueError) as error:
        print(json.dumps(dict(error=str(error))))
        raise SystemExit(2)
    print(json.dumps(result, indent=2))
    raise SystemExit(int(bool(result["counts"].keys() - INFO)))
