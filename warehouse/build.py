"""Verify an independent SQL reconstruction and emit a compressed weekly fact table."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
import duckdb
from .stage import stage

ROOT = Path(__file__).resolve().parents[1]


def aggregate(db, source):
    db.execute("""
        CREATE TEMP TABLE staged AS SELECT * FROM read_csv(?,
        header=true, auto_detect=false, delim=',', quote='"', escape='"',
        columns={'sku':'VARCHAR','week_id':'INTEGER','units':'BIGINT','sale':'INTEGER'})
    """, [str(source)])
    db.execute((ROOT/'warehouse/materialize.sql').read_text())
    audit = dict(db.execute("SELECT disposition,count(*) FROM classified GROUP BY 1").fetchall())
    audit['rows'] = sum(audit.values())
    return dict(audit=audit, sales=dict(db.execute('SELECT * FROM histories').fetchall()))


def verify(db, source, output):
    if output.exists():
        raise FileExistsError(output)
    start = perf_counter()
    result = aggregate(db, source)
    expected = json.loads((ROOT/'web/sample.json').read_text())
    if result != expected or list(result['sales']) != list(expected['sales']):
        raise ValueError('SQL output differs from published Python snapshot')
    db.execute('COPY (SELECT * FROM weekly ORDER BY sku,week_id) TO ? (FORMAT PARQUET, COMPRESSION ZSTD)',
               [str(output)])
    n = db.execute('SELECT count(*) FROM read_parquet(?)', [str(output)]).fetchone()[0]
    return dict(audit=result['audit'], weekly_rows=n, compressed_bytes=output.stat().st_size,
                matched_cells=sum(map(len,result['sales'].values())),
                sql_and_export_seconds=round(perf_counter()-start,3),duckdb=duckdb.__version__)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('archive', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    with TemporaryDirectory() as temp, duckdb.connect(config={'threads':2,'memory_limit':'256MB'}) as db:
        staged = Path(temp)/'orders.csv'
        stage(args.archive, staged)
        print(json.dumps(verify(db, staged, args.output), indent=2))
