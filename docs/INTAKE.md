# Receiving limits

A shipment can exceed a store's receiving capacity even when every SKU request is reasonable in isolation. Which units should be left off the truck? The desk compares proportional cuts with two operational goals, total units covered and complete weekly lines filled. This is an experiment for operators who can treat units as interchangeable in handling cost. It is not a field study or a purchasing service.

## Decision rule

For each item, subtract opening stock from each of its eight most recent weekly sales observations and clamp at zero. The request is the seventh smallest of those eight numbers (nearest-rank P80). Allow an integer delivery between zero and that request. The capacity is the selected percentage of the sum of requests, rounded down. All three policies fill it exactly.

1. **Pro rata.** Scale each request by the common capacity fraction. Assign remaining units by largest fractional remainder.
2. **Volume priority.** For the next unit of an item, count how many of the eight weeks would have used it. Assign units with higher counts first. Share a partial tie group proportionally to group widths by largest remainder. Break exact remainder ties by ascending SKU.
3. **Full lines.** Fund complete weekly requirements for as many historical item-weeks as possible. Allocate spare capacity using the volume rule.

### Volume objective

Let rᵢⱼ be residual sales for item i in prior week j. The empirical objective is the sum of min(xᵢ, rᵢⱼ) across items and weeks. Each additional unit k contributes one point per week with rᵢⱼ ≥ k. These counts never increase as k rises. Thus selecting the highest counts first respects the order of units within each item and maximizes that empirical objective. The implementation processes runs of equal counts instead of individual units. Eight weeks are fixed, so runtime is O(n log n) in the number of items. This is an in-sample result only.

### Complete-line objective

A line means one SKU in one week. Serving 99 of 100 units counts as 99 units covered and one short line. This distinction matters if one partial shipment still requires a follow-up.

For each SKU the only quantities that improve the count are the distinct positive residuals up to the P80 request. Include a zero option, and count repeated residuals at a threshold together. Opening stock already covers zero residuals, which add a constant to all solutions.

The dynamic program stores the least capacity needed to cover exactly h additional historical lines after each prefix of SKUs. Initially only zero hits at zero cost are feasible. For each option costing q and covering k lines, the candidate cost at h + k is the previous cost at h plus q. Reject costs above the limit. This considers one option per SKU, including skipping it, so the largest reachable h is optimal for this sample. Backtrack the chosen options, then spend spare space using the volume rule. Adding units cannot undo any fulfilled line. Equal-cost solutions are resolved in a fixed order by SKU and quantity. This does not guarantee the largest volume among all tied solutions.

With eight weeks per SKU, there are at most 8n + 1 counts and nine choices per SKU. Time and backtracking space grow quadratically in item count, independent of the size of the receiving budget. The importer caps the batch at 1,000 items.

## Historical replay

Daqing Chen's [Online Retail](https://doi.org/10.24432/C5BW33), UCI, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted into weekly positive sales by SKU. The existing pipeline uses the initial 32 weeks to select 100 SKUs. At each of the next 20 weekly cutoffs we compute all three orders from the preceding eight weeks, then reveal the held-out sales. No end-of-series inventory from the template enters the replay. For comparability, every week is an independent zero-opening-stock scenario with immediate supply and no carryover. Local CSV mode uses the supplied stock instead and makes no claim about subsequent sales.

The evaluation covers 615,482 recorded units. Matched units sum the smaller of each delivery and the corresponding observed sales. A short item-week means the delivery fell below those sales. Higher unit coverage can coexist with shortages on more products.

### Volume priority against proportional cuts

| Capacity as % of request | Priority matched | Pro rata matched | Net units | Better / worse weeks | Short item-weeks, priority / pro rata |
|---:|---:|---:|---:|---:|---:|
| 25 | 208,469 | 199,032 | +9,437 | 19 / 1 | 1,741 / 1,685 |
| 50 | 363,818 | 350,944 | +12,874 | 18 / 2 | 1,136 / 1,207 |
| 75 | 452,133 | 444,659 | +7,474 | 18 / 2 | 715 / 755 |
| 90 | 485,995 | 482,145 | +3,850 | 16 / 4 | 548 / 581 |
| 100 | 501,386 | 501,386 | 0 | 0 / 0 | 475 / 475 |

At 50%, both receive 430,871 units. Priority loses 1,034 matched units in week 39 and 220 in week 43. At 25%, it leaves 56 more item-weeks short. If the goal is keeping many lines available, this is a reason to look beyond aggregate units. The 100% tie is a control. The five settings are descriptive sensitivity checks, with no fitted hyperparameters, independent confirmation set or claim of statistical significance. This is a separate rule from the multi-week forecast planner.

### Complete lines against volume priority

The line rule was developed after observing shortages in the volume experiment. We reuse the same weeks to explain the trade-off. They are not a new independent validation set.

| Capacity | Units received | Short lines, full / volume | Units matched, full / volume | Fewer short lines | Units sacrificed |
|---:|---:|---:|---:|---:|---:|
| 25% | 215,431 | 1,262 / 1,741 | 166,270 / 208,469 | 479 | 42,199 |
| 50% | 430,871 | 887 / 1,136 | 312,278 / 363,818 | 249 | 51,540 |
| 75% | 646,305 | 614 / 715 | 433,859 / 452,133 | 101 | 18,274 |
| 90% | 775,565 | 512 / 548 | 484,209 / 485,995 | 36 | 1,786 |
| 100% | 861,749 | 475 / 475 | 501,386 / 501,386 | 0 | 0 |

At 25% the line rule reduced short lines in all 20 weeks compared with volume priority. It also covered fewer units than proportional cuts. At 50% the desk reports 320 net lines filled against **pro rata** (1,207 minus 887). The difference against **volume** is 249. The highlighted table row and the objective column in the downloaded plan identify the active rule.

The policy is a deterministic optimizer. It uses neither a pretrained model nor a fitted predictor. The interactive replay recomputes allocations in the browser. The recorded data are historical sales. Local CSV mode has no future labels and shows allocations only.

## Reproduction and limits

Run `node evaluate-intake.mjs`, `node evaluate-coverage.mjs` and `node --test` at the repository root. Inspect [100 weekly comparisons across three rules](../web/coverage-weeks.csv), [aggregate scores](../web/coverage-results.json) and the [volume study](../web/intake-results.json). Tests compare volume and full lines against 240 and 320 exhaustive small cases respectively, perturb future data, exercise high quantities and validate the published rows. The Pages browser suite checks uploads, exports and invalid input handling.

The historical records omit unmet demand, different handling volumes, profit margins and real replenishment decisions. Coverage does not estimate revenue, actual availability or reduced waste. The method is motivated by [Levi et al., The Data-Driven Newsvendor Problem (2015)](https://doi.org/10.1287/opre.2015.1422). We do not assume independent retail weeks or import the paper's theoretical guarantees.

Context photograph by [14GTR, V&A East Storehouse](https://commons.wikimedia.org/wiki/File:Storage_racking_at_V%26A_East_Storehouse.jpg), [CC0](https://creativecommons.org/publicdomain/zero/1.0/), resized and cropped for the display. Local IBM Plex Sans is distributed with its [font license](../web/ibm-plex-sans-LICENSE.txt).

## Single-file version

Run `python build_offline.py` from the repository root to write a new `StockLoom-Receiving.html`. The packager refuses to overwrite existing files. It includes sales totals, downloadable CSVs, image, typeface and license notices. The bundled page allows only the embedded script and style by digest, and loads no remote data. Source and attribution links open external sites when followed.
