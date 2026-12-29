import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from tools.audit_images import ROOT, audit


class ImageTools(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.images = self.root / "assets/images"
        self.inbox = self.images / "inbox"
        self.inbox.mkdir(parents=True)
        self.manifest = self.images / "manifest.json"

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
                         [("case", 4), ("missing", 5), ("path_mismatch", 6),
                          ("invalid_path", 6), ("unlisted", None), ("legacy", 1)])

    @unittest.skipUnless(importlib.util.find_spec("PIL") and shutil.which("node"),
                         "Sprite CLI requires Pillow and Node")
    def test_cli(self):
        from PIL import Image
        script = self.root / "tools/build_unit_sprites.py"
        script.parent.mkdir()
        shutil.copyfile(ROOT / "tools" / script.name, script)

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
        run(0, "--size", "64", "--bottom-margin", "0.1", "--quality", "82")
        self.assertTrue(source.exists())
        with Image.open(self.images / "unit.webp") as image:
            self.assertEqual(image.size, (64, 64))
        record = json.loads(self.manifest.read_text())["sprites"]["unit"]
        self.assertEqual(record["unit"], "Label")
        self.assertAlmostEqual(record["footAnchorY"], 0.9, delta=0.01)
        broken = self.inbox / "z.webp"
        broken.touch()
        run(1, "--delete-source")
        self.assertTrue(source.exists())
        broken.unlink()
        gate = self.root / "tests/unit_graphics.test.mjs"
        gate.parent.mkdir()
        gate.write_text("throw Error('gate')", encoding="utf8")
        run(1, "--test", "--delete-source")
        self.assertTrue(source.exists())
        gate.write_text("export {}", encoding="utf8")
        run(0, "--test", "--delete-source")
        self.assertFalse(source.exists())
