import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from tools.audit_images import INFO, ROOT, audit


class ImageTools(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.images = self.root / "assets/images"
        self.inbox = self.images / "inbox"
        self.inbox.mkdir(parents=True)
        self.manifest = self.images / "manifest.json"

    @unittest.skipUnless(importlib.util.find_spec("PIL"), "Pillow fehlt")
    def test_batch_preserves_alpha_and_updates_aliases(self):
        from PIL import Image
        from tools.build_unit_sprites import fit_to_square_canvas, register_in_manifest, trim_transparent

        with self.assertRaises(ValueError):
            trim_transparent(Image.new("RGBA", (8, 8)))
        square, anchor = fit_to_square_canvas(Image.new("RGBA", (8, 8), (9, 20, 33, 155)), 64)
        self.assertEqual(square.getpixel((32, 32))[3], 155)
        old = {"file": "missing-old.webp", "path": "/assets/images/missing-old.webp", "civ": "E"}
        ship = {"file": "ship.webp"}
        manifest = {"images": {"fleet": {"civs": {"E": ship}}}, "sprites": {"ship": old}}
        register_in_manifest(manifest, "ship", "ship.webp", anchor)
        self.assertNotIn("ship", manifest["images"])
        self.assertEqual(old["path"], "/assets/images/ship.webp")
        self.assertEqual(old["civ"], "E")
        self.assertEqual(ship["footAnchorY"], anchor)

    def test_live_manifest_and_tech_files(self):
        issues = [row for row in audit()["findings"] if row["kind"] not in INFO]
        self.assertEqual(issues, [])

    def test_release_schema_rejects_raw_data_and_invalid_anchors(self):
        from tools.image_schema import parse, validate
        for path in ["inbox/draft.webp", "INBOX/raw.webp", "%69nbox/test.webp",
                     "../private.webp", "archive-1.webp", "x.webp?query"]:
            with self.subTest(path=path), self.assertRaises(ValueError):
                validate({"sprites": {"a": {"civs": {"B": {"file": path}}}}})
        for y in [True, -0.01, 1.01, "0.9"]:
            with self.assertRaises(ValueError):
                validate({"images": {"a": {"file": "a.webp", "footAnchorY": y}}})
        with self.assertRaises(ValueError):
            parse('{"images": {}, "images": {}}')
        self.manifest.write_text('{"images":{"a":{"file":"inbox/a.webp"}}}', encoding="utf8")
        self.assertIn("raw_reference", audit(self.root)["counts"])

    def test_paths_and_lines(self):
        (self.images / "A.webp").touch()
        (self.images / "A-1.webp").touch()
        (self.inbox / "draft.webp").touch()
        (self.images / "extra.webp").touch()
        self.manifest.write_text("""{
  "models": {"disabled":{"file":"unused.glb"}},
  "sprites":{"unit":{"civs":{"A":{
    "file":"a.webp",
    "fallback":"/assets/images/lost.webp",
    "path":"../outside.webp"
  }}}}
}""", encoding="utf8")
        ui = self.root / "ui"
        ui.mkdir()
        (ui / "sample.js").write_text("image = 'sample." + "JPG'", encoding="utf8")
        self.assertEqual([(x["kind"], x["line"]) for x in audit(self.root)["findings"]],
                         [("release_schema", 1), ("case", 4), ("missing", 5), ("path_mismatch", 6),
                          ("invalid_path", 6), ("unlisted", None), ("invalid_webp", None), ("legacy", 1)])

    @unittest.skipUnless(importlib.util.find_spec("PIL") and shutil.which("node"),
                         "Sprite CLI requires Pillow and Node")
    def test_cli(self):
        from PIL import Image
        script = self.root / "tools/build_unit_sprites.py"
        script.parent.mkdir()
        shutil.copyfile(ROOT / "tools" / script.name, script)
        shutil.copyfile(ROOT / "tools/image_schema.py", script.with_name("image_schema.py"))

        def run(expected, *args):
            result = subprocess.run([sys.executable, str(script), *args], cwd=self.root,
                                    capture_output=True)
            self.assertEqual(result.returncode, expected, result.stderr)

        for flag, value in [("--size", "0"), ("--quality", "101"), ("--bottom-margin", "nan")]:
            run(2, flag, value)
        run(0)
        source = self.inbox / "Unit.webp"
        Image.new("RGBA", (8, 8), "red").save(source)
        self.manifest.write_text('{"sprites":{"unit":{"unit":"Label"}}}', encoding="utf8")
        raw = self.manifest.read_bytes()
        run(2, "--dry-run", "--delete-source")
        run(0, "--dry-run")
        self.assertEqual(self.manifest.read_bytes(), raw)
        self.assertFalse((self.images / "unit.webp").exists())
        self.assertTrue(source.exists())
        run(0, "--size", "64", "--bottom-margin", "0.1", "--quality", "82")
        self.assertTrue(source.exists())
        with Image.open(self.images / "unit.webp") as image:
            self.assertEqual(image.size, (64, 64))
        record = json.loads(self.manifest.read_text())["sprites"]["unit"]
        self.assertEqual(record["unit"], "Label")
        self.assertAlmostEqual(record["footAnchorY"], 0.9, delta=0.01)
        outputs = [self.images / "unit.webp", self.manifest]
        before = [(p.read_bytes(), p.stat().st_mtime_ns) for p in outputs]
        run(0, "--size", "64", "--bottom-margin", "0.1", "--quality", "82")
        self.assertEqual(before, [(p.read_bytes(), p.stat().st_mtime_ns) for p in outputs])
        broken = self.inbox / "z.webp"
        broken.touch()
        run(1, "--delete-source")
        self.assertTrue(source.exists())
        self.assertEqual(before, [(p.read_bytes(), p.stat().st_mtime_ns) for p in outputs])
        broken.unlink()
        gate = self.root / "tests/unit_graphics.test.mjs"
        gate.parent.mkdir()
        gate.write_text("throw Error('gate')", encoding="utf8")
        extra = self.inbox / "Another.webp"
        shutil.copyfile(source, extra)
        run(1, "--test", "--delete-source")
        self.assertTrue(source.exists())
        self.assertTrue(extra.exists())
        self.assertFalse((self.images / "another.webp").exists())
        self.assertEqual(before, [(p.read_bytes(), p.stat().st_mtime_ns) for p in outputs])
        gate.write_text("export {}", encoding="utf8")
        audit_script = script.with_name("audit_images.py")
        audit_script.write_text("raise SystemExit(2)", encoding="utf8")
        run(2, "--test", "--delete-source")
        self.assertTrue(source.exists())
        self.assertTrue(extra.exists())
        self.assertFalse((self.images / "another.webp").exists())
        self.assertEqual(before, [(p.read_bytes(), p.stat().st_mtime_ns) for p in outputs])
        audit_script.write_text("raise SystemExit(0)", encoding="utf8")
        run(0, "--test", "--delete-source")
        self.assertFalse(source.exists())
        self.assertFalse(extra.exists())
        self.assertTrue((self.images / "another.webp").exists())
