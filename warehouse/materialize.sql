CREATE TEMP TABLE classified AS
SELECT *, CASE
  WHEN week_id NOT BETWEEN 0 AND 51 THEN 'outside'
  WHEN sale <> 1 OR units <= 0 THEN 'returns_or_free'
  WHEN NOT regexp_full_match(sku, '[0-9]{5}[A-Z]?') THEN 'nonstandard_code'
  ELSE 'included'
END AS disposition
FROM staged;

CREATE TEMP TABLE weekly AS
SELECT sku, week_id, sum(units)::BIGINT AS demand
FROM classified
WHERE disposition = 'included'
GROUP BY sku, week_id;

CREATE TEMP VIEW cohort AS
SELECT sku, sum(demand) AS volume
FROM weekly WHERE week_id < 32
GROUP BY sku
ORDER BY volume DESC, sku
LIMIT 100;

CREATE TEMP VIEW histories AS
SELECT c.sku, list(coalesce(w.demand, 0) ORDER BY calendar.week_id) AS history
FROM cohort c CROSS JOIN range(52) calendar(week_id)
LEFT JOIN weekly w ON w.sku=c.sku AND w.week_id=calendar.week_id
GROUP BY c.sku,c.volume ORDER BY c.volume DESC,c.sku;
