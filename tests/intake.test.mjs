import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allocate,replay,series} from '../web/intake.mjs';
import sample from '../web/sample.json' with {type:'json'};
import report from '../web/intake-results.json' with {type:'json'};

const make=(sku,y,stock=0)=>({sku,stock,y});
test('exact expected sales on small integer problems against exhaustive search',()=>{
  // Independent enumeration, including nonzero opening inventories.
  for(let k=1;k<=15;k++){
    const input=['C','A','B'].map((sku,i)=>make(sku,Array.from({length:8},(_,j)=>(k+j*(3+i))%7),i));
    const caps=input.map(r=>Math.max(0,r.y.slice().sort((a,b)=>a-b)[6]-r.stock));
    const objective=v=>input.reduce((s,r,i)=>s+r.y.reduce((x,y)=>x+Math.min(y,r.stock+v[i]),0),0);
    for(let c=0;c<=15;c++){
      let best=0;
      for(let a=0;a<=caps[0];a++) for(let b=0;b<=caps[1];b++) for(let d=0;d<=caps[2];d++)
        if(a+b+d<=c)best=Math.max(best,objective([a,b,d]));
      const result=allocate(input,c);
      assert.equal(objective(result.rows.map(r=>r.priority)),best);
      for(const method of ['priority','proportional']){
        assert.equal(result.rows.reduce((s,r)=>s+r[method],0),Math.min(result.requested,c));
        for(const row of result.rows)assert.ok(row[method]>=0 && row[method]<=row.request && Number.isInteger(row[method]));
      }
    }
  }
});
test('altering unseen weeks changes scores but never orders',()=>{
  for(const t of [32,38,45,51]){
    const changed=Object.fromEntries(Object.entries(sample.sales).map(([sku,y])=>[sku,y.map((v,i)=>i<t?v:9999999)]));
    const a=replay(sample.sales,t,50),b=replay(changed,t,50);
    assert.deepEqual(a.rows,b.rows);
    assert.notEqual(a.demand,b.demand);
  }
});
test('large quantities, zeros, deterministic tie-breaking and input rejection',()=>{
  const y=Array(8).fill(9999999);
  const rows=Array.from({length:1000},(_,i)=>make('ID'+i,y));
  const a=allocate(rows,7123456789);
  assert.deepEqual(a.rows,allocate([...rows].reverse(),7123456789).rows.reverse());
  assert.equal(a.rows.reduce((n,r)=>n+r.priority,0),7123456789);
  assert.equal(allocate([make('A',y,9999999)],123).used,0);
  for(const c of [-1,NaN,1.5,Infinity])assert.throws(()=>allocate(rows,c));
  for(const sku of ['=CMD','+1','-9','<svg>','a,b','@x'])assert.throws(()=>allocate([make(sku,y)],2));
  assert.throws(()=>allocate([rows[0],rows[0]],2));
  assert.throws(()=>allocate([make('X',Array(8))],2));
});
test('published results include losses, tie control and all weekly rows',()=>{
  assert.deepEqual(report.map(r=>series(sample.sales,r.share)),report);
  assert.equal(report.at(-1).change,0);
  assert.ok(report[1].losses>0);
  const audit=readFileSync('web/intake-weeks.csv','utf8').trim().split('\n').slice(1);
  assert.equal(audit.length,100);
  for(const line of audit){
    const [week,p,...facts]=line.split(',').map(Number);
    const r=replay(sample.sales,week-1,p);
    assert.deepEqual(facts,[r.requested,r.used,r.demand,r.priority.matched,r.proportional.matched,r.priority.shortItems,r.proportional.shortItems]);
  }
});
