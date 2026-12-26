// One review per week. Forecasts see only observations recorded before dispatch.
import {allocate} from './intake.mjs';

export const signals=['sales','median','km','logged'];
export const allocationRules=['proportional','volume','lines'];
export const capacities=[50,75,100,125,150];
export const packs=[1,6,12];
export const delays=[0,1,2];

export function validateHistory(records) {
  if (!Array.isArray(records) || records.length<1 || records.length>200)
    throw Error('Use 1 to 200 products.');
  const ids=new Set();
  for (const item of records) {
    const {sku,y}=item??{};
    if (typeof sku!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(sku) ||
        ids.has(sku) || !Array.isArray(y) || y.length!==52 ||
        !Array.from(y).every(q=>Number.isInteger(q) && q>=0 && q<=999999))
      throw Error('Use unique stock codes and exactly 52 weekly counts from 0 to 999999.');
    ids.add(sku);
  }
}

// A shelf ending empty identifies demand >= sold. At equal counts, remove
// lower bounds BEFORE exact events. This keeps a possible exact sell-through
// from being silently labeled as a known lost sale.
export function conditionalMedian(history, lower, adjusted) {
  const tail=history.filter(r=>r.value>=lower).sort((a,b)=>a.value-b.value);
  if (!tail.length) return null;
  if (!adjusted) return tail[Math.floor((tail.length-1)/2)].value;
  let num=1n,den=1n;
  for (let i=0;i<tail.length;) {
    const count=tail[i].value;
    let risk=tail.length-i, events=0;
    while (i<tail.length && tail[i].value===count) {
      if (tail[i].bound) risk--;
      else events++;
      i++;
    }
    if (!events) continue;
    num*=BigInt(risk-events);
    den*=BigInt(risk);
    if (2n*num<=den) return count;
  }
  return null; // Unidentified upper tail. No extrapolation.
}

function requestCases(item,lead,pack) {
  const y=item.input;
  const position=item.onHand+item.pipeline.reduce((a,b)=>a+b,0);
  const cases=[];
  for (let end=y.length-7;end<=y.length;end++) {
    let need=0;
    for (let j=1;j<=lead+1;j++) need+=y[end-j];
    cases.push(Math.ceil(Math.max(0,need-position)/pack));
  }
  return {sku:item.sku,y:cases,stock:0};
}

function record(item,signal,filled,actual) {
  const bound=signal!=='logged' && item.onHand===0;
  const value=signal==='logged'?actual:filled;
  const fit=bound && (signal==='median' || signal==='km');
  const estimate=fit?conditionalMedian(item.history,value,signal==='km'):value;
  const input=estimate??value;
  // Never train the next estimator on its own inferred counts.
  item.history.shift();
  item.history.push({value,bound});
  item.input.push(input);
  return {bound,input,adjusted:input>value,abstained:estimate===null};
}

const counters=['ordered','received','observed','filled','short','empty','adjusted','abstained','closing'];

export function simulate(records,{lead,pack,percent,rule},signal,trace=false,dispatchCaps=null) {
  validateHistory(records);
  if (!delays.includes(lead) || !packs.includes(pack) || !capacities.includes(percent) ||
      !allocationRules.includes(rule) || !signals.includes(signal))
    throw Error('Unsupported replay setting.');
  let base=0;
  const state=records.map(({sku,y})=>{
    const prefix=y.slice(0,32);
    base+=prefix.reduce((a,b)=>a+b,0);
    return {sku,input:prefix,history:prefix.map(value=>({value,bound:false})),
            onHand:0,pipeline:Array(lead).fill(0)};
  });
  const capacityCases=Math.floor(base*percent/(32*100*pack));
  if (dispatchCaps!==null && (!Array.isArray(dispatchCaps) || dispatchCaps.length!==16 ||
      Array.from(dispatchCaps).some((n,i)=>!Number.isSafeInteger(n) || n<0 || n%pack ||
        n>capacityCases*pack || (i+lead>=16 && n!==0))))
    throw Error('Invalid weekly dispatch caps.');
  const weeks=[];
  for (let t=32;t<52;t++) {
    const warm=t<36;
    const week={week:t+1,opening:0,inTransit:0,...Object.fromEntries(counters.map(k=>[k,0]))};
    if (trace) week.rows=[];
    const openings=state.map(item=>{
      const opening=item.onHand;
      const inTransit=item.pipeline.reduce((a,b)=>a+b,0);
      const arrival=lead?item.pipeline.shift():0;
      item.onHand+=arrival;
      week.opening+=opening;
      week.inTransit+=inTransit;
      return {opening,inTransit,arrival};
    });
    // Do not place orders that cannot arrive by week 52.
    const dispatch=t+lead<52;
    const budget=!warm && dispatchCaps!==null?dispatchCaps[t-36]/pack:capacityCases;
    const plans=dispatch?allocate(state.map(s=>requestCases(s,lead,pack)),budget,
                                 rule==='lines'?'lines':'units').rows:null;
    for (const [i,item] of state.entries()) {
      const {opening,inTransit,arrival}=openings[i];
      const cases=dispatch?plans[i][rule==='proportional'?'proportional':'priority']:0;
      const ordered=cases*pack;
      const received=lead?arrival:ordered;
      if (lead) item.pipeline.push(ordered);
      else item.onHand+=ordered;

      // Reveal the current week only after every product's allocation is fixed.
      const observed=records[i].y[t];
      const filled=Math.min(item.onHand,observed);
      item.onHand-=filled;
      const note=record(item,warm?'logged':signal,filled,observed);
      week.ordered+=ordered;
      week.received+=received;
      week.observed+=observed;
      week.filled+=filled;
      week.short+=Number(observed>filled);
      week.empty+=Number(item.onHand===0);
      week.adjusted+=Number(note.adjusted);
      week.abstained+=Number(note.abstained);
      week.closing+=item.onHand;
      if (trace) week.rows.push({sku:item.sku,opening,inTransit,ordered,received,
        observed,filled,closing:item.onHand,...note});
    }
    if (!warm) weeks.push(week);
  }
  const totals={capacity:capacityCases*pack,opening:weeks[0].opening,inTransit:weeks[0].inTransit};
  for (const key of counters) totals[key]=weeks.reduce((sum,w)=>sum+w[key],0);
  totals.stockWeeks=totals.closing;
  totals.closing=weeks.at(-1).closing;
  if (totals.opening+totals.received!==totals.filled+totals.closing ||
      totals.inTransit+totals.ordered!==totals.received)
    throw Error('Inventory does not balance.');
  return {weeks,totals};
}


// The reference path is autonomous. Its dispatch at t uses only information
// observed before t. Alternative paths can reserve less, never more.
export function compareSignals(records,settings,trace=false,restricted=false) {
  const sales=simulate(records,settings,'sales',trace);
  const caps=restricted?sales.weeks.map(w=>w.ordered):null;
  const result={sales};
  for(const mode of signals.slice(1)) result[mode]=simulate(records,settings,mode,trace,caps);
  return result;
}
