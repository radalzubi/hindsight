"""Exercise the frozen inputs and the same JavaScript used by the static page."""
import shutil
import subprocess
import unittest
import os
from pathlib import Path

from build_lab import ROOT, assets


class LabTests(unittest.TestCase):
    def test_inputs_match(self):
        for name, text in assets():
            with self.subTest(asset=name):
                self.assertEqual((ROOT / name).read_text(encoding="utf8") == text,
                                 True, "Regenerate with python3 -B build_lab.py")

    @unittest.skipUnless(shutil.which("node") or os.environ.get("CI"), "Requires Node 18+")
    def test_replay(self):
        subprocess.run(["node", str(Path(__file__).with_name("replay.test.cjs"))],
                       check=True, capture_output=True)
