import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reconcile, summary } from '../web/reconcile.mjs';
import { compare, weekly } from '../research/reconcile.mjs';
import sample from '../web/sample.json' with {type:'json'};
import audit from '../web/catalog-audit.json' with {type:'json'};
import report from '../web/audit-results.json' with {type:'json'};

const {sales} = sample;
const series = (...start) => [...start, ...Array(52 - start.length).fill(0)];

test('cancellations cannot consume sales of another SKU or week', () => {
  const gross = { a: series(2, 10), b: series(20) };
  const { adjusted, totals } = reconcile(gross, { a: series(5), b: series(0, 7) });
  assert.deepEqual(adjusted.a, series(0, 10));
  assert.deepEqual(adjusted.b, gross.b);
  assert.equal(gross.a[0], 2);
  assert.equal(totals[2].leader, null);
  assert.deepEqual(summary(totals), {gross:32, cancellations:12, offset:2, adjusted:30, excess:10});
});

test('reject partial, misaligned or corrupt history', () => {
  for (const other of [{}, {b: series()}, {a: [1]}, {a: series(-1)}, {a: series(0.5)}])
    assert.throws(() => reconcile({a:series()}, other));
});

test('the public control totals reconcile to each week and the benchmark regenerates', () => {
  const {totals} = reconcile(sales, audit.cancellations);
  assert.deepEqual(Object.keys(sales).sort(), Object.keys(audit.labels).sort());
  assert.equal(totals[6].leader, '23166');
  assert.equal(totals[6].largest, 74215);
  assert.equal(totals[6].adjusted, 17563);
  assert.equal(audit.cancellations['23166'][6], 74215);
  for (const w of totals) {
    assert.equal(w.gross - w.adjusted, w.offset);
    assert.equal(w.cancellations - w.offset, w.excess);
  }
  assert.deepEqual(summary(totals), report.totals);
  assert.equal(weekly(totals), readFileSync(new URL('../web/audit-weeks.csv', import.meta.url), 'utf8'));
  assert.deepEqual(compare(sales, audit.cancellations), report);
});
