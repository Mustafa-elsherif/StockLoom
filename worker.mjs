import fs from 'node:fs';
import {readWeeks,shelfReport} from './web/shelf-report.mjs';
import {allocate} from './web/intake.mjs';
import {parseCSV,plan} from './web/core.mjs';
const params=JSON.parse(fs.readFileSync(0,'utf8'));
// Use a fixed file and read the same descriptor we verified. Treat an unsafe
// local file as an error, never as a reason to silently switch to demo records.
function readSource(file,maximum=2000000) {
  const stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!stat)return null;
  if(!stat.isFile() || stat.size>maximum)throw Error('Invalid input');
  const fd=fs.openSync(file,fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW||0) | (fs.constants.O_NONBLOCK||0));
  try {
    const checked=fs.fstatSync(fd);
    if(!checked.isFile()||stat.dev!==checked.dev||stat.ino!==checked.ino||checked.size>maximum)
      throw Error('Invalid input');
    const buf=Buffer.alloc(checked.size+1);
    let n=0;
    while(n<buf.length) {
      const length=fs.readSync(fd,buf,n,buf.length-n,null);
      if(!length)break;
      n+=length;
    }
    const final=fs.fstatSync(fd);
    if(n!==checked.size || final.size!==checked.size ||
       final.mtimeMs!==checked.mtimeMs || final.ctimeMs!==checked.ctimeMs)throw Error('Input changed');
    return buf.subarray(0,n).toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}
function audit() {
  const {source,signal,percent,lead,pack,rule}=params;
  const fields=['source','signal','percent','lead','pack','rule','operation'];
  if (!['demo','local'].includes(source) || !['km','median'].includes(signal) ||
      Object.keys(params).some(k=>!fields.includes(k))) throw Error('Invalid study');
  let groups;
  if(source==='local'){
    const history=readSource('shelf-history.csv',200000);
    if(history===null)throw Error('Missing local input');
    groups=[readWeeks(history)];
  } else {
    const top=JSON.parse(readSource('web/sample.json')).sales;
    const more=JSON.parse(readSource('web/other-catalogs.json'));
    groups=[top,...Object.values(more)].map(group=>Object.entries(group).map(([sku,y])=>({sku,y})));
  }
  const {sales,flexible,restricted,products,capacity,underfilled}=
    shelfReport(groups,{percent,lead,pack,rule},signal);
  const counts=({totals:t})=>({filled:t.filled,received:t.received,shortLines:t.short,
      endingStock:t.closing,stockUnitWeeks:t.stockWeeks,abstentions:t.abstained});
  return {source,signal,percent,lead,pack,rule,products,weeklyCapacity:capacity,
    scoredWeeks:16,observed:sales.totals.observed,weeklyReceiptsMatch:underfilled===0,
    underfilledDispatches:underfilled,salesOnly:counts(sales),sameCapacity:counts(flexible),
    salesLimits:counts(restricted),
    filledDelta:{sameCapacity:flexible.totals.filled-sales.totals.filled,
                 salesLimits:restricted.totals.filled-sales.totals.filled},
    interpretation:'Historical simulation only. Compare receipts before interpreting coverage. No purchases or profit estimates.'};
}

if(params.operation==='audit'){
  console.log(JSON.stringify(audit()));
} else {
  const file=readSource('inventory.csv'),local=file!==null;
  const rows=parseCSV(file??readSource('web/example.csv'));
  if(params.operation==='receiving'){
    const {capacity,objective,limit}=params;
    if(!Number.isSafeInteger(capacity)||capacity<0||capacity>9999999000||
      !['units','lines'].includes(objective)||!Number.isInteger(limit)||limit<0||limit>50)
      throw Error('Invalid receiving settings');
    const result=allocate(rows,capacity,objective);
    const changed=result.rows.filter(r=>r.priority!==r.proportional);
    changed.sort((a,b)=>Math.abs(b.priority-b.proportional)-Math.abs(a.priority-a.proportional));
    console.log(JSON.stringify({
      source:local?'local':'demo',weeks:1,objective,capacity,
      requested:result.requested,allocated:result.used,unused:capacity-result.used,
      totalItems:rows.length,changedItems:changed.length,
      items:changed.slice(0,limit).map(({sku,priority,proportional})=>({sku,priority,proportional}))
    }));
  }else{
  let items;
  if(params.sku){
   const row=rows.find(r=>r.sku===params.sku);
   if(!row)throw Error('Unknown SKU');
   items=[50,80,95].map(percentile=>({percentile,...plan(row,params.weeks,percentile/100)}));
  }else{
   items=rows.map(r=>plan(r,params.weeks,params.percentile/100)).sort((a,b)=>b.order-a.order).slice(0,params.limit);
  }
  console.log(JSON.stringify({source:local?'local':'demo',weeks:params.weeks,items}));
  }
}
