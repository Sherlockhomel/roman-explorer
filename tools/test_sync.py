"""Network-free checks for safeguards that protect the previous deployment."""
import gzip
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import sync


class MirrorTest(unittest.TestCase):
    def test_version_gate(self):
        self.assertFalse(sync.changed("same", {"fingerprint": "same"}, False))
        self.assertTrue(sync.changed("same", {"fingerprint": "same"}, True))
        self.assertTrue(sync.changed("new", {"fingerprint": "old"}, False))

    def test_invalid_hash(self):
        for bad in ("../../file", "1"*63, None):
            with self.assertRaises(ValueError):
                sync.digest(bad)

    def test_missing_or_duplicate_detector(self):
        rows = [[0]*7+[1,True]]
        raw = struct.pack("<IBB6i",0,1,3,0,0,1,0,1,1)
        self.assertEqual(sync.detector_masks(raw, rows, 1), {0: 1})
        for partial in (raw[:-1], raw+raw):
            with self.assertRaises(ValueError):
                sync.detector_masks(partial, rows, 2)

    def test_failed_build_keeps_existing_output(self):
        with tempfile.TemporaryDirectory() as directory:
            old = Path(directory) / "site"
            old.mkdir()
            marker = old / "mirror.json"
            marker.write_bytes(b"previous")
            doc = dict(id="f"*64, day="2099-01-01", catalog="0"*64)
            with patch("sync.snapshot", return_value=doc), patch("sync.fetch", return_value=gzip.compress(b"{}")), \
                    patch("sys.argv", ["sync", "--out", str(old)]):
                with self.assertRaisesRegex(ValueError, "Invalid object"):
                    sync.run()
            self.assertEqual(marker.read_bytes(), b"previous")


if __name__ == "__main__":
    unittest.main()
