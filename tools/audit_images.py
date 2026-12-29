"""Read-only JSON audit. Exit 1 for findings, 2 for unreadable inputs."""
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
LEGACY = re.compile(r"\.(?:jpe?g|png)\b", re.I)
FIELDS = ("file", "path", "fallback")


def audit(root=ROOT):
    images = root / "assets/images"
    manifest = images / "manifest.json"
    raw = manifest.read_text("utf8")
    data = json.loads(raw)
    findings = []

    def report(kind, path, line, value):
        findings.append(dict(kind=kind, file=path.relative_to(root).as_posix(),
                             line=line, value=value))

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

    for folder in ("ui", "engine", "tests"):
        for path in sorted((root / folder).rglob("*")):
            if path.suffix.lower() not in {".js", ".mjs", ".ts", ".css", ".html", ".py", ".json"}:
                continue
            for n, text in enumerate(path.read_text("utf8").splitlines(), 1):
                for match in LEGACY.finditer(text):
                    kind = "vendor" if "vendor" in path.relative_to(root).parts else "legacy"
                    report(kind, path, n, text[max(0, match.start()-48):match.end()].strip())
    return dict(counts=dict(Counter(f["kind"] for f in findings)), findings=findings)


if __name__ == "__main__":
    try:
        result = audit()
    except (OSError, ValueError) as error:
        print(json.dumps(dict(error=str(error))))
        raise SystemExit(2)
    print(json.dumps(result, indent=2))
    raise SystemExit(int(bool(result["counts"].keys() - {"vendor", "model_package"})))
