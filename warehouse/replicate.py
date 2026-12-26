"""Replay frozen receiving rules on disjoint groups from UCI Online Retail."""
import argparse
import csv
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import duckdb
from .build import ROOT, aggregate
from .stage import stage

# These are one-based sales ranks. Each range receives a separate truck.
STARTS = (101, 501, 1501, 2501)
PERCENTS = (25, 50, 75, 90, 100)
COLUMNS = (
    "first_rank", "percent", "week", "capacity", "sold", "active_items",
    "volume_matched", "lines_matched", "pro_rata_matched",
    "volume_short", "lines_short", "pro_rata_short"
)


def catalogs(db, excluded, starts=STARTS, size=100):
    """Rank solely on pre-cutoff sales. Resolve ties by SKU before slicing."""
    if size < 1 or size > 1000:
        raise ValueError("Invalid catalog size")
    groups = {}
    seen = set(excluded)
    for start in starts:
        pairs = db.execute("""
            WITH ranked AS (
                SELECT sku, row_number() OVER (ORDER BY sum(demand) DESC, sku) AS pos
                FROM weekly WHERE week_id BETWEEN 0 AND 31 GROUP BY sku
            )
            SELECT r.sku, list(coalesce(w.demand, 0) ORDER BY c.week_id)
            FROM ranked r CROSS JOIN range(52) c(week_id)
            LEFT JOIN weekly w ON w.sku=r.sku AND w.week_id=c.week_id
            WHERE pos >= ? AND pos < ?
            GROUP BY r.sku, r.pos ORDER BY r.pos
        """, [start, start + size]).fetchall()
        group = dict(pairs)
        if len(group) != size or not seen.isdisjoint(group):
            raise ValueError("Overlapping or incomplete catalog")
        if any(len(y) != 52 or sum(y[:32]) <= 0 for y in group.values()):
            raise ValueError("Broken weekly history")
        seen.update(group)
        groups[start] = group
    return groups


def replay(groups):
    """Only aggregate results leave the local evaluation process."""
    job = {"groups": groups, "percents": PERCENTS}
    result = subprocess.run(
        ["node", str(ROOT / "warehouse" / "replay.mjs")],
        input=json.dumps(job), text=True, capture_output=True, check=True, timeout=120,
    )
    rows = json.loads(result.stdout)
    if len(rows) != len(groups) * len(PERCENTS) * 20:
        raise ValueError("Unexpected result count")
    return rows


def rebuild(archive):
    reference = json.loads((ROOT / "web" / "sample.json").read_text())
    with TemporaryDirectory() as temp, duckdb.connect(config={"threads": 2, "memory_limit": "256MB"}) as db:
        source = Path(temp) / "projection.csv"
        stage(archive, source)
        if aggregate(db, source) != reference:
            raise ValueError("Reference sample mismatch")
        return replay(catalogs(db, reference["sales"]))


def save(rows, output):
    with output.open("x", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(COLUMNS)
        writer.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new output file")
    save(rebuild(args.archive), args.output)
