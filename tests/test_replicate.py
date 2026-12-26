import csv
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import duckdb
from warehouse.replicate import COLUMNS, PERCENTS, STARTS, catalogs, replay, save


class CatalogAudit(unittest.TestCase):
    def test_rank_boundaries_and_held_out_changes(self):
        with duckdb.connect() as db:
            db.execute("CREATE TABLE weekly(sku VARCHAR, week_id INTEGER, demand BIGINT)")
            db.execute("""INSERT INTO weekly VALUES ('A', 0, 10), ('C', 31, 6), ('B', 0, 6),
                        ('D', 2, 3), ('E', 0, 2), ('LATE', 32, 1000000)""")
            data = catalogs(db, {"A"}, (2, 4), 2)
            self.assertEqual(list(data[2]), ["B", "C"])
            self.assertEqual(list(data[4]), ["D", "E"])
            self.assertEqual(data[2]["C"], [0]*31+[6]+[0]*20)
            db.execute("INSERT INTO weekly VALUES ('D', 32, 100000)")
            changed = catalogs(db, {"A"}, (2, 4), 2)
            for index, group in data.items():
                self.assertEqual(list(group), list(changed[index]))
            self.assertEqual(changed[4]["D"][32], 100000)
            for starts in [(1,), (2, 3), (2, 5)]:
                with self.assertRaises(ValueError):
                    catalogs(db, {"A"}, starts, 2)

    def test_aggregate_output_has_no_identifiers_and_no_overwrite(self):
        rows = replay({101: {"PRODUCT_A": [10]*52, "PRODUCT_B": [0]*51+[75]}})
        self.assertEqual(rows[0], [101, 25, 33, 2, 10, 1, 2, 2, 2, 1, 1, 1])
        self.assertEqual(rows[-1], [101, 100, 52, 10, 85, 2, 10, 10, 10, 1, 1, 1])
        with TemporaryDirectory() as folder:
            target = Path(folder) / "audit.csv"
            save(rows, target)
            self.assertNotIn("PRODUCT", target.read_text())
            with self.assertRaises(FileExistsError):
                save(rows, target)

    def test_all_cells_and_equal_budget_control(self):
        source = Path(__file__).resolve().parents[1]/"web"/"cross-catalog.csv"
        with source.open() as stream:
            reader = csv.reader(stream)
            self.assertEqual(next(reader), list(COLUMNS))
            rows = [list(map(int, row)) for row in reader]
        self.assertEqual([tuple(row[:3]) for row in rows],
                         list(product(STARTS, PERCENTS, range(33, 53))))
        fixed = {}
        for first, percent, week, cap, sold, active, *scores in rows:
            self.assertEqual(len(scores), 6)
            self.assertTrue(0 <= active <= 100)
            self.assertEqual(fixed.setdefault((first, week), (sold, active)), (sold, active))
            self.assertTrue(all(0 <= x <= min(cap, sold) for x in scores[:3]))
            self.assertTrue(all(0 <= x <= active for x in scores[3:]))
            if percent == 100:
                self.assertEqual(len(set(scores[:3])), 1)
                self.assertEqual(len(set(scores[3:])), 1)
