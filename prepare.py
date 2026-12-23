"""Build a de-identified weekly example from a fixed UCI workbook."""
from collections import Counter, defaultdict
from datetime import datetime
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
from urllib.request import urlopen
from zipfile import ZipFile
from openpyxl import load_workbook

URL = "https://archive.ics.uci.edu/static/public/352/online+retail.zip"
DIGEST = "f5385cbb54bbebf7196389109c6b0621faab0c304e3702548165e71c84aede8b"
START = datetime(2010,12,6)


def aggregate(rows):
    sales = defaultdict(lambda: [0]*52)
    audit = Counter()
    for invoice, code, _, qty, date, price in rows:
        audit['rows'] += 1
        week = (date - START).days//7
        sku = str(code)
        if not 0 <= week < 52:
            audit['outside'] += 1
        elif str(invoice).startswith('C') or qty <= 0 or price <= 0:
            audit['returns_or_free'] += 1
        elif not re.fullmatch('[0-9]{5}[A-Z]?', sku):
            audit['nonstandard_code'] += 1
        else:
            audit['included'] += 1
            sales[sku][week] += int(qty)
    # Rank using only the initial 32 weeks. A future bestseller cannot enter the sample.
    chosen = sorted((k for k,v in sales.items() if sum(v[:32])>0),
                    key=lambda k:(-sum(sales[k][:32]),k))[:100]
    return {k:sales[k] for k in chosen}, dict(audit)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--archive')
    path=parser.parse_args().archive
    if path:
        data=Path(path).read_bytes()
    else:
        with urlopen(URL,timeout=90) as response:
            data=response.read(40_000_000)
    if hashlib.sha256(data).hexdigest()!=DIGEST:
        raise ValueError('Unexpected archive hash')
    with ZipFile(io.BytesIO(data)) as z:
        book=load_workbook(io.BytesIO(z.read('Online Retail.xlsx')),read_only=True,data_only=True)
        rows=book.active.iter_rows(min_row=2,max_col=6,values_only=True)
        sales,audit=aggregate(rows)
        book.close()
    path=Path(__file__).resolve().parent/'web/sample.json'
    path.write_text(json.dumps(dict(audit=audit,sales=sales),separators=(',',':')))
    print(audit,len(sales))


if __name__=='__main__':
    main()
