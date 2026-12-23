import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {benchmark,parseCSV,plan,select} from '../web/core.mjs';
import sample from '../web/sample.json' with {type:'json'};
import report from '../web/results.json' with {type:'json'};
test('reproduce 2000 out of sample forecasts',()=>{
 assert.deepEqual(benchmark(sample.sales),report);
 assert.equal(report.n,2000);
});
test('stock and lead time bounds',()=>{
 const row={sku:'demo',stock:5,y:Array(52).fill(3)};
 assert.equal(plan(row,2).order,1);
 assert.equal(plan(row,1).order,0);
 assert.throws(()=>plan(row,8));
 assert.equal(select(row.y,4).mae,0);
});
test('strict imports and no spreadsheet formulas',()=>{
 const csv=readFileSync('web/example.csv','utf8');
 assert.equal(parseCSV(csv).length,100);
 for(const name of ['=X','@x','-x','<img>','+x',''])assert.throws(()=>parseCSV(csv.replace(/\n[^,]+,/, '\n'+name+',')));
 assert.throws(()=>parseCSV(csv+csv.split('\n')[1]));
});
test('more stock never increases proposed order',()=>{
 for(const y of Object.values(sample.sales)){
  assert.ok(plan({y,stock:45},2).order<=plan({y,stock:2},2).order);
 }
});
