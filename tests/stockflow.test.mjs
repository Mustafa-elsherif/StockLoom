import test from 'node:test';
import assert from 'node:assert/strict';
import {simulate,conditionalMedian,signals,validateHistory} from '../web/stockflow.mjs';
import data from '../web/sample.json' with {type:'json'};

const settings={lead:1,pack:12,percent:100,rule:'proportional'};
const records=Object.entries(data.sales).map(([sku,y])=>({sku,y}));
const item=(sku='A',n=12)=>({sku,y:Array(52).fill(n)});
const exact=value=>({value,bound:false});
const censor=value=>({value,bound:true});

test('conditional product limit treats bounds as lower bounds, applies tie order and can abstain',()=>{
  const h=[censor(0),censor(0),exact(4),exact(8)];
  assert.equal(conditionalMedian(h,0,false),0);
  assert.equal(conditionalMedian(h,0,true),4);
  assert.equal(conditionalMedian(h,5,true),8);
  assert.equal(conditionalMedian(h,9,true),null);
  assert.equal(conditionalMedian([exact(2),censor(2),exact(8)],2,true),2);
  assert.equal(conditionalMedian([censor(2),censor(3)],0,true),null);
  assert.equal(conditionalMedian([exact(2),censor(3),censor(9)],0,true),null);
  assert.equal(conditionalMedian([exact(0),exact(3),exact(5)],1,false),3);
});

test('uncensored counts recover the empirical lower median for every lower bound',()=>{
  for(let n=1;n<=32;n++){
    const h=Array.from({length:n},(_,i)=>exact((i*17+n)%13));
    for(let floor=0;floor<=13;floor++)
      assert.equal(conditionalMedian(h,floor,true),conditionalMedian(h,floor,false));
  }
});

test('constant series fills every week with immediate and delayed cases and clears pipeline',()=>{
  for (const lead of [0,1,2]) {
    const {totals,weeks}=simulate([item()],{...settings,lead},'km',true);
    assert.equal(totals.filled,192);
    assert.equal(totals.inTransit,lead*12);
    assert.equal(totals.ordered,(16-lead)*12);
    assert.equal(totals.received,192);
    assert.equal(totals.closing,0);
    assert.ok(weeks.every(w=>w.received===12 && w.filled===12 && w.short===0));
    assert.ok(weeks.every(w=>w.rows[0].bound)); // Exact exhaustion is ambiguous.
  }
});

test('orders respect case size, available space, time of arrival and flow at SKU level',()=>{
  for (const rule of ['proportional','volume','lines']) for(const lead of [0,1,2]) {
    const input=records.slice(0,9);
    const {weeks,totals}=simulate(input,{...settings,rule,lead},'km',true);
    assert.equal(weeks.length,16);
    for (const [i,w] of weeks.entries()) {
      assert.ok(w.ordered<=totals.capacity && w.received<=totals.capacity);
      for (const [k,r] of w.rows.entries()) {
        assert.equal(r.ordered%12,0);
        assert.equal(r.opening+r.received,r.filled+r.closing);
        assert.equal(r.filled,Math.min(r.observed,r.opening+r.received));
        if(i) assert.equal(r.opening,weeks[i-1].rows[k].closing);
        if(i>=lead) assert.equal(r.received,weeks[i-lead].rows[k].ordered);
        if(i+lead>=weeks.length) assert.equal(r.ordered,0);
      }
    }
    const reversed=simulate(input.toReversed(),{...settings,rule,lead},'km');
    assert.deepEqual(reversed.totals,totals);
  }
});

test('common initial state and future perturbation preserve every decision through the cutoff',()=>{
  const small=records.slice(0,12);
  const changed=small.map(({sku,y})=>({sku,y:[...y.slice(0,41),...Array(11).fill(22222)]}));
  let shared;
  for (const mode of signals) {
    const a=simulate(small,settings,mode,true);
    const b=simulate(changed,settings,mode,true);
    assert.deepEqual(a.weeks.slice(0,5),b.weeks.slice(0,5));
    const decision=w=>w.rows.map(r=>[r.sku,r.opening,r.inTransit,r.ordered,r.received]);
    assert.deepEqual(decision(a.weeks[5]),decision(b.weeks[5]));
    shared??=decision(a.weeks[0]);
    assert.deepEqual(decision(a.weeks[0]),shared);
    assert.equal(a.totals.capacity,b.totals.capacity);
  }
});

test('unserved quantities do not leak into the censored signals',()=>{
  const high=item(), higher=item();
  high.y[36]=1000;
  higher.y[36]=2000;
  for(const signal of ['km','median','sales']){
    const a=simulate([high],settings,signal,true);
    const b=simulate([higher],settings,signal,true);
    assert.equal(a.weeks[0].filled,b.weeks[0].filled);
    assert.equal(a.weeks[0].rows[0].input,b.weeks[0].rows[0].input);
    assert.deepEqual(a.weeks.slice(1),b.weeks.slice(1));
  }
  assert.equal(simulate([high],settings,'logged',true).weeks[0].rows[0].input,1000);
});

test('capacity can be zero and stock carries through a dry spell',()=>{
  const a=item('A',1);
  const zero=simulate([a],settings,'km');
  assert.equal(zero.totals.capacity,0);
  assert.equal(zero.totals.short,16);
  const b=item();
  b.y[36]=0;
  const path=simulate([b],{...settings,lead:0},'sales').weeks;
  assert.equal(path[0].closing,12);
  assert.equal(path[1].ordered,0);
  assert.equal(path[1].filled,12);
});

test('reject bad codes, quantity ranges, duplicate products and invalid options before allocation',()=>{
  for (const records of [[],[item('=code')],[item('A',-1)],[item('A',9999999)],[item(),item()],
                         [item('A',NaN)],[{sku:'A',y:Array(52)}],[{sku:'A',y:[1]}],Array(201).fill(item())])
    assert.throws(()=>validateHistory(records));
  for(const bad of [{lead:-1},{pack:0},{rule:'test'},{percent:'50'}])
    assert.throws(()=>simulate([item()],{...settings,...bad},'km'));
  assert.throws(()=>simulate([item()],settings,'impute'));
});

test('sales dispatch schedule is causal, shared by week, and never forces unrequested cases',async()=>{
  const {compareSignals}=await import('../web/stockflow.mjs');
  const data=records.slice(0,20);
  const reference=compareSignals(data,settings,true,true);
  const other=compareSignals(data.map(({sku,y})=>({sku,y:y.slice(0,42).concat(Array(10).fill(4000))})),settings,true,true);
  for(const s of signals){
    for(const [i,w] of reference[s].weeks.entries()){
      assert.ok(w.ordered<=reference.sales.weeks[i].ordered && w.received<=reference.sales.weeks[i].received);
      if(i<=6) assert.deepEqual(w.rows.map(r=>r.ordered),other[s].weeks[i].rows.map(r=>r.ordered));
    }
  }
  for(const caps of [[12],Array(16).fill(-12),Array(16).fill(1),Array(16).fill(12),Array(16)])
    assert.throws(()=>simulate([item()],settings,'km',false,caps),/dispatch caps/);
  const zero=simulate([item()],settings,'km',false,Array(16).fill(0));
  assert.equal(zero.totals.ordered,0);
  assert.equal(zero.totals.received,zero.totals.inTransit);
});
