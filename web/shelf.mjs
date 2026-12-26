import {readWeeks,shelfReport,weekReport} from './shelf-report.mjs';

const dom=id=>document.getElementById(id);
const number=n=>n.toLocaleString('en-US');
const signed=n=>(n>0?'+':n<0?'−':'')+number(Math.abs(n));
const tone=n=>n>0?'positive':n<0?'negative':'';
const pathNames=['sales','flexible','restricted'];
const pathLabels=['Sales only','Same capacity','Sales limits'];
const fmtRate=x=>x.observed?(100*x.filled/x.observed).toFixed(2)+'%':'No demand';
const option=id=>dom(id).selectedOptions[0].textContent;
let catalogs,local=null,report,settings,signal,source;
const values=group=>Object.entries(group).map(([sku,y])=>({sku,y}));

function plot(id,deltas,span){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 480 108');
  svg.setAttribute('preserveAspectRatio','none');
  function draw(x,y,width,height,color){
    const bar=document.createElementNS(svg.namespaceURI,'rect');
    for(const [key,value] of Object.entries({x,y,width,height,fill:color}))bar.setAttribute(key,value);
    svg.append(bar);
  }
  const chosen=dom('week').value;
  if (chosen!=='all') draw((Number(chosen)-37)*30,0,30,108,'#ffde80');
  draw(0,53,480,1.5,'#8b988e');
  deltas.forEach((d,i)=>{
    if(!d) return;
    const h=Math.max(1.5,50*Math.abs(d)/span);
    draw(i*30+4,d>0?54-h:54,22,h,d>0?'#006a59':'#a03517');
  });
  const root=dom(id);
  if (!root.querySelector('svg')){
    root.append(svg);
    const buttons=document.createElement('div');
    buttons.className='week-picks';
    for(let i=0;i<16;i++){
      const button=document.createElement('button');
      button.onclick=()=>{
        dom('week').value=dom('week').value===String(37+i)?'all':String(37+i);
        ledger();
      };
      buttons.append(button);
    }
    root.append(buttons);
  } else root.querySelector('svg').replaceWith(svg);
  root.querySelectorAll('button').forEach((button,i)=>{
    const label='Week '+(37+i)+' · '+signed(deltas[i])+' units vs. sales only';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(chosen===String(37+i)));
  });
}

function ledger(){
  const choice=dom('week').value;
  const all=choice==='all';
  const parts=pathNames.map(key=>all?report[key].totals:report[key].weeks[Number(choice)-37]);
  const body=dom('numbers');
  body.replaceChildren();
  const lines=[['Opening stock','opening'],['Units received','received'],['Recorded demand','observed'],
    ['Units filled','filled'],['Fill rate','rate'],['Short item-weeks','short'],['Closing stock','closing'],
    ['Units dispatched','ordered'],['Estimates raised','adjusted'],['No median found','abstained']];
  if (all) lines.push(['Stock-unit-weeks','stockWeeks']);
  for (const [label,key] of lines){
    const row=document.createElement('tr');
    const head=document.createElement('th');
    head.scope='row';
    head.textContent=label;
    row.append(head);
    parts.forEach((stats,i)=>{
      const cell=document.createElement('td');
      cell.dataset.label=pathLabels[i];
      cell.textContent=key==='rate'?fmtRate(stats):number(stats[key]);
      row.append(cell);
    });
    body.append(row);
  }
  const a=parts[0],b=parts[2];
  dom('selectedWeek').textContent=all?'Select a bar to inspect a week.':
    'Week '+choice+' · Same capacity '+signed(parts[1].filled-a.filled)+
    ' · Sales limits '+signed(b.filled-a.filled)+' units. Select again to clear.';
  dom('balance').textContent=(all?'All 16 weeks':'Week '+choice)+' · With sales-only limits, the change in units filled was '+
    signed(b.filled-a.filled)+'. Opening stock plus deliveries equals units filled plus closing stock.';
  const changes=pathNames.slice(1).map(name=>report[name].weeks.map((w,i)=>w.filled-report.sales.weeks[i].filled));
  const peak=Math.max(1,...changes.flat().map(Math.abs));
  plot('freePlot',changes[0],peak);
  plot('fixedPlot',changes[1],peak);
}

function render(){
  source=local?'local':dom('group').value;
  signal=dom('signal').value;
  settings={percent:parseInt(dom('percent').value,10),lead:Number(dom('lead').value),
            pack:Number(dom('pack').value),rule:dom('rule').value};
  const groups=local?[local]:source==='sample'?Object.values(catalogs):[catalogs[source]];
  report=shelfReport(groups,settings,signal);
  const a=report.sales.totals, b=report.flexible.totals, c=report.restricted.totals;
  dom('info').textContent=(local?'Local file': 'UCI Online Retail')+' · '+number(report.products)+
    (report.products===1?' product · ':' products · ')+number(a.observed)+' recorded units · '+number(report.capacity)+
    ' units of weekly space'+(groups.length>1?' across five separate trucks':'')+'.';
  dom('versus').textContent=option('signal')+' vs. sales only';
  const free=b.filled-a.filled, fixed=c.filled-a.filled;
  for(const [key,delta] of [['flex',free],['fixed',fixed]]){
    dom(key).textContent=signed(delta);
    dom(key).className='number '+tone(delta);
  }
  dom('supply').textContent='Change in units received '+signed(b.received-a.received)+
    ' · closing stock '+signed(b.closing-a.closing)+'.';
  dom('match').textContent=report.underfilled?
    'Receipts differed. '+number(a.received-c.received)+' fewer units were delivered under these limits.':
    'Receipts matched every week. Closing stock changed by '+signed(c.closing-a.closing)+' units.';
  let message;
  if(!report.capacity) message='The weekly budget cannot fit one case. Try a smaller case or a higher truck limit.';
  else if (!a.observed) message='No sales were recorded in the evaluation weeks. A fill rate cannot be calculated.';
  else if (report.underfilled) message='The adjusted rule requested fewer cases in some weeks. This comparison does not isolate the effect of allocation.';
  else if (free>0 && fixed<=0) message='The gain disappears when deliveries match. The extra volume covered under the first rule came with more stock received.';
  else if (fixed>0) message='With the same deliveries, the selected signal covered '+number(fixed)+' more units than sales only.';
  else if (fixed<0) message='With the same deliveries, sales only covered '+number(-fixed)+' more units than the selected signal.';
  else message='The two signals filled the same number of units under the sales-only schedule.';
  dom('finding').textContent=message+' This is a historical simulation. Prices and real lost sales are unknown.';
  ledger();
  dom('study').hidden=false;
  dom('save').disabled=false;
}

function download(file,text){
  const a=document.createElement('a');
  a.download=file;
  a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function lock(value){
  for(const key of ['own','params','template','reset','save','week']) dom(key).disabled=value;
}
dom('params').onchange=render;
dom('week').onchange=ledger;
dom('save').onclick=()=>download('shelf-weeks.csv',weekReport(report,settings,signal,source));
dom('template').onclick=()=>download('weekly-sales.csv','sku,weekly_units\n'+
  catalogs[1].map(({sku,y})=>sku+','+y.join(' ')).join('\n')+'\n');
dom('own').onclick=()=>dom('file').click();
dom('file').onchange=async()=>{
  const f=dom('file').files[0];
  if(!f)return;
  lock(true);
  try{
    if(f.size>200000) throw Error('Use a file up to 200 KB.');
    const rows=readWeeks(await f.text());
    local=rows;
    const menu=dom('group');
    if(!menu.querySelector('option[value="local"]'))menu.add(new Option('Local products','local'));
    menu.value='local';
    menu.disabled=true;
    dom('alert').textContent='';
    dom('week').value='all';
    render();
  } catch(err) {
    dom('alert').textContent=err.message+' Previous results retained.';
  } finally {
    dom('file').value='';
    lock(false);
  }
};
dom('reset').onclick=()=>{
  local=null;
  dom('group').querySelector('option[value="local"]')?.remove();
  dom('group').disabled=false;
  for(const select of dom('params').querySelectorAll('select')){
    const initial=[...select.options].findIndex(item=>item.defaultSelected);
    select.selectedIndex=Math.max(0,initial);
  }
  dom('week').value='all';
  dom('alert').textContent='';
  render();
};
async function readCatalogs(){
  const sample=await (await fetch('sample.json')).json();
  const more=await (await fetch('other-catalogs.json')).json();
  return {1:sample.sales,...more};
}
async function init(){
  lock(true);
  const raw=await readCatalogs();
  catalogs=Object.fromEntries(Object.entries(raw).map(([key,group])=>[key,values(group)]));
  for(let n=37;n<=52;n++)dom('week').add(new Option('Week '+n,String(n)));
  render();
  lock(false);
}
init().catch(()=>{dom('info').textContent='Sales history unavailable. Open the standalone file or serve the web directory over HTTP.';});
