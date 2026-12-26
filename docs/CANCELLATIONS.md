# A spike in January

On the week starting 17 January 2011, product 23166 (a ceramic storage jar) accounts for 74,215 of the 91,858 units in the positive-sales sample. Negative cancellation lines for the same product and week total 74,215 units. The aggregates tell us to investigate. They cannot establish which invoices were reversed.

## What the second series measures

The catalog stays fixed at the 100 highest-volume stock codes selected from the first 32 weeks of positive sales. For each stock code in each week, count the absolute negative quantities on positive-price invoices with a C prefix. Subtract up to that product's positive volume in that week. Record any remainder separately. Neither other products nor earlier weeks absorb it.

| Scope | Gross units | Cancellation units | Applied | Excess | After offsets |
| --- | ---: | ---: | ---: | ---: | ---: |
| Week 7 | 91,858 | 74,305 | 74,295 | 10 | 17,563 |
| All 52 weeks | 1,493,306 | 101,812 | 100,859 | 953 | 1,392,447 |

This is a sensitivity check. Cancellations can belong to sales from a different week. Clipping can leave old sales overstated or remove unrelated volume. The measures do not identify net demand, fulfilled orders or revenue. Week 4 contains zero qualifying units. The workbook alone cannot tell us why.

## Does the adjustment help a forecaster?

For the same 2,000 forecasts (100 products × weeks 33–52), score **both** adaptive forecasts against the series after offsets. At each origin the method selector and forecast see only earlier weeks. Smaller mean absolute error is better.

| History | Scoring target | MAE in units |
| --- | --- | ---: |
| Gross, adaptive | After offsets | 160.928 |
| After offsets, adaptive | After offsets | 161.076 |
| After offsets, eight-week median | After offsets | 156.985 |

The adjustment increased adaptive MAE by 0.148 units. There is no improvement here. The original [gross-sales benchmark](../web/results.json) uses a different target. Its results stay separate. Catalog selection, weeks and products overlap, so these trials cannot establish a general policy.

## Reproduce

Use Python 3.12 with the project dependencies and Node 24. Download [Online Retail](https://archive.ics.uci.edu/static/public/352/online+retail.zip) to a private directory. The builder checks the archive digest and all 5,200 positive weekly cells. It reads only the first six columns and selects the most common eligible description per product in weeks 1–32, breaking ties alphabetically.

```sh
python -m warehouse.catalog_audit /private/retail.zip /tmp/catalog-audit.json
cmp /tmp/catalog-audit.json web/catalog-audit.json
node research/reconcile.mjs
node --test tests/reconcile.test.mjs
```

[Weekly aggregates](../web/audit-weeks.csv) · [Scores](../web/audit-results.json) · [Calculation](../web/reconcile.mjs)

Data adapted from Daqing Chen, [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The published files contain selected product descriptions, stock codes, aggregated counts and derived metrics. The original workbook stays outside the repository.
