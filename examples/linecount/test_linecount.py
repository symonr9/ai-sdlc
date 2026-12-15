import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


CLI = Path(__file__).resolve().with_name("linecount.py")


class LinecountTests(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.input = self.directory / "sample.txt"
        self.input.write_bytes(b"alpha\nbeta")

    def run_cli(self, *arguments: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(CLI), *arguments],
            capture_output=True,
            encoding="utf-8",
            timeout=10,
        )

    def test_help(self) -> None:
        result = self.run_cli("--help")

        self.assertEqual(result.returncode, 0)
        self.assertIn("Count lines in a text file.", result.stdout)

    def test_default_output(self) -> None:
        result = self.run_cli(str(self.input))

        self.assertEqual(result.returncode, 0)
        self.assertEqual(result.stdout, "2\n")

    def test_json_output(self) -> None:
        result = self.run_cli("--json", str(self.input))

        self.assertEqual(result.returncode, 0)
        payload = json.loads(result.stdout)
        self.assertEqual(payload, {"line_count": 2})
        self.assertIs(type(payload["line_count"]), int)
        self.assertEqual(result.stdout.count("\n"), 1)
        self.assertTrue(result.stdout.endswith("\n"))

    def assert_missing_file_error(self, *options: str) -> None:
        result = self.run_cli(*options, str(self.directory / "missing.txt"))

        self.assertEqual(result.returncode, 1)
        self.assertEqual(result.stdout, "")
        self.assertEqual(result.stderr, "linecount: unable to read input\n")

    def test_missing_file(self) -> None:
        self.assert_missing_file_error()

    def test_missing_file_in_json_mode(self) -> None:
        self.assert_missing_file_error("--json")


if __name__ == "__main__":
    unittest.main()
