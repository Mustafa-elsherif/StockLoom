import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capacities,packs,delays,signals,allocationRules,simulate} from '../web/stockflow.mjs';
import sample from '../web/sample.json' with {type:'json'};

const [header,...lines]=readFileSync('web/stockflow.csv','utf8').trim().split(/\r?\n/);
const fields=header.split(',').slice(6);
const rows=new Map(lines.map(s=>{
  const values=s.split(',');
  return [values.slice(0,6).join(','),Object.fromEntries(fields.map((k,i)=>[k,Number(values[6+i])]))];
}));

test('all 675 paired comparisons have four signals, common starts and balanced inventory',()=>{
  assert.equal(lines.length,2700);
  assert.equal(rows.size,2700);
  for(const rank of [1,101,501,1501,2501]) for(const percent of capacities)
    for(const lead of delays) for(const pack of packs) for(const rule of allocationRules){
      let initial;
      for (const s of signals){
        const row=rows.get([rank,percent,lead,pack,rule,s].join(','));
        assert.ok(row);
        assert.ok(Object.values(row).every(n=>Number.isSafeInteger(n) && n>=0));
        const start=[row.capacity,row.observed,row.opening,row.inTransit];
        initial??=start;
        assert.deepEqual(start,initial);
        assert.equal(row.received+row.opening,row.filled+row.closing);
        assert.equal(row.received,row.inTransit+row.ordered);
        assert.equal(row.received%pack,0);
        assert.ok(row.received<=row.capacity*16 && row.ordered<=row.capacity*(16-lead));
        assert.ok(row.short<=row.empty && row.empty<=1600 && row.filled<=row.observed);
        assert.ok(row.adjusted+row.abstained<=row.empty);
        assert.ok(row.stockWeeks>=row.closing);
      }
    }
});

test('reference snapshots reproduce all four policies across each allocation rule',()=>{
  const data=Object.entries(sample.sales).map(([sku,y])=>({sku,y}));
  for(const rule of allocationRules) for (const s of signals) {
    const {totals}=simulate(data,{lead:1,pack:12,percent:100,rule},s);
    assert.deepEqual(totals,rows.get([1,100,1,12,rule,s].join(',')));
  }
});

test('published gain, extra inventory and losses all reproduce from the paired table',()=>{
  const total=(method,col)=>[1,101,501,1501,2501].reduce((sum,first)=>
    sum+rows.get([first,100,1,12,'proportional',method].join(','))[col],0);
  assert.equal(total('km','observed'),873651);
  assert.equal(total('km','filled')-total('sales','filled'),32879);
  assert.equal(total('km','received')-total('sales','received'),49536);
  assert.equal(total('km','closing')-total('sales','closing'),16657);
  assert.equal(total('km','filled')-total('median','filled'),112);
  const differences=[];
  for(const [k,v] of rows) if(k.endsWith(',km'))
    differences.push(v.filled-rows.get(k.replace(/,km$/,',sales')).filled);
  assert.equal(differences.filter(x=>x<0).length,140);
  assert.equal(differences.filter(x=>x>0).length,528);
  assert.equal(Math.min(...differences),-2452);
});

test('restricted study matches scheduled receipts and documents reversals under the control',()=>{
  const [, ...body]=readFileSync('web/dispatch.csv','utf8').trim().split(/\r?\n/);
  assert.equal(body.length,2700);
  const keys=new Set();
  let wins=0,losses=0,delta=0;
  for (const line of body){
    const cells=line.split(',');
    const id=cells.slice(0,6).join(',');
    assert(!keys.has(id) && rows.has(id));
    keys.add(id);
    const base=rows.get(cells.slice(0,5).join(',')+',sales');
    const current=Object.fromEntries(fields.map((k,i)=>[k,Number(cells[6+i])]));
    assert.equal(cells.at(-1),'0');
    for(const k of ['capacity','observed','opening','inTransit','ordered','received'])
      assert.equal(current[k],base[k]);
    assert.equal(current.opening+current.received,current.closing+current.filled);
    if(cells[5]==='sales') assert.deepEqual(current,base);
    if(cells[5]==='km'){
      const diff=current.filled-base.filled;
      wins+=Number(diff>0);
      losses+=Number(diff<0);
      if(cells.slice(1,5).join(',')==='100,1,12,proportional')delta+=diff;
    }
  }
  assert.deepEqual([wins,losses,delta],[308,360,-311]);
});

test('browser evidence matches all five catalogs without customer fields',async()=>{
  const {compareSignals}=await import('../web/stockflow.mjs');
  const extra=JSON.parse(readFileSync('web/other-catalogs.json','utf8'));
  assert.deepEqual(Object.keys(extra),['101','501','1501','2501']);
  const ids=new Set();
  const capped=readFileSync('web/dispatch.csv','utf8').trim().split(/\r?\n/).slice(1);
  const reference=new Map(capped.map(line=>{
    const v=line.split(',');
    return [v.slice(0,6).join(','),v.slice(6,-1).map(Number)];
  }));
  for(const [rank,source] of Object.entries({1:sample.sales,...extra})){
    const products=Object.entries(source).map(([sku,y])=>{
      assert.match(sku,/^[0-9]{5}[A-Z]?$/);
      assert(!ids.has(sku));
      ids.add(sku);
      assert(y.length===52 && y.every(x=>Number.isSafeInteger(x) && x>=0));
      return {sku,y};
    });
    assert.equal(products.length,100);
    const settings={lead:1,pack:12,rule:'proportional',percent:100};
    const paired=compareSignals(products,settings,false,true);
    const open=compareSignals(products,settings);
    for(const mode of signals){
      const key=[rank,100,1,12,'proportional',mode].join(',');
      assert.deepEqual(fields.map(k=>paired[mode].totals[k]),reference.get(key));
      assert.deepEqual(open[mode].totals,rows.get(key));
    }
  }
  assert.equal(ids.size,500);
});
