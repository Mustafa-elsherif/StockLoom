import {parseCSV,plan} from './core.mjs';
const $=id=>document.getElementById(id);
const [example,report]=await Promise.all([fetch('example.csv').then(r=>r.text()),fetch('results.json').then(r=>r.json())]);
let data,orders,active;
const names={mean4:'4-week mean',mean12:'12-week mean',croston:'Croston SBA',median8:'8-week median',last:'Last week',adaptive:'Adaptive'};
function add(parent,tag,text){
 const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
}
function render(){
 orders=data.map(row=>plan(row,+$('weeks').value,+$('risk').value)).sort((a,b)=>b.order-a.order);
 const view=orders.filter(r=>r.sku.toLowerCase().includes($('query').value.trim().toLowerCase()));
 if(!view.some(r=>r.sku===active))active=view[0]?.sku;
 $('stats').replaceChildren();
 for(const [k,v] of [['Units to order',orders.reduce((n,r)=>n+r.order,0)],['Items to order',orders.filter(r=>r.order>0).length],['Total SKUs',data.length]]){
  const card=add($('stats'),'section','');add(card,'small',k);add(card,'b',v.toLocaleString('en-US'));
 }
 $('rows').replaceChildren();
 $('detail').hidden=!view.length;
 if(!view.length)add(add($('rows'),'tr',''),'td','No matching items');
 for(const row of view){
  const tr=add($('rows'),'tr','');
  if(row.sku===active)tr.className='selected';
  const b=add(add(tr,'td',''),'button',row.sku);
  b.onclick=()=>{active=row.sku;render();if(innerWidth<880)$('detail').scrollIntoView()};
  for(const v of [row.stock,row.forecast.toFixed(1),row.buffer.toFixed(1),row.order])add(tr,'td',v);
 }
 if(!active)return;
 const row=orders.find(r=>r.sku===active),y=data.find(r=>r.sku===active).y;
 $('name').textContent='SKU '+active;$('stock').value=row.stock;
 $('calculation').textContent=names[row.method]+' · Backtest MAE '+row.mae.toFixed(1)+' units. Suggested order: '+row.order+'.';
 const width=400/y.length,peak=Math.max(1,...y);
 $('spark').innerHTML=y.map((v,i)=>`<rect x="${i*width}" y="${138-v/peak*135}" width="${width-1}" height="${v/peak*135}" fill="#6752cf"><title>Week ${i+1}: ${v}</title></rect>`).join('');
}
function load(text,demo){
 data=parseCSV(text);active=null;$('query').value='';$('error').textContent='';
 $('note').textContent=demo?'Demo · Historical weekly quantities with simulated on-hand stock.':'Local CSV loaded. Reloading the page clears your changes.';
 render();
}
$('reset').onclick=()=>load(example,true);
$('apply').onclick=()=>{
 if(!$('stock').reportValidity())return;
 data.find(r=>r.sku===active).stock=+$('stock').value;render();
};
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>2000000)throw Error('Maximum file size is 2 MB.');load(await f.text(),false)}
 catch(err){$('error').textContent=err.message+' Previous data retained.'}
 e.target.value='';
};
for(const id of ['weeks','risk','query'])$(id).oninput=render;
$('export').onclick=()=>{
 const lines=['sku,on_hand,method,forecast,buffer,order,weeks,percentile',...orders.map(r=>[r.sku,r.stock,r.method,r.forecast.toFixed(4),r.buffer.toFixed(4),r.order,$('weeks').value,$('risk').value].join(','))];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));a.download='orders.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
for(const [k,v] of Object.entries(report.scores)){
 const tr=add($('metrics'),'tr','');
 [names[k],v.mae.toFixed(2),(100*v.wape).toFixed(1)+'%'].forEach(t=>add(tr,'td',t));
}
load(example,true);
