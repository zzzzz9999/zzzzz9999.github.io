import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from eval_delta import compare, display, read_scores

HERE = Path(__file__).resolve().parent


class EvalTests(unittest.TestCase):
    def test_improving_headline_hides_regression(self):
        result = compare(read_scores(HERE / "before.jsonl"), read_scores(HERE / "after.jsonl"))
        self.assertEqual(result["all_before"]["percent"], 75)
        self.assertEqual(result["all_after"]["percent"], 80)
        self.assertEqual(result["change_pp"], -33.33)
        self.assertEqual(result["regressions"], ["tool-02"])
        self.assertEqual(result["added"], ["new-05", "new-06"])
        self.assertEqual(result["missing"], ["old-04"])

    def test_fixes_do_not_cancel_regression_ids(self):
        result = compare({"a": True, "b": False}, {"b": True, "a": False})
        self.assertEqual(result["change_pp"], 0)
        self.assertEqual(result["regressions"], ["a"])
        self.assertEqual(result["fixes"], ["b"])

    def test_disjoint_is_not_a_zero_delta(self):
        result = compare({"a": True}, {"b": False})
        self.assertIsNone(result["change_pp"])
        self.assertIn("没有共同 ID", display(result))

    def test_invalid_input(self):
        with TemporaryDirectory() as folder:
            file = Path(folder, "data")
            base = '{"id":"foo","pass":true}'
            for bad in ["", "null", "[]", "{", base + "\n" + base, '{"pass":true}',
                        '{"id":"foo","pass":"true"}', '{"id":"foo","pass":1}',
                        '{"id":" x","pass":false}', '{"id":"a","pass":true,"pass":false}',
                        '{"id":"x","pass":true,"other":NaN}']:
                with self.subTest(row=bad):
                    file.write_text(bad, encoding="utf-8")
                    with self.assertRaises(ValueError):
                        read_scores(file)

    def test_bom_and_blank_lines(self):
        with TemporaryDirectory() as folder:
            file = Path(folder, "scores.jsonl")
            file.write_text('\n{"id":"零一","pass":false}\n\n', encoding="utf-8-sig")
            self.assertEqual(read_scores(file), {"零一": False})

    def test_cli_for_ci(self):
        with TemporaryDirectory() as folder:
            other = Path(folder, "test.jsonl")
            before = HERE / "before.jsonl"
            def run(new):
                return subprocess.run([sys.executable, str(HERE / "eval_delta.py"), str(before),
                                       str(new), "--json", "--fail-on-regression"],
                                      capture_output=True, timeout=5)
            self.assertEqual(run(before).returncode, 0)
            reg = run(HERE / "after.jsonl")
            self.assertEqual(reg.returncode, 1)
            self.assertEqual(json.loads(reg.stdout)["regressions"], ["tool-02"])
            other.write_text('{"id":"unique","pass":true}', encoding="utf-8")
            self.assertEqual(run(other).returncode, 3)
            other.write_text('{"id":}', encoding="utf-8")
            err = run(other)
            self.assertEqual((err.returncode, err.stdout), (2, b""))


if __name__ == "__main__":
    unittest.main()
