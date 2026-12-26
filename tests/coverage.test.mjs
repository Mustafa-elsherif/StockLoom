import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {allocate,replay,series} from '../web/intake.mjs';
import source from '../web/sample.json' with {type:'json'};
import results from '../web/coverage-results.json' with {type:'json'};

test('maximize complete observed lines against 320 exhaustive problems',()=>{
  for(let k=1;k<=20;k++){
    const data=['B','C','A'].map((sku,i)=>({sku,stock:(k+i)%3,
      y:Array.from({length:8},(_,j)=>(j*(k+i)+i+2*k)%7)}));
    const caps=data.map(({stock,y})=>Math.max(0,[...y].sort((a,b)=>a-b)[6]-stock));
    const hits=v=>data.reduce((s,r,i)=>s+r.y.filter(x=>x<=r.stock+v[i]).length,0);
    for(let c=0;c<=15;c++){
      let optimum=0;
      for(let a=0;a<=caps[0];a++)for(let b=0;b<=caps[1];b++)for(let d=0;d<=caps[2];d++)
        if(a+b+d<=c)optimum=Math.max(optimum,hits([a,b,d]));
      const {used,rows}=allocate(data,c,'lines');
      assert.equal(hits(rows.map(r=>r.priority)),optimum);
      assert.equal(rows.reduce((s,r)=>s+r.priority,0),used);
      for(const r of rows)assert.ok(r.priority>=0 && r.priority<=r.request && Number.isInteger(r.priority));
      assert.deepEqual(allocate([...data].reverse(),c,'lines').rows.reverse(),rows);
    }
  }
});
test('an objective switch is passed through replay without looking at held-out sales',()=>{
  const a=replay(source.sales,32,25,'lines');
  const b=replay(source.sales,32,25,'units');
  assert.notDeepEqual(a.rows,b.rows);
  assert.deepEqual(a.proportional,b.proportional);
  const changed=Object.fromEntries(Object.entries(source.sales).map(([k,y])=>[k,y.slice(0,32).concat(Array(20).fill(2))]));
  assert.deepEqual(replay(changed,32,25,'lines').rows,a.rows);
  assert.throws(()=>replay(source.sales,32,50,'invalid'));
});
test('full capacity ties, weekly and aggregate tradeoffs reproduce',()=>{
  const weekly=readFileSync('web/coverage-weeks.csv','utf8').trim().split('\n').slice(1);
  assert.equal(weekly.length,100);
  assert.equal(results.length,5);
  for(const r of results){
    const u=series(source.sales,r.percent),l=series(source.sales,r.percent,'lines');
    assert.equal(u.used,l.used);
    assert.deepEqual(r,{percent:r.percent,capacity:u.used,unitsMatched:u.priority,linesMatched:l.priority,
      proRataMatched:u.proportional,unitsShort:u.shortPriority,linesShort:l.shortPriority,proRataShort:u.shortProportional});
    const subset=weekly.filter(line=>Number(line.split(',')[1])===r.percent);
    assert.equal(subset.length,20);
    subset.forEach((line,i)=>{
      const a=replay(source.sales,32+i,r.percent);
      const b=replay(source.sales,32+i,r.percent,'lines');
      const m=[a.priority,b.priority,a.proportional];
      assert.deepEqual(line.split(',').map(Number),[33+i,r.percent,a.used,...m.map(x=>x.matched),...m.map(x=>x.shortItems)]);
    });
  }
  assert.equal(results.at(-1).linesShort,results.at(-1).proRataShort);
});
test('maximum batch supports large quantities without indexing by capacity',()=>{
  const batch=Array.from({length:1000},(_,i)=>({sku:'A'+i,stock:0,y:Array(8).fill(9999999)}));
  const r=allocate(batch,5000000000,'lines');
  assert.equal(r.rows.filter(row=>row.priority===9999999).length,500);
  assert.equal(r.rows.reduce((s,row)=>s+row.priority,0),5000000000);
});
