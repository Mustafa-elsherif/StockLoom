from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import duckdb
from warehouse.build import aggregate
from warehouse.stress import benchmark
from warehouse.stage import stage


class Warehouse(unittest.TestCase):
    def test_half_open_weeks_and_no_future_selection(self):
        with TemporaryDirectory() as d, duckdb.connect() as db:
            source=Path(d)/'rows.csv'
            source.write_text('sku,week_id,units,sale\n'
                              '12345,31,2,1\n12345,31,3,1\n12345,51,2,1\n'
                              '11111,32,9999,1\nBAD,0,4,1\nBAD,-1,4,0\n00001,52,1,1\n'
                              '01234,0,5,1\n00003,2,7,0\n')
            data=aggregate(db,source)
            self.assertEqual(list(data['sales']),['01234','12345'])
            self.assertEqual(data['sales']['12345'],[0]*31+[5]+[0]*19+[2])
            self.assertEqual(data['audit'],dict(outside=2,nonstandard_code=1,
                              returns_or_free=1,rows=9,included=5))

    def test_refuse_unverified_input(self):
        with TemporaryDirectory() as d:
            bad=Path(d)/'bad.zip'
            bad.write_bytes(b'invalid')
            with self.assertRaises(ValueError):
                stage(bad,Path(d)/'out.csv')
            self.assertFalse((Path(d)/'out.csv').exists())

    def test_synthetic_tail(self):
        self.assertEqual(benchmark(14)['units'],92)
        with self.assertRaises(ValueError):
            benchmark(0)
