"""Synthetic scale check using deterministic sales and an independent control total."""
from time import perf_counter
import json
import duckdb


def benchmark(n=10_000_000):
    if not isinstance(n,int) or not 1 <= n <= 10_000_000:
        raise ValueError('Expected 1 to 10 million rows')
    with duckdb.connect(config={'memory_limit':'256MB','threads':2}) as db:
        start=perf_counter()
        groups,total=db.execute("""
            SELECT count(*),sum(demand) FROM (
              SELECT i%5000 AS sku, (i//5000)%52 AS week_id, sum(1+i%13) AS demand
              FROM range(?) t(i)
              GROUP BY 1,2
            )
        """,[n]).fetchone()
        elapsed=perf_counter()-start
    cycles,tail=divmod(n,13)
    if total!=cycles*91+tail*(tail+1)//2 or groups!=min(n,5000*52):
        raise ValueError('Aggregate checksum failed')
    return dict(synthetic_rows=n,groups=groups,units=total,elapsed_seconds=round(elapsed,4),
                threads=2,duckdb_memory_limit='256MB',duckdb=duckdb.__version__)


if __name__=='__main__':
    print(json.dumps(benchmark(),indent=2))
