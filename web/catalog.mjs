// Validate the complete aggregate grid before showing any comparison.
const ranks = [101,501,1501,2501];
const caps = [25,50,75,90,100];
const schema = 'first_rank,percent,week,capacity,sold,active_items,volume_matched,lines_matched,pro_rata_matched,volume_short,lines_short,pro_rata_short';
export function decodeCatalog(csv) {
  const lines=csv.trim().split(/\r?\n/);
  if (lines.shift()!==schema || lines.length!==400) throw Error('Incomplete catalog grid');
  const seen=new Set(), activity=new Map();
  return lines.map(line=>{
    const cells=line.split(',');
    if(cells.length!==12 || !cells.every(s=>/^[0-9]{1,10}$/.test(s))) throw Error('Invalid catalog value');
    const [first,percent,week,capacity,sold,active,...counts]=cells.map(Number);
    const key=[first,percent,week].join('/');
    if (!ranks.includes(first) || !caps.includes(percent) || week<33 || week>52 || seen.has(key))
      throw Error('Unexpected catalog key');
    seen.add(key);
    const period=first+'/'+week, totals=sold+'/'+active;
    if(activity.has(period) && activity.get(period)!==totals) throw Error('Inconsistent observations');
    activity.set(period,totals);
    const matched=counts.slice(0,3),short=counts.slice(3);
    if (active>100 || active>sold || matched.some(x=>x>Math.min(sold,capacity)) ||
        short.some(x=>x>active) || (percent===100 && (new Set(short).size>1 || new Set(matched).size>1)))
      throw Error('Inconsistent results');
    return {first,week,percent,capacity,sold,active,matched,short};
  });
}

export function summarizeCatalog(rows, first, percent){
  if ((first!==0 && !ranks.includes(first)) || !caps.includes(percent)) throw Error('Unknown filter');
  const subset=rows.filter(r=>(first===0 || first===r.first) && percent===r.percent);
  const sumOf=fn=>subset.reduce((a,r)=>a+fn(r),0);
  const methods=['Volume','Full lines','Pro rata'].map((label,i)=>({
    label,matched:sumOf(r=>r.matched[i]),short:sumOf(r=>r.short[i])
  }));
  const losses=subset.filter(r=>r.short[1]>r.short[0]);
  const wins=subset.filter(r=>r.short[1]<r.short[0]).length;
  return {methods,losses,wins,ties:subset.length-wins-losses.length,
    capacity:sumOf(r=>r.capacity),active:sumOf(r=>r.active),sold:sumOf(r=>r.sold)};
}
