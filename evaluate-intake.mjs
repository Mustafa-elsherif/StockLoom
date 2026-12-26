import {writeFileSync} from 'node:fs';
import sample from './web/sample.json' with {type:'json'};
import {series,replay} from './web/intake.mjs';
const grid=[25,50,75,90,100];
const report=grid.map(p=>series(sample.sales,p));
console.table(report);
const audit=['week,percent,requested,received,observed,matched_priority,matched_proportional,short_skus_priority,short_skus_proportional'];
for(const share of grid)for(let i=32;i<52;i++){
  const {week,requested,used,demand,priority:a,proportional:b}=replay(sample.sales,i,share);
  audit.push([week,share,requested,used,demand,a.matched,b.matched,a.shortItems,b.shortItems].join(','));
}
writeFileSync('web/intake-weeks.csv',audit.join('\n')+'\n');
writeFileSync('web/intake-results.json',JSON.stringify(report,null,2)+'\n');
