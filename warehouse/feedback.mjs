// Full scenario grid on previously ranked catalogs. No raw histories in the output.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capacities,packs,delays,signals,allocationRules,compareSignals} from '../web/stockflow.mjs';

const restricted=process.argv[2]==='--sales-caps';
const groups=JSON.parse(readFileSync(0,'utf8'));
assert.deepEqual(Object.keys(groups),['1','101','501','1501','2501']);
const ids=new Set();
const columns=['capacity','opening','inTransit','ordered','received','observed','filled',
               'short','empty','adjusted','abstained','closing','stockWeeks'];
const header=['firstRank','percent','lead','pack','rule','signal',...columns];
if (restricted) header.push('underfilledWeeks');
const rows=[header.join(',')];
for(const [firstRank,group] of Object.entries(groups)) {
  const records=Object.entries(group).map(([sku,y])=>({sku,y}));
  assert.equal(records.length,100);
  for (const {sku} of records) {
    assert(!ids.has(sku));
    ids.add(sku);
  }
  for(const percent of capacities) for(const lead of delays) for(const pack of packs) {
    for(const rule of allocationRules){
      const settings={percent,lead,pack,rule};
      const results=compareSignals(records,settings,false,restricted);
      let common;
      for(const signal of signals){
        const {totals,weeks}=results[signal];
        const start=[totals.capacity,totals.opening,totals.inTransit,totals.observed];
        common??=start;
        assert.deepEqual(start,common);
        const stats=columns.map(key=>totals[key]);
        if (restricted) {
          const caps=results.sales.weeks;
          assert(weeks.every((w,i)=>w.ordered<=caps[i].ordered && w.received<=caps[i].received));
          stats.push(weeks.filter((w,i)=>w.ordered<caps[i].ordered).length);
        }
        assert(stats.every(v=>Number.isSafeInteger(v) && v>=0));
        rows.push([firstRank,percent,lead,pack,rule,signal,...stats].join(','));
      }
    }
  }
}
process.stdout.write(rows.join('\n')+'\n');
