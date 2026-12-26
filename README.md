# StockLoom

StockLoom helps a retail team review weekly replenishment, test a receiving limit and measure how a stockout can distort the next order. All three browser tools run locally in the tab. A read-only MCP server supports inventory review.

[Replenishment planner](https://mustafa-elsherif.github.io/StockLoom/) · [Receiving limits](https://mustafa-elsherif.github.io/StockLoom/intake.html) · [Empty shelf test](https://mustafa-elsherif.github.io/StockLoom/shelf.html) · [Security](SECURITY.md) · [Pilot scope](SERVICES.md)

## The empty shelf test

A demand estimate can look better simply because the store accepts more goods. This simulator runs a second comparison with each shipment capped at the original sales-only order. It carries unsold inventory forward, keeps track of incoming cases and exposes the weeks that drive the result.

![The same demand signal with flexible receipts and a matched weekly dispatch schedule](docs/shelf.jpg)

At one week of lead time, 12 units per case, proportional cuts and 100% of historical truck volume, the reference study spans 500 products and 16 scored weeks. The same 873,651 recorded units appear in every comparison.

| Policy | Units received | Units filled | Ending stock |
| --- | ---: | ---: | ---: |
| Sales only | 605,796 | 606,682 | 31,206 |
| Kaplan–Meier estimate at the same truck capacity | 655,332 | 639,561 | 47,863 |
| Kaplan–Meier estimate with the sales-only dispatch limits | 605,796 | 606,371 | 31,517 |

**The apparent gain of 32,879 filled units became a loss of 311 when weekly shipments matched.** Across 675 catalog settings, the estimator won 308, lost 360 and tied 7 on matched deliveries. These are overlapping simulations on a single retailer. They cannot establish real demand or economic savings.

[Study, data and limitations](docs/STOCKFLOW.md) · [Flexible results](web/stockflow.csv) · [Controlled results](web/dispatch.csv) · [Simulator](web/stockflow.mjs)

[Open the executed paired-outcomes notebook](research/paired-outcomes.ipynb) to see when both objectives improve. With matched receipts the Kaplan–Meier rule covered more units **and** left fewer lines short in 57 of 675 settings. The simpler conditional median did so in 86. The notebook separates ties from strict wins and includes a chart by allocation rule.

Try ranks 1–100, two weeks of transit, six units per case, full lines and 100% capacity. Select a bar to inspect one week's flow. The matched estimate loses 7,031 units over the full horizon in this setting.

For a portable copy, run `python build_shelf.py` and open `StockLoom-Shelf.html`. The study accepts a separate history-only template with columns `sku,weekly_units`. Use 52 weekly quantities per product, up to 200 products and 200 KB. A current stock level would reveal information from the end of the replay. Leave it out. The export has three paths × 16 weeks and omits product identifiers.

## Receiving limits

[Open the receiving desk](https://mustafa-elsherif.github.io/StockLoom/intake.html) · [Study and limits](docs/INTAKE.md) · [Weekly results](web/coverage-weeks.csv)

One truck, two goals. Choose whether to cover more units or fill the complete weekly requirement for more products. Compare both with proportional cuts at the same capacity. Use the built-in replay, import a local CSV or call the read-only MCP tool.

At 25% capacity, prioritizing whole lines left **1,262 short item-weeks** against **1,741** under volume priority. The trade-off was 42,199 fewer units covered. These are historical simulations over 100 products and 20 weeks. No predictive model was trained for the receiving desk.

[Does that result extend beyond the bestsellers?](docs/CATALOGS.md) On 400 other products at the same quarter-capacity setting, the full-line rule left 1,074 fewer item-weeks short and covered 26,067 fewer units than volume priority. These products share the same retailer and dates. Open **Beyond the top 100** in the desk, choose 50% and inspect the two exceptions in weeks 38 and 45.

Try week 39 at 50% capacity. Switch goals, watch the selected week stay fixed and export the allocation for review. For a standalone copy, run `python build_offline.py StockLoom-Tradeoffs.html`.

![StockLoom receiving desk with equal-capacity comparisons](docs/intake.jpg)


[DuckDB warehouse and 10M-row scale check](warehouse/README.md)

[Open demo](https://mustafa-elsherif.github.io/StockLoom/) · [Paid integration](SERVICES.md) · [Releases](https://github.com/Mustafa-elsherif/StockLoom/releases) · [Tests](https://github.com/Mustafa-elsherif/StockLoom/actions)

[Benchmark](web/results.json) · [Security](SECURITY.md)

## Replenishment planner

Compare five forecasters, choose a replenishment horizon and export a suggested order sheet for human review.

Data adapted from Daqing Chen, [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Only weekly quantities by stock code are included. Sample inventory levels are simulated. Code by Mustafa ElSherif under MIT.

![One-week demand error](docs/results.svg)

## Two ways to use StockLoom

**[Open the planner](https://mustafa-elsherif.github.io/StockLoom/)** to load the demo or a local CSV. Pick a horizon of one to four weeks, edit stock levels and export a review sheet. All calculations run in the tab. The export contains all SKUs, even when search is active.

**Connect a local MCP client** to review suggestions programmatically. The server uses the same JavaScript functions as the browser. The planning tools read a fixed `inventory.csv` beside the script when present, otherwise they label results as demo data. The stockout audit uses a separate, explicit input policy. The tools expose inventory summaries to your MCP client. Review its privacy settings before loading business records.

| Tool | Arguments | Returns |
| --- | --- | --- |
| priority_orders | weeks, percentile, limit | Up to 50 items by proposed quantity |
| inspect_item | sku, weeks | An item's forecast at the 50th, 80th and 95th residual percentiles |
| receiving_plan | capacity, objective, limit | One-week intake under an absolute unit cap. Totals only unless item details are requested. |
| audit_stockouts | source, signal, percent, lead, pack, rule | Aggregate counts from a paired replay. Defaults to the 500-product public sample. |

Call `audit_stockouts` with `{}` to reproduce both headline comparisons. Inspect `weeklyReceiptsMatch` before interpreting `filledDelta.salesLimits`. The audit never returns product codes or individual weekly observations.

For a local audit with an authorized client, place a two-column historical file named `shelf-history.csv` beside the server, set `STOCKLOOM_ALLOW_SHELF_FILE=1` in that server's environment and explicitly request `{"source":"local","signal":"median","percent":100,"lead":1,"pack":12,"rule":"proportional"}`. Remove the file and restart without the opt-in to disable access. The default call always uses public data.

For example, call `receiving_plan` with `{"capacity":1000,"objective":"lines","limit":0}`. Use `units` to prioritize volume or `lines` to prioritize whole weekly item requirements. The limit controls the number of changed SKUs returned, from 0 to 50. It does not affect the allocation. The response omits on-hand quantities and histories. Item IDs and quantities are still business data. Only opt into details with permission.

## Bring weekly sales to the planner and receiving desk

Download the [template](web/example.csv). Use the exact header. Each item needs 32–104 weekly quantities separated by spaces, oldest first. Include zero for a known zero-sales week. Resolve missing records before importing. Use non-negative integer counts and compact alphanumeric stock codes. Maximum size is 2 MB or 1,000 rows. No customer fields are needed.

The selector estimates mean absolute error across 16 historical origins for the chosen horizon. It compares last week, four- and twelve-week means, an eight-week median and Croston with SBA correction for intermittent demand. The proposed order is the positive part of projected demand plus a non-negative error buffer minus available stock, rounded up. Overlapping windows and a small error sample limit uncertainty estimates.

## Benchmark

![A plain median is hard to beat. Mean absolute error in units. Shorter is better.](docs/diagrams/results.webp)

| Method | MAE in units | WAPE |
| --- | ---: | ---: |
| Last week | 209.46 | 68.06% |
| Four-week mean | 174.49 | 56.70% |
| Twelve-week mean | 166.21 | 54.01% |
| Eight-week median | **157.77** | **51.27%** |
| Croston SBA | 174.94 | 56.85% |
| Adaptive method | 161.36 | 52.43% |

The adaptive strategy improves over the last observed week but trails the fixed median. These errors are substantial. Review every suggestion. There is no supplier integration or automatic purchasing.

The [pipeline](prepare.py) reads 541,909 records, keeps 498,251 qualifying lines and groups 52 complete weeks starting December 6, 2010. It excludes canceled transactions, free lines and nonstandard codes. The 100 products were selected on volume in the first 32 weeks. Backtests at weeks 33–52 use only earlier observations. The data represents sales, which can understate underlying demand during stockouts.

## How it works

![How it works. Weekly sales: By stock code, from a CSV that stays in the tab. Five forecasters: And one that picks among them. Backtest: Each is judged on weeks it had not seen. Buffer: From how wrong it was before. Order sheet: For a person to review.](docs/diagrams/how-it-works.webp)

## Run from source

Python 3.12, Node.js 24. Use a fresh virtual environment.

```sh
python -m pip install -r requirements.txt -r warehouse/requirements.txt
python prepare.py
node evaluate.mjs
node --test
python -m unittest discover -s tests -v
python -m http.server 8080 --directory web --bind 127.0.0.1
```

The two data preparation commands are optional. To connect MCP, set the absolute paths in this client configuration. No HTTP listener is required for the tools.

```json
{"mcpServers":{"stockloom":{"command":"/path/to/.venv/bin/python","args":["/path/to/StockLoom/server.py"]}}}
```

## Browser checks

CI runs the main interaction at 390 × 844 and 1366 × 900 before deployment. To reproduce locally, install Playwright 1.56.0 and Google Chrome, then run `python tests/browser_smoke.py`. Set `CHROME_BIN` if Chrome is outside your PATH.
