// Exact multiple-choice knapsack for the count of fulfilled historical SKU-weeks.
// The budget axis can span billions of units, while each SKU earns at most 8 hits.
export function coverLines(rows, capacity) {
  const order = rows.map((_,i)=>i).sort((i,j)=>
    rows[i].sku < rows[j].sku ? -1 : rows[i].sku > rows[j].sku ? 1 : 0);
  const width = 8*rows.length + 1;
  const picks = [];
  let costs = new Float64Array(width).fill(Infinity);
  let next = new Float64Array(width);
  let max = 0;
  costs[0] = 0;
  for (const index of order) {
    const {sample,request} = rows[index];
    // Weeks already covered by opening stock are constant across all decisions.
    const options = [{cost:0,hits:0}];
    for (const x of sample) {
      if (x === 0 || x > request) continue;
      if (x === options.at(-1).cost) options.at(-1).hits++;
      else options.push({cost:x,hits:options.at(-1).hits+1});
    }
    const end = max + options.at(-1).hits;
    const chosen = new Uint8Array(end+1);
    next.fill(Infinity,0,end+1);
    for(let h=0;h<=max;h++) {
      if(costs[h]===Infinity)continue;
      for(let k=0;k<options.length;k++) {
        const {cost,hits}=options[k], total=costs[h]+cost;
        if(total>capacity)break;
        if(total<next[h+hits]){
          next[h+hits]=total;
          chosen[h+hits]=k;
        }
      }
    }
    picks.push({index,options,chosen});
    [costs,next]=[next,costs];
    max=end;
    while(costs[max]===Infinity)max--;
  }
  const minimum = Array(rows.length).fill(0);
  for(let i=picks.length-1;i>=0;i--){
    const {index,options,chosen}=picks[i];
    const {cost,hits}=options[chosen[max]];
    minimum[index]=cost;
    max-=hits;
  }
  return minimum;
}
