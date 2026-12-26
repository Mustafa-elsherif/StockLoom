import {parseCSV} from './core.mjs';
import {replay,allocate} from './intake.mjs';
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('en-US');
const signed=n=>(n>0?'+':'')+fmt(n);
let sales,local=null,active=0,records,plan;
function node(parent,tag,text){
  const el=document.createElement(tag);
  el.textContent=text;
  parent.append(el);
  return el;
}
function drawTable(){
  const query=$('find').value.toLowerCase().trim();
  const rows=plan.rows.map((row,i)=>({...row,sold:plan.actual?.[i]}))
    .filter(r=>r.sku.toLowerCase().includes(query))
    .sort((a,b)=>Math.abs(b.priority-b.proportional)-Math.abs(a.priority-a.proportional));
  $('rows').replaceChildren();
  for(const r of rows){
    const tr=node($('rows'),'tr','');
    node(tr,'td',r.sku);
    for(const x of [r.stock,r.request,r.priority,r.proportional])node(tr,'td',fmt(x));
    if(!local)node(tr,'td',fmt(r.sold));
  }
  $('count').textContent=fmt(rows.length)+' of '+plan.rows.length+' items. Largest allocation changes first. Export includes all items.';
}
function show(index){
  active=index;
  plan=records[index];
  $('week').textContent=local?'Local allocation':'Week '+plan.week;
  $('units').textContent=fmt(plan.used)+' of '+fmt(plan.requested)+' requested units fit.';
  $('actual').hidden=!!local;
  $('result').textContent=local?'Based on your last eight weeks and current stock. No future observations available.':
    'Priority covered '+fmt(plan.priority.matched)+' units. Pro rata covered '+fmt(plan.proportional.matched)+'. Difference '+signed(plan.priority.matched-plan.proportional.matched)+' units.';
  [...$('timeline').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  $('export').disabled=false;
  drawTable();
}
function render(){
  const share=Number($('share').value);
  $('value').textContent=share+'%';
  $('replay').hidden=!!local;
  if(local){
    const all=allocate(local,Number.MAX_SAFE_INTEGER);
    records=[allocate(local,Math.floor(all.requested*share/100))];
    show(0);
    return;
  }
  records=Array.from({length:20},(_,i)=>replay(sales,i+32,share));
  const sum=f=>records.reduce((n,r)=>n+f(r),0);
  const gaps=records.map(r=>r.priority.matched-r.proportional.matched);
  const peak=Math.max(1,...gaps.map(Math.abs));
  $('total').replaceChildren();
  node($('total'),'b',signed(gaps.reduce((a,b)=>a+b,0))+' units');
  node($('total'),'span','vs. proportional over 20 weeks · '+gaps.filter(v=>v>0).length+' wins · '+gaps.filter(v=>v<0).length+' losses · '+gaps.filter(v=>!v).length+' ties');
  $('tradeoff').textContent='Item-weeks with shortages · Priority '+fmt(sum(r=>r.priority.shortItems))+' / Pro rata '+fmt(sum(r=>r.proportional.shortItems))+' out of 2,000. Lower is better.';
  $('timeline').replaceChildren();
  gaps.forEach((v,i)=>{
    const button=node($('timeline'),'button','');
    const label='Week '+(33+i)+', '+signed(v)+' units';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.classList.toggle('loss',v<0);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 30 160');
    svg.setAttribute('preserveAspectRatio','none');
    const bar=document.createElementNS(svg.namespaceURI,'rect');
    const h=Math.abs(v)*77/peak;
    for(const [key,value] of Object.entries({x:5,width:20,y:v<0?80:80-h,height:h}))bar.setAttribute(key,value);
    svg.append(bar);button.append(svg);
    node(button,'span',i+33);
    button.onclick=()=>show(i);
  });
  show(active);
}
$('share').oninput=render;
$('find').oninput=drawTable;
$('reset').onclick=()=>{
  local=null;active=0;$('find').value='';$('error').textContent='';$('share').value='50';render();
};
$('file').onchange=async()=>{
  const f=$('file').files[0];if(!f)return;
  $('file').disabled=$('reset').disabled=true;
  try{
    if(f.size>2000000)throw Error('Maximum file size is 2 MB.');
    local=parseCSV(await f.text());$('find').value='';$('error').textContent='';render();
  }catch(e){$('error').textContent=e.message+' Prior records retained.'}
  finally{$('file').value='';$('file').disabled=$('reset').disabled=false}
};
$('export').onclick=()=>{
  const lines=['sku,stock,request,priority,proportional,capacity_percent,source_week'];
  for(const r of plan.rows)lines.push([r.sku,r.stock,r.request,r.priority,r.proportional,$('share').value,local?'local':plan.week].join(','));
  const a=document.createElement('a');
  a.download='intake.csv';
  a.href=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/csv;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
async function init(){
  $('file').disabled=$('reset').disabled=$('share').disabled=$('find').disabled=true;
  sales=(await (await fetch('sample.json')).json()).sales;
  render();
  $('file').disabled=$('reset').disabled=$('share').disabled=$('find').disabled=false;
}
init().catch(()=>{$('error').textContent='Could not load the sample. Reload over HTTP.'});
