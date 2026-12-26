import {coverLines} from './coverage.mjs';
// One-week receiving decisions. Equal handling cost per unit, no substitutions.
const sum = xs => xs.reduce((a,b) => a+b,0);
const quantity = n => Number.isInteger(n) && n >= 0 && n <= 9999999;
const compareSku = (a,b) => a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0;

// Hamilton apportionment with exact integer products even at the file limits.
function split(parts, available) {
  const total = sum(parts.map(r=>r.width));
  if (total <= available) return parts.map(r=>r.width);
  const divisor=BigInt(total);
  const shares=parts.map(({sku,width},i)=>{
    const product=BigInt(width)*BigInt(available);
    return {i,sku,n:Number(product/divisor),rem:Number(product%divisor)};
  });
  const result=shares.map(r=>r.n);
  const left=available-sum(result);
  shares.sort((a,b)=>b.rem-a.rem || compareSku(a,b));
  for(const row of shares.slice(0,left))result[row.i]++;
  return result;
}

export function allocate(records,limit,objective='units') {
  if(!['units','lines'].includes(objective))throw RangeError('Unknown objective.');
  if (!Number.isSafeInteger(limit) || limit < 0 || !Array.isArray(records) ||
      !records.length || records.length>1000) throw RangeError('Check the intake limit and item count.');
  const seen=new Set(), groups=Array.from({length:9},()=>[]);
  const samples=[];
  const rows=records.map(({sku,stock,y},index)=>{
    if(typeof sku!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(sku) ||
       seen.has(sku) || !quantity(stock) || !Array.isArray(y) ||
       y.length<8 || y.length>104 || !Array.from(y).every(quantity)) throw RangeError('Invalid stock record.');
    seen.add(sku);
    const sample=y.slice(-8).map(v=>Math.max(0,v-stock)).sort((a,b)=>a-b);
    samples.push(sample);
    // The seventh order statistic is the empirical 80th percentile.
    // A unit between adjacent levels serves the same number of past weeks.
    for(let i=0;i<7;i++){
      const width=sample[i]-(i?sample[i-1]:0);
      if(width) groups[8-i].push({sku,index,width,upper:sample[i]});
    }
    return {sku,stock,request:sample[6],priority:0,proportional:0};
  });
  const requested=sum(rows.map(r=>r.request));
  const used=Math.min(limit,requested);
  const equal=split(rows.map(r=>({sku:r.sku,width:r.request})),used);
  rows.forEach((r,i)=>{r.proportional=equal[i]});
  // Reserve a minimum-cost maximum-coverage solution first. Spending unused
  // space within the same requests can never undo an already fulfilled line.
  const floor=objective==='lines' && used && used<requested
    ? coverLines(rows.map((r,i)=>({...r,sample:samples[i]})),used)
    : Array(rows.length).fill(0);
  rows.forEach((r,i)=>{r.priority=floor[i]});
  let remaining=used-sum(floor);
  for(let k=8;k>=2 && remaining;k--){
    const group=groups[k].map(({sku,index,width,upper})=>({
      sku,index,width:Math.min(width,Math.max(0,upper-floor[index]))
    }));
    const portions=split(group,remaining);
    group.forEach((r,i)=>{rows[r.index].priority+=portions[i]});
    remaining-=sum(portions);
  }
  return {requested,used,rows};
}

export function replay(sales,t,share,objective='units'){
  if(!Number.isInteger(t) || t<32 || t>51 || !Number.isInteger(share) || share<0 || share>100)
    throw RangeError('Invalid week or percentage.');
  const records=Object.entries(sales).map(([sku,y])=>({sku,stock:0,y:y.slice(0,t)}));
  const full=allocate(records,Number.MAX_SAFE_INTEGER);
  const cap=Math.floor(full.requested*share/100);
  const result=allocate(records,cap,objective);
  // Read the unseen week only after the decisions have been fixed.
  const actual=result.rows.map(r=>sales[r.sku][t]);
  if(!actual.every(quantity))throw RangeError('Missing sales observation.');
  const demand=sum(actual);
  function score(key){
    const gaps=result.rows.map((r,i)=>Math.max(0,actual[i]-r[key]));
    const missing=sum(gaps);
    return {matched:demand-missing,missing,shortItems:gaps.filter(x=>x>0).length};
  }
  return {...result,week:t+1,demand,priority:score('priority'),proportional:score('proportional'),actual};
}

export function series(sales,share,objective='units'){
  const weeks=Array.from({length:20},(_,i)=>replay(sales,i+32,share,objective));
  const total=f=>sum(weeks.map(f));
  const difference=r=>r.priority.matched-r.proportional.matched;
  return {share,used:total(r=>r.used),sales:total(r=>r.demand),
    priority:total(r=>r.priority.matched),proportional:total(r=>r.proportional.matched),
    change:total(difference),wins:weeks.filter(r=>difference(r)>0).length,
    losses:weeks.filter(r=>difference(r)<0).length,
    shortPriority:total(r=>r.priority.shortItems),shortProportional:total(r=>r.proportional.shortItems)};
}
