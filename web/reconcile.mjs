// A sensitivity analysis within an SKU and week. Never match customer records.
export function reconcile(sales, cancellations) {
  const codes = Object.keys(sales);
  const adjusted = {}, totals = Array.from({ length: 52 }, () => ({
    gross: 0, cancellations: 0, offset: 0, adjusted: 0, excess: 0, leader: null, largest: 0,
  }));
  if (!codes.length || codes.length !== Object.keys(cancellations).length) throw Error('Catalog mismatch');
  for (const sku of codes.sort()) {
    const y = sales[sku], c = cancellations[sku];
    for (const series of [y, c]) {
      if (!Array.isArray(series) || series.length !== 52 ||
          Array.from(series).some(v => !Number.isSafeInteger(v) || v < 0))
        throw Error('Expected 52 non-negative weekly quantities');
    }
    adjusted[sku] = y.map((gross, i) => {
      const offset = Math.min(gross, c[i]), week = totals[i];
      week.gross += gross;
      week.cancellations += c[i];
      week.offset += offset;
      week.adjusted += gross - offset;
      week.excess += c[i] - offset;
      if (gross > week.largest) {
        week.largest = gross;
        week.leader = sku;
      }
      return gross - offset;
    });
  }
  return { totals, adjusted };
}

export function summary(rows) {
  const fields = ['gross', 'cancellations', 'offset', 'adjusted', 'excess'];
  return Object.fromEntries(fields.map(key => [key, rows.reduce((n, row) => n + row[key], 0)]));
}
