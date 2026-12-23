"""Stream a verified public workbook into a minimal staging projection."""
import csv
import hashlib
import io
from zipfile import ZipFile
from openpyxl import load_workbook
from prepare import DIGEST, START


def stage(archive, target):
    with archive.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != DIGEST:
            raise ValueError('Unexpected UCI archive')
    with ZipFile(archive) as z:
        book = load_workbook(io.BytesIO(z.read('Online Retail.xlsx')), read_only=True, data_only=True)
    try:
        with target.open('x', newline='', encoding='utf8') as out:
            writer = csv.writer(out)
            writer.writerow(['sku','week_id','units','sale'])
            for inv, code, _, units, date, price in book.active.iter_rows(
                min_row=2, max_col=6, values_only=True
            ):
                sale = not str(inv).startswith('C') and price > 0 and units > 0
                writer.writerow([str(code), (date-START).days//7, int(units), int(sale)])
    finally:
        book.close()
