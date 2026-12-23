import unittest
from prepare import aggregate, START
from datetime import timedelta


class DataTests(unittest.TestCase):
    def test_filters(self):
        rows=[('A','12345',None,3,START,2),('C1','12345',None,4,START,1),
              ('B','22222',None,1000,START+timedelta(weeks=41),1)]
        sales,audit=aggregate(rows)
        self.assertEqual(set(sales),{'12345'})
        self.assertEqual(sum(sales['12345']),3)
        self.assertEqual(audit['included'],2)
