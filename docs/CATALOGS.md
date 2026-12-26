# Do the results survive outside the bestsellers?

When a store has space for only a quarter of its usual request, should it favor units or complete weekly item requirements? The [initial study](INTAKE.md) used the 100 most frequently sold products by volume. We kept its two rules and proportional baseline fixed and ran them on another 400 products, including much slower sellers.

[Download the 400 observations](../web/cross-catalog.csv) · [Data processing](../warehouse/replicate.py) · [Evaluation](../warehouse/replay.mjs)

## Product selection

1. Rebuild 95,808 product-week totals from the verified UCI archive. Check the existing top-100 histories and filter counts against the published sample.
2. Rank the 3,421 eligible products with positive sales in weeks 1–32 by descending units sold in that window, breaking ties by ascending code. Later sales have no role in admission.
3. Take four separate 100-product catalogs starting at ranks 101, 501, 1,501 and 2,501. Check disjointness against each other and the original 100. Do not replace products that stop selling.
4. Give each catalog its own capacity at each origin. Use the preceding eight weeks to order, then reveal the next week. Evaluate weeks 33–52 at 25%, 50%, 75%, 90% and 100% of the request. The 400 rows are four catalogs × twenty weeks × five capacities. The same sales appear at every capacity. Never add sales across capacities.

This is a product holdout within the same retailer and period. Catalogs share seasonal shocks. These bands deliberately sample different volumes and do not represent the entire retailer. We did not tune parameters or train a model.

## Quarter-capacity results

A short line is a product-week with less delivered than sold. A zero-sales week cannot be short. Of 8,000 item-weeks, 5,803 had sales, totaling 464,905 observed units. Each method received 160,700 units.

| Initial rank | Active item-weeks | Short lines, volume / full / pro rata | Matched units, volume / full / pro rata |
| --- | ---: | ---: | ---: |
| 101–200 | 1,886 | 1,615 / 1,298 / 1,563 | 100,043 / 84,653 / 96,365 |
| 501–600 | 1,720 | 1,322 / 1,062 / 1,295 | 30,212 / 24,395 / 28,115 |
| 1,501–1,600 | 1,401 | 1,066 / 773 / 1,055 | 9,455 / 6,673 / 8,903 |
| 2,501–2,600 | 796 | 683 / 479 / 679 | 5,329 / 3,251 / 4,852 |
| All four | 5,803 | 4,686 / 3,612 / 4,592 | 145,039 / 118,972 / 138,235 |

The full-line rule reduced shortages by 1,074 item-weeks compared with volume priority and matched 26,067 fewer units. It left fewer short lines in 79 catalog-weeks and tied in one. For the slowest group, each 204 fewer short lines came at a cost of 2,078 fewer matched units in total. Proportional allocation ranked between the two alternatives on both outcomes at this setting.

## Where the preferred rule lost

| Capacity | Volume short | Full lines short | Pro rata short | Full lines vs volume, fewer / more / equal short lines across 80 catalog-weeks |
| ---: | ---: | ---: | ---: | ---: |
| 25% | 4,686 | 3,612 | 4,592 | 79 / 0 / 1 |
| 50% | 3,305 | 2,629 | 3,361 | 76 / 2 / 2 |
| 75% | 2,308 | 1,985 | 2,439 | 71 / 2 / 7 |
| 90% | 1,923 | 1,773 | 1,989 | 58 / 3 / 19 |
| 100% | 1,716 | 1,716 | 1,716 | 0 / 0 / 80 |

At 50% capacity, full lines lost to volume priority in week 45 for ranks 101–200 (47 vs 46 short) and week 38 for ranks 501–600 (35 vs 34 short). At 25% volume priority lost to pro rata on matched units in 13 of 80 catalog-weeks. Even when every request fit, all three rules missed 1,716 lines. That remaining gap arises from the request policy and the sales history, beyond what reallocation alone can address.

These are simulated deliveries against recorded sales. They cannot establish profit, customer service improvements or real stockout reduction. Each replay resets inventory to zero. Sales may be censored by historical stockouts. Prices, substitutions, product dimensions, delivery delays and repeat orders are absent.

## Reproduce

Use the pinned Python dependencies from the [warehouse instructions](../warehouse/README.md) and Node 24. Keep the UCI archive outside the repository. The program verifies its digest and writes only aggregate counts to a new file. It refuses to replace an existing path.

```sh
python -m warehouse.replicate ../retail.zip ../replication.csv
python -c "from pathlib import Path as P; assert P('../replication.csv').read_text() == P('web/cross-catalog.csv').read_text()"
python -m unittest discover -s tests -p test_replicate.py
```

Data by Daqing Chen, [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted by filtering, weekly grouping, historical ranking and simulation. No customer fields, individual purchases or raw workbook are distributed.
