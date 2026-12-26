"""Build a paired stock-flow study using only the verified UCI workbook."""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import duckdb
from .build import ROOT, aggregate
from .replicate import catalogs
from .stage import stage


def rebuild(archive, output, restricted=False, catalogs_output=None):
    if output.exists():
        raise FileExistsError(output)
    if catalogs_output is not None and (catalogs_output.exists() or catalogs_output.resolve()==output.resolve()):
        raise FileExistsError(catalogs_output)
    reference = json.loads((ROOT / "web" / "sample.json").read_text())
    with TemporaryDirectory() as temp, duckdb.connect(config={"threads": 2, "memory_limit": "256MB"}) as db:
        source = Path(temp) / "projection.csv"
        stage(archive, source)
        if aggregate(db, source) != reference:
            raise ValueError("Reference sample mismatch")
        groups = {1: reference["sales"], **catalogs(db, reference["sales"])}
    command = ["node", str(ROOT / "warehouse" / "feedback.mjs")]
    if restricted:
        command.append("--sales-caps")
    result = subprocess.run(
        command,
        input=json.dumps(groups).encode(), capture_output=True, check=True, timeout=300,
    )
    if len(result.stdout.splitlines()) != 2701:
        raise ValueError("Incomplete scenario grid")
    with output.open("xb") as f:
        f.write(result.stdout)
    if catalogs_output is not None:
        groups.pop(1)
        with catalogs_output.open("x", encoding="utf-8", newline="") as f:
            f.write(json.dumps(groups, separators=(",", ":"))+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sales-caps", action="store_true")
    parser.add_argument("--catalogs", type=Path, help="Write the four extra catalogs as weekly SKU totals")
    args = parser.parse_args()
    rebuild(args.archive, args.output, args.sales_caps, args.catalogs)
