import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {parseCSV} from '../web/core.mjs';
import {allocate} from '../web/intake.mjs';

const original='sku,on_hand,weekly_units\nA,0,'+'5 '.repeat(32)+'\nB,0,'+'12 '.repeat(32);
function worker(cwd,args){
  return spawnSync(process.execPath,[resolve('worker.mjs')],{cwd,input:JSON.stringify({
    operation:'receiving',capacity:7,limit:2,objective:'lines',...args
  }),encoding:'utf8',timeout:5000});
}
test('the same local request gives exactly the browser allocation, no stock or histories',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'stockloom-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  writeFileSync(join(cwd,'inventory.csv'),original);
  for(const objective of ['units','lines']){
    const result=JSON.parse(worker(cwd,{objective}).stdout);
    assert.equal(result.source,'local');
    const expected=allocate(parseCSV(original),7,objective);
    assert.deepEqual(result.items,expected.rows.filter(r=>r.priority!==r.proportional)
      .map(({sku,priority,proportional})=>({sku,priority,proportional})));
    assert.equal(result.allocated,7);
    assert.equal(result.requested,17);
    assert.deepEqual(JSON.parse(worker(cwd,{objective,limit:0}).stdout).items,[]);
  }
  const full=JSON.parse(worker(cwd,{capacity:30}).stdout);
  assert.equal(full.unused,13);
  assert.equal(full.changedItems,0);
});
test('no fallback on malformed, oversized or linked inventory',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'stockloom-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const file=join(cwd,'inventory.csv');
  for(const input of ['','x'.repeat(2000001),original.replace('A,','=A,')]){
    writeFileSync(file,input);
    const p=worker(cwd,{});
    assert.notEqual(p.status,0);
    assert.equal(p.stdout,'');
  }
  rmSync(file);
  symlinkSync('alternate.csv',file);
  assert.notEqual(worker(cwd,{}).status,0);
  writeFileSync(join(cwd,'alternate.csv'),original);
  assert.notEqual(worker(cwd,{}).status,0);
});

test('audit uses a separate fixed history, rejects unsafe files and only returns aggregates',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'stockloom-audit-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  writeFileSync(join(cwd,'inventory.csv'),original);
  const path=join(cwd,'shelf-history.csv');
  const args={operation:'audit',source:'local',percent:100,lead:1,pack:12,rule:'proportional',signal:'km'};
  const audit=(extra={})=>spawnSync(process.execPath,[resolve('worker.mjs')],{
    cwd,input:JSON.stringify({...args,...extra}),encoding:'utf8',timeout:5000
  });
  const csv='sku,weekly_units\nPRIVATE_CODE,'+Array(52).fill(24).join(' ');
  assert.notEqual(audit().status,0);
  writeFileSync(path,csv);
  const ok=audit();
  assert.equal(ok.status,0);
  assert(!ok.stdout.includes('PRIVATE_CODE'));
  const body=JSON.parse(ok.stdout);
  assert.equal(body.source,'local');
  assert.equal(body.weeklyReceiptsMatch,true);
  assert.equal(body.salesLimits.filled,384);
  for(const extra of [{path:'abc'},{source:'arbitrary'},{signal:'logged'},{lead:3},{pack:2},{rule:'unknown'}]){
    assert.notEqual(audit(extra).status,0);
  }
  for(const invalid of [csv.replace('PRIVATE_CODE','=fn'),csv+' '.repeat(200000)]){
    writeFileSync(path,invalid);
    assert.notEqual(audit().status,0);
  }
  rmSync(path);
  symlinkSync('inventory.csv',path);
  assert.notEqual(audit().status,0);
});
