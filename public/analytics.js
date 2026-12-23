import {vehicleHistory} from './closing.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money=value=>'฿'+Number(value||0).toLocaleString('th-TH',{maximumFractionDigits:0});
const ranges={"30d":'30 วัน',"90d":'90 วัน',"12m":'12 เดือน',all:'ทั้งหมด'};
const stageNames={new:'ลูกค้าใหม่',contact:'ติดต่อแล้ว',visit:'นัดดูรถ',offer:'เสนอราคา',won:'ปิดการขาย',lost:'ไม่สำเร็จ'};
const stockNames={available:'พร้อมขาย',reserved:'จองแล้ว',sold:'ขายแล้ว'};
let request=0;
const carLabel=row=>[row.brand,row.model].filter(Boolean).join(' ')||'ไม่ระบุรุ่น';
function panel(title,subtitle,content,extra=''){
  return `<section class="panel analytics-panel ${extra}"><div class="analytics-panel-head"><div><h2>${title}</h2>${subtitle?`<small>${subtitle}</small>`:''}</div></div>${content}</section>`;
}
function bars(rows,{label,value,format,maxValue,empty='ยังไม่มีข้อมูล',color='',invert=false}={}){
  if(!rows?.length)return `<p class="muted analytics-empty">${empty}</p>`;
  const max=maxValue||Math.max(1,...rows.map(row=>Number(row[value]||0)));
  const min=Math.min(...rows.map(row=>Number(row[value]||0)));
  return `<div class="analytics-bars ${color}">${rows.map(row=>{
    const amount=Number(row[value]||0),ratio=invert?(max===min?1:(max-amount)/(max-min)):amount/max,width=Math.max(amount?3:0,100*ratio);
    return `<div class="analytics-bar-row"><div class="analytics-bar-label"><span>${esc(label(row))}</span><b>${esc(format(amount,row))}</b></div><div class="analytics-bar-track"><i style="width:${width}%"></i></div></div>`;
  }).join('')}</div>`;
}
function monthBars(rows){
  if(!rows?.length)return '<p class="muted analytics-empty">ยังไม่มีรายการปิดการขายในช่วงนี้</p>';
  const max=Math.max(1,...rows.map(row=>Number(row.revenue||0)));
  return `<div class="analytics-months">${rows.map(row=>{
    const month=new Date(row.month+'-01T00:00:00Z').toLocaleDateString('th-TH',{timeZone:'UTC',month:'short',year:'2-digit'});
    const height=Math.max(Number(row.revenue)?4:0,100*Number(row.revenue||0)/max);
    return `<div class="analytics-month"><span class="analytics-month-value">${esc(Number(row.units))} คัน · ${esc(money(row.revenue))}</span><div class="analytics-month-track"><i style="height:${height}%"></i></div><small>${esc(month)}</small></div>`;
  }).join('')}</div>`;
}
function listTotal(rows,key){return (rows||[]).reduce((sum,row)=>sum+Number(row[key]||0),0);}
function makeContent(data){
  const summaries=[
    ['ขายออก',`${Number(data.summary.units||0).toLocaleString('th-TH')} คัน`,'ในช่วงเวลาที่เลือก'],
    ['ยอดขายจริง',money(data.summary.revenue),'ยอดปิดการขายที่บันทึกแล้ว'],
    ['ราคาเฉลี่ยต่อคัน',money(data.summary.avg_price),'คำนวณจากยอดขายจริง'],
    ['ลูกค้าที่สนใจรถ',`${listTotal(data.interest,'customers').toLocaleString('th-TH')} ราย`,'ลูกค้าที่ระบุรุ่นรถไว้']
  ];
  const sold=bars(data.soldModels,{label:carLabel,value:'units',format:(n,row)=>`${n} คัน · ${money(row.revenue)}`,empty:'ยังไม่มีรถที่ปิดการขายในช่วงนี้'});
  const fast=bars(data.fastModels,{label:carLabel,value:'avg_days',format:(n,row)=>`${Number(n).toLocaleString('th-TH')} วัน · ${row.units} คัน`,empty:'ยังคำนวณไม่ได้ — เพิ่มวันที่รถเข้าและบันทึกการปิดการขายก่อน',color:'fast-bars',invert:true});
  const aging=bars(data.agingModels,{label:carLabel,value:'avg_days',format:(n,row)=>`${Number(n).toLocaleString('th-TH')} วัน · ${row.units} คัน`,empty:'รถที่ยังอยู่ในคลังยังไม่มีวันที่รถเข้า',color:'stock-bars'});
  const interest=bars(data.interest,{label:carLabel,value:'customers',format:n=>`${n} ราย`,empty:'ยังไม่มีลูกค้าที่ระบุรถที่สนใจ'});
  const channel=bars(data.channels,{label:row=>row.channel,value:'leads',format:n=>`${n} ราย`,empty:'ยังไม่มีข้อมูลช่องทางลูกค้า',color:'channel-bars'});
  const stages=bars(data.stages,{label:row=>stageNames[row.stage]||row.stage,value:'leads',format:n=>`${n} ดีล`,empty:'ยังไม่มีดีล',color:'stage-bars'});
  const stock=bars(data.stock,{label:row=>stockNames[row.status]||row.status,value:'cars',format:n=>`${n} คัน`,empty:'ยังไม่มีรถในคลัง',color:'stock-bars'});
  const closers=bars(data.closers,{label:row=>row.name,value:'revenue',format:(n,row)=>`${money(n)} · ${row.units} คัน`,empty:'ยังไม่มีข้อมูลยอดขายตามผู้ปิดการขาย'});
  const start=new Date(data.from+'T00:00:00Z').toLocaleDateString('th-TH',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
  const endDate=new Date(Date.parse(data.to+'T00:00:00Z')-86400000);
  const end=endDate.toLocaleDateString('th-TH',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
  return `<div class="analytics-summary">${summaries.map(([name,value,note])=>`<article class="analytics-kpi"><span>${esc(name)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></article>`).join('')}</div><p class="muted analytics-period">ช่วงข้อมูล: ${esc(start)} – ${esc(end)}</p><div class="analytics-grid">${data.archived?.length?panel('ประวัติรถที่เก็บเข้ารายงาน','รถที่ปิดการขายในช่วงที่เลือก',data.archived.map(car=>`<p><button class="quiet" data-history="${esc(car.stock)}">${esc(car.stock)} · ${esc(car.brand)} ${esc(car.model)}</button> ${esc(money(car.price))}</p>`).join(''),'wide-panel'):''}${panel('รุ่นที่ขายดี','เรียงตามจำนวนคันที่ขายได้',sold)}${panel('รุ่นที่ขายออกไว','เฉลี่ยจากวันที่รถเข้าถึงวันขาย · แสดงจำนวนคันที่คำนวณได้',fast)}${panel('รถที่ยังอยู่ในคลัง','จำนวนวันเฉลี่ยตั้งแต่วันที่รถเข้าจนถึงวันนี้',aging)}${panel('รุ่นที่ลูกค้าสนใจ','นับลูกค้าที่ระบุรถรุ่นนั้นใน CRM',interest)}${panel('ยอดขายรายเดือน','จำนวนคันและยอดขายจริง',monthBars(data.salesByMonth),'wide-panel')}${panel('ช่องทางที่ได้ลูกค้า','จำนวนรายชื่อลูกค้าที่เพิ่มในช่วงนี้',channel)}${panel('ดีลตามขั้นตอน','สถานะปัจจุบันของลูกค้าที่เพิ่มในช่วงนี้',stages)}${panel('สถานะรถในคลัง','ภาพรวมรถทั้งหมด ณ ตอนนี้',stock)}${panel('ผลงานผู้ปิดการขาย','เรียงตามยอดขายจริง',closers)}</div>`;
}
export async function drawAnalytics(el,range='12m'){
  const seq=++request;
  el.innerHTML='<p class="muted">กำลังประมวลผลสถิติ…</p>';
  try{
    const response=await fetch('/api/analytics?range='+encodeURIComponent(range));
    if(!response.ok)throw Error();
    const data=await response.json();
    if(seq!==request)return;
    el.innerHTML=makeContent(data);
    for(const button of el.querySelectorAll('[data-history]'))button.onclick=()=>vehicleHistory(button.dataset.history);
  }catch{if(seq===request)el.innerHTML='<p class="muted">โหลดสถิติไม่สำเร็จ กรุณาลองใหม่</p>';}
}
export {ranges};
