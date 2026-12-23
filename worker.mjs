import fs from 'node:fs';
import {parseCSV,plan} from './web/core.mjs';
const params=JSON.parse(fs.readFileSync(0,'utf8'));
const local=fs.existsSync('inventory.csv');
const file=local?'inventory.csv':'web/example.csv';
const stat=fs.lstatSync(file);
if(!stat.isFile()||stat.size>2000000)throw Error('Invalid input');
const rows=parseCSV(fs.readFileSync(file,'utf8'));
let items;
if(params.sku){
 const row=rows.find(r=>r.sku===params.sku);
 if(!row)throw Error('Unknown SKU');
 items=[50,80,95].map(percentile=>({percentile,...plan(row,params.weeks,percentile/100)}));
}else{
 items=rows.map(r=>plan(r,params.weeks,params.percentile/100)).sort((a,b)=>b.order-a.order).slice(0,params.limit);
}
console.log(JSON.stringify({source:local?'local':'demo',weeks:params.weeks,items}));
