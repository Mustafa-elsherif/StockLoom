"""Reconcile a fixed public catalog with cancellations inside each week."""
import argparse
from collections import Counter
from contextlib import closing
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
from zipfile import ZipFile

from openpyxl import load_workbook
from prepare import DIGEST, START

ROOT = Path(__file__).resolve().parents[1]


def audit(rows, sales):
    gross = {code: [0] * 52 for code in sales}
    cancellations = {code: [0] * 52 for code in sales}
    names = {code: Counter() for code in sales}
    for invoice, code, description, units, day, price in rows:
        code = str(code)
        if code not in sales or price <= 0:
            continue
        week = (day - START).days // 7
        if not 0 <= week < 52:
            continue
        if str(invoice).startswith("C"):
            if units < 0:
                cancellations[code][week] += -int(units)
            continue
        if units <= 0:
            continue
        gross[code][week] += int(units)
        if week >= 32 or not isinstance(description, str):
            continue
        label = " ".join(description.split())
        if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 &'\"*.,+()/:%-]{1,80}", label):
            names[code][label] += 1
    if gross != sales:
        raise ValueError("Public sales and workbook totals disagree")
    labels = {}
    for code, counts in sorted(names.items()):
        if not counts:
            raise ValueError("Missing product description for " + code)
        labels[code] = min(counts, key=lambda v: (-counts[v], v))
    return {"labels": labels, "cancellations": cancellations}


def build(archive):
    with archive.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != DIGEST:
            raise ValueError("Unexpected archive digest")
    sales = json.loads((ROOT / "web/sample.json").read_text())["sales"]
    with ZipFile(archive) as z:
        stream = BytesIO(z.read("Online Retail.xlsx"))
    with closing(load_workbook(stream, read_only=True, data_only=True)) as book:
        rows = book.active.iter_rows(min_row=2, max_col=6, values_only=True)
        return audit(rows, sales)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = build(args.archive)
    with args.output.open("x", encoding="utf-8", newline="") as out:
        out.write(json.dumps(result, sort_keys=True, separators=(",", ":")) + "\n")
