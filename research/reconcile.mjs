import { writeFileSync } from 'node:fs';
import sample from '../web/sample.json' with {type:'json'};
import audit from '../web/catalog-audit.json' with {type:'json'};
import { reconcile, summary } from '../web/reconcile.mjs';
import { benchmark, plan } from '../web/core.mjs';

export function compare(sales, cancellations) {
  const { adjusted, totals } = reconcile(sales, cancellations);
  // Separate a change in the forecast inputs from a change in the scoring target.
  const common = {};
  for (const [name, history] of [['gross', sales], ['adjusted', adjusted]]) {
    let totalError = 0, forecasts = 0;
    for (const [sku, y] of Object.entries(history)) {
      for (let t = 32; t < 52; t++) {
        const { forecast } = plan({ sku, stock: 0, y: y.slice(0, t) }, 1);
        totalError += Math.abs(adjusted[sku][t] - forecast);
        forecasts++;
      }
    }
    common[name] = { forecasts, mae: totalError / forecasts };
  }
  return { totals: summary(totals), adjusted: benchmark(adjusted), commonTarget: common };
}

export function weekly(totals) {
  const fields = ['gross', 'cancellations', 'offset', 'adjusted', 'excess'];
  return ['week,' + fields.join(','), ...totals.map((row, i) =>
    [i + 1, ...fields.map(key => row[key])].join(','))].join('\n') + '\n';
}

if (import.meta.main) {
  const result = compare(sample.sales, audit.cancellations);
  const { totals } = reconcile(sample.sales, audit.cancellations);
  writeFileSync(new URL('../web/audit-results.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
  writeFileSync(new URL('../web/audit-weeks.csv', import.meta.url), weekly(totals));
  console.log(result);
}
