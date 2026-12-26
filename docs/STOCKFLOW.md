# When sales hide demand

A retailer ordering from past sales can run into a feedback loop. An empty shelf limits sales, a low sales count shrinks the next request, and the next delivery falls short again. Yet a store can also boost coverage simply by taking more stock. This experiment separates the amount shipped from how those units are distributed.

## The control changes the conclusion

In the reference setting the truck holds 100% of mean weekly unit sales in the first 32 weeks, rounded down to complete cases of 12. Each catalog has a separate truck, one week of transit and proportional cuts. The five catalogs together have 873,651 recorded units in weeks 37–52.

| Information used after each week | Units received | Units filled | Fill rate | Short item-weeks | Ending stock | Stock-unit-weeks |
|---|---:|---:|---:|---:|---:|---:|
| Sales only | 605,796 | 606,682 | 69.44% | 2,461 | 31,206 | 705,841 |
| Conditional median | 654,096 | 639,449 | 73.19% | 2,321 | 46,739 | 824,700 |
| Kaplan–Meier | 655,332 | 639,561 | 73.21% | 2,337 | 47,863 | 829,162 |
| Demand logged in full | 670,836 | 651,480 | 74.57% | 2,447 | 51,448 | 903,627 |

The Kaplan–Meier rule filled **32,879 more units** than sales alone. It also received 49,536 more and finished with 16,657 more. Against the simple median the gain shrank to 112 units and there were 16 **more** short item-weeks. Sales-only coverage exceeds receipts because there was stock on hand before scoring began.

### Same weekly shipments

For each catalog, schedule the dispatch quantity chosen by sales only as the maximum for that week. Let the other policies divide that quantity using their own information. A rule can request fewer cases. The evaluator counts each underfilled week. No policy underfilled this cap in the published grid. The offline tool flags mismatches on other histories. This is an asymmetric control anchored to the sales-only schedule.

| Information | Units received | Units filled | Change vs sales | Short item-weeks | Ending stock |
|---|---:|---:|---:|---:|---:|
| Sales only | 605,796 | 606,682 | 0 | 2,461 | 31,206 |
| Conditional median | 605,796 | 606,195 | −487 | 2,555 | 31,693 |
| Kaplan–Meier | 605,796 | 606,371 | **−311** | 2,581 | 31,517 |
| Demand logged in full | 605,796 | 601,938 | −4,744 | 2,776 | 35,950 |

With the same shipments, the apparent advantage disappears. Even full observation can perform poorly because the allocation rule is a heuristic. This says nothing about the theoretical value of more information to an optimal planner.

### Sensitivity across all five catalogs

Each of the five cohorts uses 5 capacities × 3 delays × 3 pack sizes × 3 allocation rules. Each of these 675 settings has four observation methods under both experiments, for 5,400 recorded paths. There are only 16 evaluation dates. Repeated settings share data and are not independent trials.

| Kaplan–Meier vs sales only | More units filled | Fewer | Tied |
| --- | ---: | ---: | ---: |
| Same truck capacity | 528 | 140 | 7 |
| Same dispatch limits | 308 | 360 | 7 |

The biggest loss under matched shipments is 7,031 units on ranks 1–100 with a two-week lead, six units per case, full-line allocation and 100% capacity. In the flexible run at the reference setting, Kaplan–Meier beats sales by 22,046 units in the top 100, then by 6,089, 4,698, −11 and 57 in the other catalogs. At matched shipments those five differences become +323, −210, −434, −47 and +57.

## Data and chronology

Daqing Chen, [Online Retail](https://doi.org/10.24432/C5BW33), UCI, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted into 52 complete weeks of positive sales per product. The verified workbook has 541,909 rows. The [warehouse](../warehouse/README.md) retained 498,251 rows and produced 95,808 nonempty product-week totals. All public inputs are weekly product counts. No invoice, customer, address or payment fields are used as predictors.

- Weeks 1–32 set the product ranks and the truck capacity. Cohorts use ranks 1–100, 101–200, 501–600, 1,501–1,600 and 2,501–2,600. Membership uses only earlier sales, with ties broken by product code. See [catalog sampling](CATALOGS.md).
- Weeks 33–36 warm up an empty store. Every signal sees the same recorded history during this period. Within each setting all four methods start week 37 with identical on-hand stock, scheduled deliveries and raw observations.
- At the start of a week, receive due cases. For each product subtract stock plus remaining inbound units from each of the previous eight overlapping totals of length lead + 1. Round positive residuals up to whole cases. Request the seventh smallest result, the empirical 80th percentile.
- Allocate each truck by proportional cuts, likely case use or complete lines. The latter two reuse the [receiving optimizer](INTAKE.md) on case counts. Case use counts touched packs. It need not maximize individual units filled. Dispatch before seeing current sales. Zero-delay cases arrive immediately. Avoid dispatches arriving after week 52.
- Treat recorded sales as an external demand trace. Fulfill up to available stock, lose the rest and carry unsold units forward. Update signals only after filling demand. A short item-week has at least one unfilled unit. An empty shelf can also be exact sell-through. Each stock-unit-week is one unit still held at a weekly close.

### Signals

Sales only appends the units actually filled. Full logging appends the external trace even after a simulated shortage. It is a comparison with privileged observations. For the two statistical rules, a positive closing balance gives an exact observation. Zero closing balance provides only a lower bound b equal to units filled.

The simple median takes the lower median of the preceding 32 raw counts at least b. The Kaplan–Meier variant estimates a conditional median on the same tail, retaining censoring flags. At each distinct count it removes lower bounds before exact events because demand equal to a sold-out quantity remains possible. For d exact events among n remaining observations, multiply survival by (n − d) / n. Stop at the first survival of one half or less. Without an identified median use b and record an abstention. Inferred counts enter the request history but never become estimator training labels.

The statistical rules refit online from previous observations. No neural weights, pretrained model or model service is involved. The matched schedule uses the baseline's dispatch at the same decision time. It never uses a later sale to constrain an earlier order.

### Limits and research context

[Huh et al. (2011)](https://www.jstor.org/stable/23013156) motivate using product-limit estimates for censored inventory data. [Sachs and Minner (2014)](https://doi.org/10.1016/j.ijpe.2013.04.039) discuss estimating demand under stockouts. This implementation combines a rolling conditional estimator with a fixed case allocation heuristic and a paired dispatch control. It does not reproduce the papers or inherit their theoretical guarantees.

The historical retailer may already have lost sales. The replay imposes an extra layer of simulated censoring. Censoring can be informative, weekly observations can be dependent, and the start period assumes full logging. The five cohorts share one retailer and calendar. Delivery delays, uniform case sizes, fixed capacity and the absence of backorders are assumptions. These results cannot establish real demand, service savings, causal effects or profit. The dispatch control was added after observing the higher receipts. It is a diagnostic on reused data.

## Reproduce

Use Python 3.12 and Node 24. Install requirements from the repository root and warehouse directory. Keep the [UCI archive](https://archive.ics.uci.edu/static/public/352/online+retail.zip) outside the repository. Each target must be a fresh path.

```sh
python -m warehouse.feedback ../retail.zip ../open.csv
python -m warehouse.feedback ../retail.zip ../fixed.csv --sales-caps --catalogs ../other.json
python -c "from pathlib import Path as P; assert all(P(a).read_bytes()==P(b).read_bytes() for a,b in [('../open.csv','web/stockflow.csv'),('../fixed.csv','web/dispatch.csv'),('../other.json','web/other-catalogs.json')])"
node --test tests/stockflow.test.mjs tests/feedback.test.mjs
```

[Flexible receipts](../web/stockflow.csv) · [Baseline schedule](../web/dispatch.csv) · [Additional weekly counts](../web/other-catalogs.json) · [Simulator](../web/stockflow.mjs)

## Browser and offline copies

Run `python build_shelf.py` for the standalone file. The browser uses the same allocator and estimator as the warehouse evaluator. Select a week on either chart to review opening stock, receipts, filled units and closing stock. The dataset selectors refer to sales ranks in the first 32 weeks. Export writes 48 rows of weekly aggregate counts, with no identifiers. Repeated settings should be analyzed separately.

The empty-shelf photograph is [Raysonho @ Open Grid Scheduler / Scalable Grid Engine, Greater Toronto, March 2020](https://commons.wikimedia.org/wiki/File:EmptyShelvesNoFrillsCOVID19.jpg), [CC0](https://creativecommons.org/publicdomain/zero/1.0/), resized for web delivery. It illustrates empty shelves and does not depict the retailer in the study. [IBM Plex Sans](../web/ibm-plex-sans-LICENSE.txt) is packaged locally.

## Joint outcomes under the shipment control

[Executed notebook](../research/paired-outcomes.ipynb). The question here is stricter than counting unit gains. Can the policy both cover more units and leave fewer item-weeks short? An exact tie on either outcome goes into the last column.

| Allocation rule | Both improve | Only units improve | Only shortages improve | Both worse | Any tie |
|---|---:|---:|---:|---:|---:|
| Pro rata | 6 | 64 | 31 | 117 | 7 |
| Case use | 28 | 178 | 3 | 9 | 7 |
| Full lines | 23 | 2 | 187 | 11 | 2 |

This comparison uses Kaplan–Meier against sales only. The simple conditional median improved both outcomes in 86 settings against the same baseline. These totals describe the selected grid, not probabilities for future retailers. Python 3.12, pandas 2.2.3, Matplotlib 3.10.8 and IPython were used to execute the notebook. A separate [standard library test](../tests/test_joint_outcomes.py) checks the outcome counts directly from the paired CSV.
