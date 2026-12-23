const periods={day:'วัน',week:'สัปดาห์',month:'เดือน',year:'ปี'};
const metrics={follow:'ติดตามลูกค้า',reserved:'จองรถ',sold:'ขายรถ'};
let period='week', offset=0, metric='follow', requestId=0;
const iso=d=>d.toISOString().slice(0,10);
const fmt=(d,options)=>new Intl.DateTimeFormat('th-TH',{timeZone:'UTC',...options}).format(d);
export function bounds(now,type,shift){
  const start=new Date(now.getTime()+7*3600000);
  start.setUTCHours(0,0,0,0);
  if(type==='year')start.setUTCMonth(0,1);
  if(type==='month')start.setUTCDate(1);
  if(type==='week')start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
  function advance(d,n){
    if(type==='year')d.setUTCFullYear(d.getUTCFullYear()+n);
    else if(type==='month')d.setUTCMonth(d.getUTCMonth()+n);
    else d.setUTCDate(d.getUTCDate()+n*(type==='week'?7:1));
  }
  advance(start,shift);
  const end=new Date(start);advance(end,1);
  return {start,end};
}
export async function drawStats(el){
  const seq=++requestId;
  const {start,end}=bounds(new Date(),period,offset);
  const last=new Date(end-86400000);
  el.innerHTML=`<div class="stat-head"><div><h2>สถิติงานขาย</h2><small>${fmt(start,{day:'numeric',month:'short',year:'numeric'})}${period==='day'?'':' – '+fmt(last,{day:'numeric',month:'short',year:'numeric'})} · เวลาไทย</small></div><div class="stat-tabs">${Object.entries(periods).map(([id,label])=>`<button class="quiet" data-period="${id}" aria-pressed="${period===id}">${label}</button>`).join('')}</div></div><div class="toolbar"><button class="quiet" data-shift="-1">ก่อนหน้า</button><button class="quiet" data-shift="1" ${offset===0?'disabled':''}>ถัดไป</button></div><div class="stats-data" aria-live="polite">กำลังโหลดสถิติ…</div>`;
  el.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.period){period=b.dataset.period;offset=0;}
    else if(b.dataset.shift)offset+=Number(b.dataset.shift);
    else if(b.dataset.metric)metric=b.dataset.metric;
    else return;
    drawStats(el);
  };
  const output=el.querySelector('.stats-data');
  try{
    const response=await fetch('/api/stats?from='+iso(start)+'&to='+iso(end));
    if(!response.ok)throw Error();
    const rows=await response.json();
    if(seq!==requestId)return;
    const n=period==='day'?24:period==='year'?12:(end-start)/86400000;
    const bars=Array(n).fill(0);
    const totals={follow:0,reserved:0,sold:0};
    for(const row of rows){
      totals[row.kind]+=row.total;
      if(row.kind!==metric)continue;
      const index=period==='day'?Number(row.hour.slice(11)):period==='year'?Number(row.hour.slice(5,7))-1:(Date.parse(row.hour.slice(0,10))-start)/86400000;
      bars[index]+=row.total;
    }
    const max=Math.max(1,...bars);
    function label(i){
      if(period==='day')return String(i).padStart(2,'0')+' น.';
      if(period==='year')return fmt(new Date(Date.UTC(start.getUTCFullYear(),i,1)),{month:'short'});
      const d=new Date(+start+i*86400000);
      return period==='week'?fmt(d,{weekday:'short',day:'numeric'}):String(d.getUTCDate());
    }
    output.innerHTML=`<div class="stat-tabs">${Object.entries(metrics).map(([id,name])=>`<button data-metric="${id}" class="quiet" aria-pressed="${id===metric}">${name} <b>${totals[id]}</b></button>`).join('')}</div><div class="plot-scroll"><div class="barplot" role="list" aria-label="${metrics[metric]} จำนวนครั้ง" style="--bins:${n}">${bars.map((v,i)=>`<div role="listitem" aria-label="${label(i)} ${v} ครั้ง" class="plot-col"><span class="bar-area"><i style="height:${100*v/max}%"><b>${v||''}</b></i></span><small>${label(i)}</small></div>`).join('')}</div></div><small>${totals[metric]?'จำนวนครั้งที่บันทึกกิจกรรม':'ไม่มีรายการ'+metrics[metric]+'ที่บันทึกในช่วงนี้'}</small>`;
  }catch{if(seq===requestId)output.textContent='โหลดสถิติไม่สำเร็จ กรุณาเลือกช่วงเวลาอีกครั้ง';}
}
