import {benchmark} from './web/core.mjs';
import sample from './web/sample.json' with {type:'json'};
import fs from 'node:fs';
const report=benchmark(sample.sales);
console.table(report.scores);
fs.writeFileSync('web/results.json',JSON.stringify(report,null,2));
const lines=['sku,on_hand,weekly_units'];
for(const [sku,y] of Object.entries(sample.sales))lines.push([sku,Math.round(y.slice(-4).reduce((a,b)=>a+b)/4),y.join(' ')].join(','));
fs.writeFileSync('web/example.csv',lines.join('\n')+'\n');
