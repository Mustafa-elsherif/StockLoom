import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readWeeks,shelfReport,weekReport} from '../web/shelf-report.mjs';
import first from '../web/sample.json' with {type:'json'};
import other from '../web/other-catalogs.json' with {type:'json'};

const header='sku,weekly_units\r\n';
const counts=Array(52).fill(11).join(' ');
const options={lead:1,pack:12,percent:100,rule:'proportional'};

test('historical import rejects formula prefixes, duplicate codes, malformed weeks and hostile files',()=>{
  const input=header+'MY_STORE,'+counts;
  assert.equal(readWeeks('\uFEFF'+input)[0].y.length,52);
  for (const invalid of [input+' 1',input+',7',input+'\nMY_STORE,'+counts,'a'.repeat(200001),
    header+'TEST,1 2',header+'TEST,'+counts.replace('11','-5'),header+'A,'+counts.replace('11','1111111'),
    header+'<img>,'+counts,header+'B,'+counts.replace('11','1e2'),header+'P,1,2',
    ...['+','-','=','@','\t','\r','\0'].map(s=>header+s+'F,'+counts)])
    assert.throws(()=>readWeeks(invalid));
});

test('aggregate export is numeric and never echoes private identifiers',()=>{
  const rows=readWeeks(header+'SHOP_2049,'+counts);
  const result=shelfReport([rows],options,'median');
  const csv=weekReport(result,options,'median','local');
  assert.ok(!csv.includes('SHOP'));
  const data=csv.trim().split('\n');
  assert.equal(data.length,49);
  assert.ok(data.slice(1).every(x=>x.split(',').length===20 && !/(^|,)[+@=-]/.test(x)));
  assert.throws(()=>weekReport(result,options,'median','=bad'));
  assert.throws(()=>weekReport(result,{...options,pack:'=bad'},'median','local'));
  assert.throws(()=>weekReport(result,options,'=bad','local'));
  assert.throws(()=>shelfReport([rows],options,'unknown'));
});

test('screen totals reconcile to the five independent catalogs and the paired benchmark',()=>{
  const groups=[first.sales,...Object.values(other)].map(sales=>Object.entries(sales).map(([sku,y])=>({sku,y})));
  const run=shelfReport(groups,options,'km');
  assert.deepEqual([run.products,run.capacity,run.underfilled],[500,43044,0]);
  assert.deepEqual([run.sales,run.flexible,run.restricted].map(x=>x.totals.filled),[606682,639561,606371]);
  assert.equal(run.restricted.totals.stockWeeks,702700);
  assert.equal(run.sales.totals.observed,873651);
  assert.ok(run.restricted.weeks.every((w,i)=>w.received===run.sales.weeks[i].received));
  assert.equal(run.flexible.totals.opening+run.flexible.totals.received,
    run.flexible.totals.filled+run.flexible.totals.closing);
});
