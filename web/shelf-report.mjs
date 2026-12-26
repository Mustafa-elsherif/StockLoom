import {simulate,validateHistory} from './stockflow.mjs';

export function readWeeks(text){
  if (typeof text!=='string' || text.length>200000) throw Error('Use a file up to 200 KB.');
  const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  if (lines.shift()!=='sku,weekly_units') throw Error('The header must be sku,weekly_units.');
  if (lines.length>200) throw Error('Use up to 200 products.');
  const items=lines.map((line,i)=>{
    const [sku,series,...rest]=line.split(',');
    const fields=series?.trim().split(/ +/)||[];
    if(rest.length || fields.length!==52 || !fields.every(s=>/^\d{1,6}$/.test(s)))
      throw Error('Check the 52 weekly counts in row '+(i+2)+'.');
    return {sku,y:fields.map(Number)};
  });
  validateHistory(items);
  return items;
}

const metrics=['opening','inTransit','ordered','received','observed','filled','short','closing','empty','adjusted','abstained'];
const paths=['sales','flexible','restricted'];
export function shelfReport(groups,settings,signal) {
  if (!['median','km','logged'].includes(signal)) throw Error('Choose an observation rule.');
  if (!Array.isArray(groups) || groups.length<1 || groups.length>5) throw Error('Invalid catalog set.');
  const result={products:0,capacity:0,underfilled:0};
  for (const name of paths){
    result[name]={weeks:Array.from({length:16},(_,i)=>({week:i+37,...Object.fromEntries(metrics.map(k=>[k,0]))}))};
  }
  for (const products of groups){
    const sales=simulate(products,settings,'sales');
    const flexible=simulate(products,settings,signal);
    const restricted=simulate(products,settings,signal,false,sales.weeks.map(w=>w.ordered));
    result.products+=products.length;
    result.capacity+=sales.totals.capacity;
    for(const [i,w] of restricted.weeks.entries()){
      if (w.ordered>sales.weeks[i].ordered || w.received>sales.weeks[i].received)
        throw Error('Baseline schedule exceeded.');
      if (w.ordered<sales.weeks[i].ordered) result.underfilled++;
    }
    for(const [name,run] of Object.entries({sales,flexible,restricted})){
      for (const [i,w] of run.weeks.entries()){
        for (const key of metrics) result[name].weeks[i][key]+=w[key];
      }
    }
  }
  for(const name of paths){
    const {weeks}=result[name];
    const totals=Object.fromEntries(metrics.map(k=>[k,weeks.reduce((s,w)=>s+w[k],0)]));
    totals.stockWeeks=totals.closing;
    totals.opening=weeks[0].opening;
    totals.inTransit=weeks[0].inTransit;
    totals.closing=weeks.at(-1).closing;
    result[name].totals=totals;
  }
  return result;
}

// Aggregate paths only. Free-form input and product identifiers never enter the CSV.
export function weekReport(report,settings,signal,source){
  if (!['sample','local','1','101','501','1501','2501'].includes(source) ||
      !['median','km','logged'].includes(signal) ||
      !['proportional','volume','lines'].includes(settings.rule)) throw Error('Invalid export labels.');
  const lines=[['source','products','policy','schedule','capacity_percent','lead','pack','allocation','week',...metrics].join(',')];
  for (const path of paths) for (const week of report[path].weeks){
    const numbers=[report.products,settings.percent,settings.lead,settings.pack,week.week,...metrics.map(key=>week[key])];
    if (!numbers.every(n=>Number.isSafeInteger(n) && n>=0)) throw Error('Invalid export quantity.');
    lines.push([source,report.products,path==='sales'?'sales':signal,path,settings.percent,settings.lead,
      settings.pack,settings.rule,week.week,...numbers.slice(5)].join(','));
  }
  return lines.join('\n')+'\n';
}
