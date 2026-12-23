// Weekly observations. Each method forecasts the next h weeks using a strict prefix.
export const methods=['last','mean4','mean12','median8','croston'];
const sum=a=>a.reduce((a,b)=>a+b,0);
function level(y,method){
  if(method==='last')return y.at(-1);
  if(method==='median8'){
    const a=y.slice(-8).sort((a,b)=>a-b);
    return (a[3]+a[4])/2;
  }
  if(method==='croston'){
    let size=0,interval=1,last=-1;
    for(let i=0;i<y.length;i++){
      if(!y[i])continue;
      if(last===-1){size=y[i];interval=i+1;}
      else {size+=.2*(y[i]-size);interval+=.2*(i-last-interval);}
      last=i;
    }
    return .9*size/interval;
  }
  const n=method==='mean4'?4:12;
  return sum(y.slice(-n))/n;
}
export function parseCSV(text){
  if(text.length>2000000)throw Error('Maximum file size is 2 MB.');
  const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  if(lines.shift()!=='sku,on_hand,weekly_units')throw Error('Expected sku,on_hand,weekly_units');
  if(!lines.length||lines.length>1000)throw Error('Use between 1 and 1,000 rows.');
  const rows=[],seen=new Set();
  for(const [i,line] of lines.entries()){
    const [sku,qty,history,...rest]=line.split(',');
    const fields=history?.trim().split(/ +/)||[];
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,39}$/.test(sku)||seen.has(sku)||rest.length||
       fields.length<32||fields.length>104||![qty,...fields].every(v=>/^\d{1,7}$/.test(v)))
      throw Error('Check row '+(i+2)+'. Use a unique SKU and 32–104 non-negative weekly counts.');
    seen.add(sku);rows.push({sku,stock:Number(qty),y:fields.map(Number)});
  }
  return rows;
}
export function select(y,h){
  if(!Number.isInteger(h)||h<1||h>4||y.length<32)throw Error('Invalid window');
  const trials=methods.map(method=>{
    const errors=[];
    for(let t=y.length-h-15;t<=y.length-h;t++){
      errors.push(sum(y.slice(t,t+h))-level(y.slice(0,t),method)*h);
    }
    return {method,errors,mae:sum(errors.map(Math.abs))/errors.length};
  });
  return trials.sort((a,b)=>a.mae-b.mae)[0];
}
export function plan({sku,stock,y},h,q=.8){
  if(![.5,.8,.95].includes(q)||!Number.isInteger(stock)||stock<0||stock>9999999)throw Error('Invalid settings');
  const {method,errors,mae}=select(y,h);
  const forecast=level(y,method)*h;
  const buffer=Math.max(0,errors.sort((a,b)=>a-b)[Math.ceil(q*errors.length)-1]);
  return {sku,stock,method,forecast,mae,buffer,order:Math.max(0,Math.ceil(forecast+buffer-stock))};
}
export function benchmark(sales){
  const stats=Object.fromEntries([...methods,'adaptive'].map(k=>[k,0]));
  let total=0,n=0;
  for(const y of Object.values(sales)){
    for(let t=32;t<y.length;t++){
      const prefix=y.slice(0,t),best=select(prefix,1).method;
      for(const k of Object.keys(stats))stats[k]+=Math.abs(y[t]-level(prefix,k==='adaptive'?best:k));
      n++;total+=y[t];
    }
  }
  return {n,units:total,scores:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,{mae:v/n,wape:v/total}]))};
}
