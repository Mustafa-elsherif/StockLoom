# Weekly sales warehouse

This optional DuckDB pipeline reconstructs the public browser sample independently and exports a weekly Parquet table. Run from the root with Python 3.12 and the original [UCI Online Retail ZIP](https://archive.ics.uci.edu/static/public/352/online+retail.zip). Keep it outside the repository.

```sh
python -m pip install -r requirements.txt -r warehouse/requirements.txt
python -m warehouse.build ../retail.zip ../weekly.parquet
python -m warehouse.stress
```

## Real data

Daqing Chen, [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, CC BY 4.0. Changes include filtering, calendar alignment, projection and aggregation.

The verified workbook contains 541,909 rows. The staging CSV stores SKU, relative week, quantity and a sale flag. Customer IDs, invoice numbers, descriptions and locations stay out of the staging projection. Temporary staging ends with the process under normal exit. Use a private temporary directory and do not commit raw data.

| Disposition in precedence order | Rows |
|---|---:|
| Outside 52 complete weeks | 27,850 |
| Cancellation, nonpositive quantity or nonpositive price | 11,394 |
| Nonstandard SKU | 4,414 |
| Included | 498,251 |

The sorted export contains 95,808 observed SKU-week totals across all qualifying products. The browser cohort ranks SKUs by the first 32 weeks only, breaks ties by code and fills missing weeks with zero. Zero means no observed qualifying sale. It cannot distinguish a stockout from absent demand. All 5,200 values and the cohort order matched the published Python calculation. DuckDB 2.0.1 produced a 163,270-byte Zstandard Parquet file here.

## Synthetic scale check

A separate SQL query grouped 10,000,000 generated rows into 260,000 SKU-week groups in 0.9297 seconds on one cloud run. It verified a total of 69,999,985 units against a closed-form sum. This timing includes generation and aggregation only. It excludes real file ingestion and is not a throughput guarantee. The query uses two threads and a 256 MB DuckDB memory setting. Process memory can exceed that setting. This is a single-node test.
