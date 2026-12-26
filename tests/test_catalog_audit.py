import unittest
from datetime import timedelta
from prepare import START
from warehouse.catalog_audit import audit


def row(qty, week=0, name='Blue cup', invoice='INV', price=1):
    return (invoice, '12345', name, qty, START + timedelta(weeks=week), price)


class CatalogAudit(unittest.TestCase):
    def test_no_future_names_or_customer_columns(self):
        rows = [row(1, 31), row(1, 31, 'Apple'),
                row(5, 32, 'Later'), row(2, 32, 'Later'),
                row(3, 52, 'Outside'), row(3, -1, 'Before')]
        sales = {'12345': [0]*31 + [2, 7] + [0]*19}
        result = audit(rows, sales)
        self.assertEqual(result['labels'], {'12345': 'Apple'})
        self.assertEqual(result, audit(reversed(rows), sales))
        self.assertEqual(set(result), {'labels', 'cancellations'})

    def test_negative_cancellations_only_and_no_backdating(self):
        rows = [row(3), row(-4, 1, invoice='C1'), row(-2), row(4, invoice='C2'),
                row(-5, invoice='C3', price=0), row(-1, 52, invoice='C4')]
        result = audit(rows, {'12345': [3]+[0]*51})
        self.assertEqual(result['cancellations']['12345'], [0,4]+[0]*50)

    def test_bad_descriptions_and_source_drift_stop_generation(self):
        sales = {'12345': [1]+[0]*51}
        for name in ('<b>injected', '=FORMULA', None, 'A'*100):
            with self.assertRaisesRegex(ValueError, 'Missing'):
                audit([row(1, name=name)], sales)
        with self.assertRaisesRegex(ValueError, 'disagree'):
            audit([row(2)], sales)
