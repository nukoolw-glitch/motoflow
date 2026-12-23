import {today} from './tasks.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>'฿'+Number(v).toLocaleString('th-TH',{maximumFractionDigits:2});
function modal(title){
  const d=document.createElement('dialog');
  d.innerHTML=`<h2>${esc(title)}</h2><div class="modal-content"></div><button class="quiet" type="button">ปิด</button>`;
  d.querySelector('button').onclick=()=>d.close();
  document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d;
}
export async function vehicleHistory(id){
  const d=modal('ประวัติรถ '+id),out=d.querySelector('.modal-content');
  out.textContent='กำลังโหลด…';
  try{
    const r=await fetch('/api/vehicle-history?id='+encodeURIComponent(id));if(!r.ok)throw Error();
    const {sale,events}=await r.json();
    const names={reserved:'จองรถ',available:'คืนรถเข้าสต็อก',sold:'ขายรถ'};
    out.innerHTML=(sale?`<h3>สรุปการขาย</h3><p>${esc(sale.customer)} · ผู้ปิดการขาย ${esc(sale.actor)}${sale.referrer?'<br>ผู้แนะนำลูกค้า '+esc(sale.referrer):''}</p><p>ราคาตั้ง ${money(sale.asking)} · ราคาขายจริง <b>${money(sale.price)}</b><br>ส่วนลด ${money(Math.max(0,sale.asking-sale.price))} · มัดจำ ${money(sale.deposit)}<br>วันส่งมอบ ${esc(sale.delivery)}</p>`:'')+
      (events.length?'<ol>'+events.map(e=>`<li><strong>${esc(names[e.kind]||e.kind)}</strong> · ${esc(new Date(e.at.replace(' ','T')+'Z').toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}))}<br>${esc(e.actor||'ไม่ระบุผู้ดำเนินการ')}${e.customer?' · ลูกค้า '+esc(e.customer):''}</li>`).join('')+'</ol>':'<p>ยังไม่มีประวัติที่บันทึกไว้</p>');
  }catch{out.textContent='โหลดประวัติไม่สำเร็จ';}
}
export function confirmCloseSale(car,leads,refresh){
  if(!car)return;
  const d=modal('ยืนยันปิดการขาย'),out=d.querySelector('.modal-content');
  d.querySelector('button.quiet').remove();
  out.innerHTML=`<p>รหัสรถ <strong>${esc(car.stock_id)}</strong></p><p>รุ่นรถ <strong>${esc(car.brand+' '+car.model)}</strong></p><p>เมื่อยืนยัน รถจะออกจากคลังและเก็บรูปในถังขยะตามกำหนดของร้าน โดยประวัติการขายยังอยู่</p><div class="actions"><button class="quiet" type="button" data-cancel>ยกเลิก</button><button class="primary" type="button" data-confirm>ยืนยันการขาย</button></div>`;
  out.querySelector('[data-cancel]').addEventListener('click',()=>d.close());
  out.querySelector('[data-confirm]').addEventListener('click',()=>{d.close();closeSale(car,leads,refresh);});
}
export function closeSale(car,leads,refresh){
  const d=modal('ปิดการขาย · '+car.stock_id),out=d.querySelector('.modal-content');
  out.innerHTML=`<p>${esc(car.brand+' '+car.model)} · ราคาตั้ง ${money(car.price_thb)}</p><p>ไม่ต้องเลือกดีลใน CRM · เว้นชื่อลูกค้าได้ หากรถจองไว้ระบบจะใช้ข้อมูลผู้จอง</p><form><div class="fields"><label>ชื่อลูกค้า (ไม่บังคับ)<input name="customer" maxlength="150" value="${esc(car.booking?.customer||'')}" placeholder="เว้นว่างได้"></label><label>ราคาขายจริง (บาท)<input name="price" type="number" min=".01" step=".01" value="${Number(car.price_thb)}" required></label><label>มัดจำที่รับแล้ว (บาท)<input name="deposit" type="number" min="0" step=".01" value="${car.booking?Number(car.booking.deposit||0):''}" placeholder="0 หรือเว้นว่างไว้"></label><label>วันส่งมอบ<input name="delivery" type="date" value="${today()}" required></label></div><p class="summary"></p><p role="status"></p><button class="primary">ยืนยันการขาย</button></form>`;
  const f=out.querySelector('form'),price=f.elements.price,deposit=f.elements.deposit;
  const calculate=()=>{deposit.max=price.value;out.querySelector('.summary').textContent='ส่วนลด '+money(Math.max(0,car.price_thb-Number(price.value)))+' · คงเหลือหลังหักมัดจำ '+money(Number(price.value)-Number(deposit.value));};
  f.oninput=calculate;calculate();
  f.onsubmit=async event=>{
    event.preventDefault();const button=f.querySelector('button');button.disabled=true;
    try{
      const depositValue=f.elements.deposit.value.trim();
      const r=await fetch('/api/close-sale',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:car.stock_id,revision:car.revision,customer:f.elements.customer.value.trim(),price:Number(price.value),...(depositValue?{deposit:Number(depositValue)}:{}),delivery:f.elements.delivery.value})});
      if(!r.ok)throw Error();d.close();await refresh();
    }catch{out.querySelector('[role=status]').textContent='บันทึกไม่สำเร็จ กรุณาตรวจสอบราคา สิทธิ์ และโหลดข้อมูลล่าสุด';}
    finally{button.disabled=false;}
  };
}
