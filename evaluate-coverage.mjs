import {series,replay} from './web/intake.mjs';
import {writeFileSync} from 'node:fs';
import data from './web/sample.json' with {type:'json'};
const grid=[25,50,75,90,100];
const report=grid.map(percent=>{
  const u=series(data.sales,percent), l=series(data.sales,percent,'lines');
  if(u.used!==l.used||u.proportional!==l.proportional)throw Error('Baseline mismatch');
  return {percent,capacity:u.used,unitsMatched:u.priority,linesMatched:l.priority,
    proRataMatched:u.proportional,unitsShort:u.shortPriority,linesShort:l.shortPriority,
    proRataShort:u.shortProportional};
});
const csv=['week,percent,capacity,matched_units,matched_lines,matched_pro_rata,short_units,short_lines,short_pro_rata'];
for(const pct of grid)for(let t=32;t<52;t++){
  const u=replay(data.sales,t,pct);
  const l=replay(data.sales,t,pct,'lines');
  const methods=[u.priority,l.priority,u.proportional];
  csv.push([u.week,pct,u.used,...methods.map(r=>r.matched),...methods.map(r=>r.shortItems)].join(','));
}
console.table(report);
writeFileSync('web/coverage-results.json',JSON.stringify(report,null,2)+'\n');
writeFileSync('web/coverage-weeks.csv',csv.join('\n')+'\n');
