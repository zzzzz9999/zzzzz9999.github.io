from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from cue_fit import adjust, mapping, parse_time

HERE = Path(__file__).resolve().parent
SAMPLE = (HERE / "sample.srt").read_bytes()
SYNC = ["00:00:01.000=00:00:01.500", "00:00:11.000=00:00:11.700"]


class CueTests(unittest.TestCase):
    def test_shift_directions(self):
        for delta, text in [(250, "00:00:01,250"), (-500, "00:00:00,500")]:
            output, count, preview = adjust(SAMPLE, mapping(delta))
            self.assertEqual((count, len(preview)), (3, 3))
            self.assertIn(text, output.decode())
            self.assertIn("Ready.\n出发。", output.decode())

    def test_sync_interpolates_and_extrapolates(self):
        shift = mapping(sync=SYNC)
        self.assertEqual([shift(x) for x in (1000, 6000, 11000, 13000)],
                         [1500, 6600, 11700, 13740])

    def test_millisecond_rounding(self):
        fn = mapping(sync=["00:00:00.000=00:00:00.000", "00:00:00.002=00:00:00.001"])
        self.assertEqual(fn(1), 1)
        with self.assertRaises(ValueError):
            adjust(b"1\n00:00:00,001 --> 00:00:00,002\nx", fn)

    def test_dialogue_and_line_endings_remain_unchanged(self):
        data = ("\ufeff07\r\n 00:59:59.999  -->  01:00:01.000 X1:0\r\n"
                "文本\r\n00:11:15,000 --> 00:11:17,000").encode()
        self.assertEqual(adjust(data, mapping(0))[0], data)
        result, _, _ = adjust(data, mapping(1))
        self.assertEqual(result, data.replace(b"00:59:59.999", b"01:00:00.000")
                         .replace(b"01:00:01.000", b"01:00:01.001"))

    def test_bad_times_and_anchors(self):
        for bad in ["00:60:00.000", "00:00:60.100", "9:01:01"]:
            with self.assertRaises(ValueError):
                parse_time(bad)
        with self.assertRaises(ValueError):
            mapping(sync=SYNC[::-1])
        with self.assertRaises(ValueError):
            mapping(sync=[SYNC[0], SYNC[0]])
        with self.assertRaises(ValueError):
            adjust(SAMPLE, mapping(-1001))

    def test_missing_separators_or_reversed_cues(self):
        for bad in [b"", b"1\nx\ny", SAMPLE.replace(b"\n\n2", b"\n2"),
                    b"1\n00:00:03,000 --> 00:00:01,000\nx"]:
            with self.assertRaises(ValueError):
                adjust(bad, mapping(100))

    def test_preview_export_and_overwrite_protection(self):
        with TemporaryDirectory() as folder:
            source = Path(folder, "source.srt")
            target = Path(folder, "out.srt")
            source.write_bytes(SAMPLE)
            def run(*args):
                return subprocess.run([sys.executable, str(HERE / "cue_fit.py"),
                                       str(source), "--sync", *SYNC, *args],
                                      capture_output=True, cwd=folder, timeout=5)
            self.assertEqual(run().returncode, 0)
            self.assertEqual(list(Path(folder).iterdir()), [source])
            self.assertEqual(run("-o", str(target)).returncode, 0)
            self.assertIn(b"00:00:06,600", target.read_bytes())
            self.assertEqual(run("-o", str(target)).returncode, 2)
            self.assertEqual(run("-o", str(source)).returncode, 2)
            self.assertEqual(source.read_bytes(), SAMPLE)


if __name__ == "__main__":
    unittest.main()
