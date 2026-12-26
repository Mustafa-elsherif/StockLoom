import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeCatalog,summarizeCatalog} from '../web/catalog.mjs';

const csv=readFileSync('web/cross-catalog.csv','utf8');
test('catalog filters preserve exposure and make weekly reversals visible',()=>{
  const data=decodeCatalog(csv);
  const all=summarizeCatalog(data,0,25);
  assert.equal(all.active,5803);
  assert.equal(all.sold,464905);
  assert.equal(all.capacity,160700);
  assert.deepEqual(all.methods.map(m=>[m.matched,m.short]),[[145039,4686],[118972,3612],[138235,4592]]);
  assert.equal(all.wins,79);
  assert.equal(all.ties,1);
  assert.deepEqual(summarizeCatalog(data,0,50).losses.map(r=>[r.first,r.week]),[[101,45],[501,38]]);
  assert.equal(summarizeCatalog(data,2501,100).ties,20);
  assert.throws(()=>summarizeCatalog(data,1,100));
});
test('study rejects missing, duplicated, injected and inconsistent observations',()=>{
  const rows=csv.trim().split('\n');
  for(const value of [rows.slice(1).join('\n'),csv.replace(rows[2],rows[1]),csv.replace(rows[1],'=x'),
      csv.replace(rows[1],rows[1].replace(/,[0-9]+$/,',500'))]){
    assert.throws(()=>decodeCatalog(value));
  }
  assert.equal(decodeCatalog(csv.replaceAll('\n','\r\n')).length,400);
});
