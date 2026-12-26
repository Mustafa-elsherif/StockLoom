"""Independent sign checks for the notebook. No notebook code is executed by CI."""
import csv
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PairedOutcomes(unittest.TestCase):
    def test_tradeoffs(self):
        settings = {}
        with (ROOT / "web/dispatch.csv").open() as stream:
            for row in csv.DictReader(stream):
                key = tuple(row[k] for k in ("firstRank", "lead", "pack", "percent", "rule"))
                signals = settings.setdefault(key, {})
                self.assertNotIn(row["signal"], signals)
                signals[row["signal"]] = row
        self.assertEqual(len(settings), 675)
        for mode, expected in [
            ("km", {"proportional": [6, 64, 31, 117, 7],
                    "volume": [28, 178, 3, 9, 7], "lines": [23, 2, 187, 11, 2]}),
            ("median", {"proportional": [15, 60, 38, 108, 4],
                        "volume": [41, 165, 1, 10, 8], "lines": [30, 2, 180, 7, 6]}),
        ]:
            counts = {rule: [0]*5 for rule in expected}
            for key, signals in settings.items():
                current, base = signals[mode], signals["sales"]
                self.assertEqual(current["received"], base["received"])
                self.assertEqual(current["underfilledWeeks"], "0")
                units = int(current["filled"]) - int(base["filled"])
                lines = int(base["short"]) - int(current["short"])
                i = 4 if not units or not lines else int(units < 0)*2 + int(lines < 0)
                counts[key[-1]][i] += 1
            self.assertEqual(counts, expected)
