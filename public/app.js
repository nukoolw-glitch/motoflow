import {mountNotifications,unregisterCurrentPush} from './notifications.js';
import {preparePWA} from './pwa.js';
import {openDelivery} from './delivery.js';
import {closeSale,confirmCloseSale,vehicleHistory} from './closing.js';
import {drawStats} from './stats.js';
import {drawAnalytics, ranges as analyticsRanges} from './analytics.js';
import {taskList,bindFollowups,historyList,today} from './tasks.js';
import {catalogue,showCarDetails,carBenefitOptions,bookingExpiryLabel,vehicleColorOptions} from './catalogue.js';
import {downloadStoreBackup} from './backup.js';
import {carFormFields} from './car-form.js';
import {icon,shortcuts} from './workspace.js';
shortcuts([['dashboard','ภาพรวม'],['crm','ลูกค้า'],['inventory','คลังรถ'],['pipeline','ดีล'],['more','เมนู']]);
const pages = {dashboard:'Dashboard',crm:'CRM',inventory:'คลังรถ',aging:'อายุสต็อก',trash:'ถังขยะรถ',pipeline:'Sales Pipeline'};
const stages = {new:'ลูกค้าใหม่',contact:'ติดต่อแล้ว',visit:'นัดดูรถ',offer:'เสนอราคา',won:'ปิดการขาย',lost:'ไม่สำเร็จ'};
const statuses = {available:'พร้อมขาย',reserved:'จองแล้ว',sold:'ขายแล้ว'};
const activityKinds = {call:'โทรศัพท์',chat:'แชต / LINE',visit:'นัดดูรถ',quote:'ส่งใบเสนอราคา',other:'อื่นๆ'};
const labels = {dashboard:'ภาพรวมการขาย',crm:'จัดการลูกค้า',inbox:'ข้อความจากลูกค้าที่สนใจรถ',inventory:'รถทั้งหมดของร้าน',pipeline:'ติดตามดีล',audit:'ตรวจสอบว่าใครเปลี่ยนข้อมูล เมื่อไร',analytics:'วิเคราะห์รุ่นรถ ลูกค้า และยอดขาย'};
const nav = document.querySelector('#nav');
const menuToggle = document.querySelector('#menuToggle');
const view = document.querySelector('#view');
const editor = document.querySelector('#editor');
const form = document.querySelector('#form');
const key = 'carflow-workspace-v1';
const money = value => '฿' + Number(value).toLocaleString('th-TH');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const options = (values, selected) => Object.entries(values).map(([id,label]) => `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(label)}</option>`).join('');
const sample = [
  {id:'D1',assignee:'demo-may',name:'คุณณัฐ',channel:'LINE',stage:'new',car:'CF-001',note:'สนใจรถคันแรก'},
  {id:'D2',assignee:'demo-non',name:'คุณพลอย',channel:'Facebook',stage:'contact',car:'CF-005',note:'ส่งรายละเอียดรถแล้ว'},
  {id:'D3',assignee:'demo-fah',name:'คุณธนา',channel:'โทรศัพท์',stage:'visit',car:'CF-008',note:'ขอนัดทดลองขับ'},
  {id:'D4',assignee:'demo-may',name:'คุณมิน',channel:'หน้าร้าน',stage:'offer',car:'CF-004',note:'รอคำตอบเรื่องเงินดาวน์'},
  {id:'D5',assignee:'demo-non',name:'คุณกานต์',channel:'หน้าร้าน',stage:'won',car:'CF-010',note:'ส่งมอบรถแล้ว'}
];
let data;
let page;
let search = '';
let colorSearch = '';
let filter = '';
let priceSort = '';
let followupFilter = 'all';
let editing;
let carPhotos=[];
let staffCarPhotos=[];
let members = [];
let teamAvailable = false;
let storeOwnerAdmin=false;
let storeProfile={storeName:'',headerText:'',logoLightUrl:'',logoDarkUrl:''};
let currentStoreId='';
const memberName = id => members.find(m => m.id === id)?.name || (id ? 'โหลดชื่อไม่ได้' : 'ยังไม่มอบหมาย');
async function loadTeam() {
  try {
    const response = await fetch('/api/team');
    if (!response.ok) throw Error();
    const result = await response.json();
    members = result.members;
    teamAvailable = true;
    storeOwnerAdmin=!!result.ownerAdmin;
    if (result.admin) { pages.team = 'ทีมเซลส์'; pages.audit='Audit Log'; pages.cleanup='ประวัติเคลียร์รูป'; pages.analytics='สถิติรวม'; pages.settings='ตั้งค่าร้าน'; }
    if(storeOwnerAdmin)pages.inbox='Inbox';else delete pages.inbox;
  } catch { teamAvailable = false; delete pages.inbox; }
}
function renderTeam() {
  view.innerHTML = `<header class="heading"><div><h1>ทีมเซลส์</h1><p class="muted">จัดการบัญชีและสิทธิ์ของทีมในร้าน</p></div></header><section class="panel team-panel"><h2>เพิ่มทีมงาน</h2><form class="toolbar team-form" id="addMember"><label>ชื่อทีมงาน <input name="name" required maxlength="100" autocomplete="name"></label><label>Username <input name="username" required pattern="[A-Za-z0-9._\\-]{3,40}" title="อักษรอังกฤษ ตัวเลข จุด ขีดกลาง หรือขีดล่าง 3–40 ตัว" autocomplete="username"></label><label>รหัสผ่านชั่วคราว <input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required placeholder="อย่างน้อย 12 ตัวอักษร"></label>${storeOwnerAdmin?'<label>ประเภทบัญชี <select name="role"><option value="sales">ทีมเซลส์</option><option value="store_manager">แอดมินร้าน</option></select></label>':''}<button class="primary">บันทึกบัญชี</button></form><p role="status" id="teamMessage"></p><div class="scroll team-table-scroll">${table(['ชื่อ','ประเภทบัญชี','Username','บัญชี'],members.map(m => [esc(m.name),`<span class="tag team-role ${m.role==='store_manager'?'manager':'sales'}">${m.role==='store_manager'?'แอดมินร้าน':'ทีมเซลส์'}</span>`,esc(m.username || 'ยังไม่มีบัญชี'),m.disabled ? '<span class="team-disabled">ปิดใช้งานแล้ว</span>' : `<button class="quiet" data-account="${esc(m.id)}">${m.username?'ตั้งรหัสผ่านใหม่':'สร้างบัญชี'}</button>`]),'crm-table team-table')}</div></section>`;
  const active=members.filter(m=>!m.disabled);
  const choices=list=>list.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
  view.insertAdjacentHTML('beforeend',`<section class="panel tasks team-close-panel"><h2>ปิดบัญชีและโอนงาน</h2><p class="muted">เลือกรายชื่อผู้รับงานก่อนปิดบัญชีได้</p><form id="closeMember" class="toolbar team-form">
    <label>บัญชีที่จะปิด <select name="id" required><option value="">เลือกเซลส์</option>${choices(active)}</select></label>
    <label>โอนงานให้ <select name="to"><option value="">ไม่มีงานต้องโอน</option></select></label><button class="quiet">ปิดบัญชี</button></form><p role="status" id="closeMsg"></p></section>`);
  const closeForm=view.querySelector('#closeMember');
  closeForm.elements.id.onchange=()=>{const member=active.find(m=>m.id===closeForm.elements.id.value);closeForm.elements.to.innerHTML='<option value="">ไม่มีงานต้องโอน</option>'+choices(active.filter(m=>m.role==='sales'&&m.username&&m.id!==closeForm.elements.id.value));closeForm.elements.to.disabled=member?.role==='store_manager';};
  closeForm.onsubmit=async e=>{
    e.preventDefault();
    const {id,to}=Object.fromEntries(new FormData(closeForm));
    if(!confirm('ปิดบัญชี '+memberName(id)+(to?' และโอนดีลที่เปิดอยู่กับรถที่จองให้ '+memberName(to):'')+'?'))return;
    const button=closeForm.querySelector('button');button.disabled=true;
    try{await leadApi('disable-seller',{id,to});await loadTeam();await loadLeads();await refreshCars();view.querySelector('#closeMsg').textContent='ปิดบัญชีเรียบร้อย';}
    catch{view.querySelector('#closeMsg').textContent='ปิดบัญชีไม่สำเร็จ หากมีงานค้าง กรุณาเลือกผู้รับงานที่มีบัญชีใช้งานอยู่';}
    finally{button.disabled=false;}
  };
  for (const b of view.querySelectorAll('[data-account]')) b.onclick=()=>{
    const m=members.find(x=>x.id===b.dataset.account), f=view.querySelector('#addMember');
    f.dataset.id=m.id;
    for(const field of ['name','username']) f.elements[field].value=m[field]||'';
    if(f.elements.role){f.elements.role.value=m.role;f.elements.role.disabled=true;}
    f.elements.name.readOnly=true;
    f.elements.password.focus();
    view.querySelector('h2').textContent='ตั้งค่าบัญชี '+m.name;
  };
  document.querySelector('#addMember').onsubmit = async event => {
    event.preventDefault();
    const f = event.currentTarget;
    f.querySelector('button').disabled = true;
    const message = document.querySelector('#teamMessage');
    try {
      const response = await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(f)),id:f.dataset.id})});
      if (!response.ok) throw Error(response.status === 409 ? 'Username นี้มีผู้ใช้แล้ว' : 'เพิ่มเซลส์ไม่สำเร็จ กรุณาตรวจสอบข้อมูลและสิทธิ์');
      const member = await response.json();
      await loadTeam();
      if (page === 'team') { renderTeam(); document.querySelector('#teamMessage').textContent = 'บันทึกบัญชี '+member.name+' แล้ว'; }
    } catch (error) { message.textContent = error.message; }
    finally { f.querySelector('button').disabled = false; }
  };
}
async function renderInbox(){
  view.innerHTML=`<header class="heading inbox-heading"><div><h1>Inbox</h1><p class="muted">ข้อความจากลูกค้าที่กด “สนใจคันนี้” บนหน้าคลังรถ</p></div><div class="inbox-heading-actions"><span class="inbox-count" id="inboxCount">กำลังโหลด</span><button class="quiet" id="refreshInbox" type="button">รีเฟรช</button></div></header><section class="panel inbox-panel" id="inboxResults" aria-live="polite"><div class="inbox-loading"><span class="inbox-spinner" aria-hidden="true"></span><span>กำลังโหลด Inbox…</span></div></section>`;
  const results=view.querySelector('#inboxResults');
  async function refresh(){
    const button=view.querySelector('#refreshInbox');if(button){button.disabled=true;button.setAttribute('aria-busy','true');button.textContent='กำลังรีเฟรช…';}
    try{
      data.inbox=await leadApi('inbox');
      const rows=data.inbox.map(item=>{
        const at=item.origin?.at?new Date(item.origin.at):null;
        const date=at&&!Number.isNaN(at.valueOf())?at.toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}):item.createdDay||'—';
        const phone=String(item.phone||'');
        return [`<b>${esc(item.name)}</b>`,esc(carName(carBy(item.car))),phone?`<a href="tel:${esc(phone)}">${esc(phone)}</a>`:'—',`<span class="tag inbox-stage">${esc(customerStages[item.stage]||item.stage||'ลูกค้าใหม่')}</span>`,esc(item.origin?.sellerName||'ติดต่อร้านโดยตรง'),esc(date)];
      });
      view.querySelector('#inboxCount').textContent=`${rows.length} รายการ`;
      results.innerHTML=rows.length?table(['ลูกค้า','รถที่สนใจ','เบอร์โทร','สถานะ','ผู้แนะนำ','วันที่'],rows,'crm-table inbox-table'):'<div class="inbox-empty"><span aria-hidden="true">✉</span><strong>ยังไม่มีข้อความจากลูกค้า</strong><p>ข้อความจะปรากฏที่นี่ เมื่อลูกค้าส่งข้อมูลจากปุ่ม “สนใจคันนี้”</p></div>';
    }catch{view.querySelector('#inboxCount').textContent='';results.innerHTML='<div class="inbox-empty inbox-error"><strong>โหลด Inbox ไม่สำเร็จ</strong><p>ตรวจสอบการเชื่อมต่อหรือสิทธิ์บัญชี แล้วกดรีเฟรชอีกครั้ง</p></div>';}
    finally{const button=view.querySelector('#refreshInbox');if(button){button.disabled=false;button.removeAttribute('aria-busy');button.textContent='รีเฟรช';}}
  }
  view.querySelector('#refreshInbox').onclick=refresh;
  await refresh();
}
const carBy = id => data.cars.find(car => car.stock_id === id);
const carName = car => car ? car.brand + ' ' + car.model : 'ยังไม่เลือกรถ';
function nextStockId(){
  const numbers=(data?.cars||[]).map(car=>/^CF-(\d+)$/i.exec(String(car.stock_id||''))).filter(Boolean).map(match=>Number(match[1]));
  const next=Math.max(0,...numbers)+1;
  const width=Math.max(3,...numbers.map(number=>String(number).length));
  return 'CF-'+String(next).padStart(width,'0');
}
const customerStages={...stages,deleted:'ลบดีลแล้ว'};
const customerStage=lead=>lead.deletedDeal?'deleted':lead.stage;
const stageTag = id => `<span class="tag ${esc(id)}">${esc(customerStages[id])}</span>`;
async function leadApi(path,body){
  const r=await fetch('/api/'+path,body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
  if(!r.ok)throw Error(r.status===409?'ดีลถูกแก้ไขแล้ว กรุณาเปิดใหม่':'บันทึกหรือโหลด CRM ไม่สำเร็จ');
  return r.json();
}
async function loadLeads(){
  const contacts=await leadApi('leads?contacts=1');
  data.contacts=contacts;
  data.leads=contacts.filter(lead=>!lead.deletedDeal);
}
async function refreshLeads(){await loadLeads();render();}
async function saveLead(lead){
  if(lead.stage==='won' && data.leads.find(l=>l.id===lead.id)?.stage!=='won'){
    alert('เปิดคลังรถแล้วกด ปิดการขาย เพื่อยืนยันราคาขายและลูกค้า');render();return false;
  }
  try{await leadApi('lead',{lead});await refreshLeads();return true;}
  catch(e){alert(e.message);await refreshLeads().catch(()=>{});return false;}
}
bindFollowups(view,refreshLeads);
function bookingAlerts(){
  const now=today();
  const limit=new Date(Date.parse(now)+3*86400000).toISOString().slice(0,10);
  const due=data.cars.filter(c=>c.status==='reserved' && c.booking?.expires && c.booking.expires<=limit).sort((a,b)=>a.booking.expires.localeCompare(b.booking.expires));
  if(!due.length)return '';
  return `<section class="panel tasks"><h2>รายการจองหมดอายุหรือครบกำหนดใน 3 วัน</h2><div class="scroll">${table(['รถ','ลูกค้า','ผู้ดูแล','มัดจำ','ครบกำหนด'],due.map(c=>[esc(c.stock_id+' · '+carName(c)),esc(c.booking.customer),esc(c.booked_name||'—'),money(c.booking.deposit),esc(bookingExpiryLabel(c.booking.expires))+(c.booking.expires<now?' · เกินกำหนด':'')]))}</div><button class="quiet" data-page="inventory">จัดการในคลังรถ</button></section>`;
}
function dashboard() {
  const countCars = status => data.cars.filter(car => car.status === status).length;
  const countStage = stage => data.leads.filter(lead => lead.stage === stage).length;
  const active = data.leads.filter(lead => !['won','lost'].includes(lead.stage));
  const total = data.cars.reduce((sum,car)=>sum+(car.actual_price||0),0);
  const metrics = [['รถพร้อมขาย',countCars('available')],['รถจองแล้ว',countCars('reserved')],['ดีลที่กำลังติดตาม',active.length],['ยอดขายจริงที่ยืนยันแล้ว',money(total)]];
  const readyPercent = Math.round(100 * countCars('available') / (data.cars.length || 1));
  return `<div class="grid overview-metrics">${metrics.map(([label,value]) => `<div class="stat"><span class="muted">${label}</span><strong>${value}</strong></div>`).join('')}</div>
  <div class="overview-layout"><div class="overview-main"><div class="split"><div class="panel"><h2>ดีลตามขั้นตอน</h2>${Object.entries(stages).map(([id,label]) => `<div class="line"><span>${label}</span><b>${countStage(id)}</b></div><div class="meter"><i style="width:${100 * countStage(id) / (data.leads.length || 1)}%"></i></div>`).join('')}</div>
  <div class="panel"><h2>ดีลที่กำลังติดตาม</h2><div class="scroll">${table(['ลูกค้า','รถที่สนใจ','ขั้นตอน','เซลส์ผู้ดูแลดีล'], active.slice(0,6).map(lead => [esc(lead.name),esc(carName(carBy(lead.car))),stageTag(lead.stage),esc(memberName(lead.assignee))]))}</div><p><button class="quiet" data-page="pipeline">เปิด Sales Pipeline</button></p></div></div></div><section class="panel stock-summary"><h2>สัดส่วนรถพร้อมขาย</h2><div class="stock-dial" style="--ready:${readyPercent}%"><div><strong>${readyPercent}%</strong><small>พร้อมขาย</small></div></div><dl>${Object.entries(statuses).map(([id,label]) => `<div><dt>${label}</dt><dd>${countCars(id)} คัน</dd></div>`).join('')}</dl><button class="quiet" data-page="inventory">เปิดคลังรถ</button></section></div>`;
}
function table(headers, rows, className='') {
  if (!rows.length) return '<p class="muted">ไม่พบรายการ</p>';
  return `<table class="${className}"><thead><tr>${headers.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map((cell,index) => `<td data-label="${esc(headers[index])}"><div class="cell-value">${cell}</div></td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const editButton = id => `<button class="quiet" data-edit="${esc(id)}">แก้ไข</button>`;
let exportPeriod='all', exportBasis='createdDay';
const periodLength={day:10,month:7,year:4};
const periodValues={day:today(),month:today().slice(0,7),year:today().slice(0,4)};
function matchesPeriod(lead){
  if(exportPeriod==='all')return true;
  const value=periodValues[exportPeriod];
  return value.length===periodLength[exportPeriod] && lead[exportBasis]?.slice(0,periodLength[exportPeriod])===value;
}
function exportControls(){
  const period=select('ช่วงเวลา','exportPeriod',{all:'ทั้งหมด',day:'รายวัน',month:'รายเดือน',year:'รายปี'},exportPeriod);
  if(exportPeriod==='all')return period;
  const basis=select('อิงจาก','exportBasis',{createdDay:'วันที่เพิ่มลูกค้า',followup:'วันนัดติดตาม'},exportBasis);
  const type={day:'date',month:'month',year:'number'}[exportPeriod];
  return period+basis+input({day:'วันที่',month:'เดือน',year:'ปี ค.ศ.'}[exportPeriod],'periodValue',periodValues[exportPeriod],type,exportPeriod==='year'?'min="1000" max="9999"':'');
}
function matchesFollowup(lead,day) {
  if(followupFilter==='all')return true;
  if(!lead.followup || ['won','lost'].includes(lead.stage))return false;
  return followupFilter==='today' ? lead.followup===day : lead.followup<day;
}
function filteredCustomers() {
  const day=today();
  const term=search.trim().toLowerCase();
  return data.contacts.filter(l=>matchesFollowup(l,day) && matchesPeriod(l) && (!filter || customerStage(l)===filter) &&
    [l.name,l.phone,l.channel,carName(carBy(l.car))].join(' ').toLowerCase().includes(term));
}
function customerCsvCell(value) {
  let text=String(value??'');
  if (/^\s*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
function exportCustomers() {
  const leads=filteredCustomers();
  if(!leads.length){alert('ไม่มีรายชื่อลูกค้าตามตัวกรองนี้');return;}
  const rows=[['รหัสดีล','ชื่อลูกค้า','เบอร์โทร','ช่องทางติดต่อ','เซลส์ผู้รับผิดชอบ','รหัสรถ','รถที่สนใจ','ขั้นตอนการขาย','วันที่เพิ่มลูกค้า','วันนัดติดตาม','บันทึก']];
  for(const l of leads) rows.push([l.id,l.name,l.phone,l.channel,memberName(l.assignee),l.car,carName(carBy(l.car)),customerStages[customerStage(l)]||l.stage,l.createdDay,l.followup,l.note]);
  const csv=rows.map(row=>row.map(customerCsvCell).join(',')).join('\r\n')+'\r\n';
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download='MotoFlow-customers-'+(exportPeriod==='all'?'all-'+today():exportBasis+'-'+periodValues[exportPeriod])+'.csv';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function records(inventory) {
  const matches = (...values) => values.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  if (inventory) {
    const colorTerm=colorSearch.trim().toLowerCase();
    const cars=data.cars.filter(c => (filter ? c.status === filter : c.status !== 'sold') && matches(c.stock_id,c.brand,c.model,c.variant,c.year) && (!colorTerm || [c.color,c.interior_color].join(' ').toLowerCase().includes(colorTerm)));
    return catalogue(cars,true,false,false,priceSort);
  }
  const rows = filteredCustomers().map(l => [`<b>${esc(l.name)}</b>${l.phone ? '<br><small>'+esc(l.phone)+'</small>' : ''}`,esc(l.channel)+(l.origin?`<br><small>รถต้นทาง ${esc(l.origin.car)} · ${l.origin.sellerName?'ผู้แนะนำ '+esc(l.origin.sellerName):'ติดต่อร้านโดยตรง'}</small>`:''),esc(memberName(l.assignee)),esc(carName(carBy(l.car))),stageTag(customerStage(l)),esc(l.followup || '—'),editButton(l.id)]);
  return table(['ลูกค้า','ช่องทาง','เซลส์ผู้รับผิดชอบ','รถที่สนใจ','ขั้นตอน','นัดติดตาม','จัดการ'], rows, 'crm-table');
}
function dealVehicle(lead){
  const car=carBy(lead.car);
  if(!lead.car)return 'ยังไม่เลือกรถ';
  return car?carName(car)+' · '+lead.car:'รหัสรถ '+lead.car;
}
function confirmDeleteDeal(id){
  const lead=data.leads.find(item=>item.id===id);
  if(!lead||document.querySelector('.deal-delete-dialog'))return;
  const dialog=document.createElement('dialog');
  dialog.className='deal-delete-dialog';
  dialog.setAttribute('aria-labelledby','deleteDealTitle');
  dialog.setAttribute('aria-describedby','deleteDealInfo');
  dialog.innerHTML=`<h2 id="deleteDealTitle">ยืนยันลบดีล</h2>
    <div class="deal-delete-summary"><strong>${esc(lead.name)}</strong><span>${esc(dealVehicle(lead))}</span>
    <span class="muted">${esc(stages[lead.stage])}${lead.createdDay?' · สร้างเมื่อ '+esc(lead.createdDay):''}</span></div>
    <p id="deleteDealInfo">ดีลนี้จะหายจาก Sales Pipeline และงานติดตาม ข้อมูลลูกค้าใน CRM การจอง และประวัติการขายจะยังอยู่</p>
    <p role="alert"></p>
    <div class="actions"><button type="button" class="quiet" data-dismiss autofocus>ยกเลิก</button>
    <button type="button" class="confirm-delete-deal">ยืนยันลบดีล</button></div>`;
  const cancel=dialog.querySelector('[data-dismiss]'),confirmButton=dialog.querySelector('.confirm-delete-deal');
  const message=dialog.querySelector('[role=alert]');
  cancel.onclick=()=>dialog.close();
  dialog.oncancel=event=>{if(cancel.disabled)event.preventDefault();};
  dialog.onclose=()=>dialog.remove();
  confirmButton.onclick=async()=>{
    if(confirmButton.disabled)return;
    cancel.disabled=confirmButton.disabled=true;
    confirmButton.textContent='กำลังลบ…';
    message.textContent='';
    try{
      const response=await fetch('/api/deal-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,revision:lead.revision})});
      const result=await response.json();
      if(!response.ok||!result.ok){
        message.textContent=result.error||'ลบดีลไม่สำเร็จ กรุณาตรวจสอบสิทธิ์แล้วลองอีกครั้ง';
        if(response.status===409){
          cancel.textContent='ปิด';
          confirmButton.hidden=true;
          await refreshLeads();
        }
        return;
      }
      const scroll=view.querySelector('.board')?.scrollLeft||0;
      const {stage,followup,...contact}=lead;
      data.contacts=data.contacts.map(item=>item.id===id?{...contact,deletedDeal:result.deletedDeal,revision:lead.revision+1}:item);
      data.leads=data.leads.filter(item=>item.id!==id);
      dialog.close();
      render();
      const board=view.querySelector('.board');
      if(board)board.scrollLeft=scroll;
    }catch{
      message.textContent='เชื่อมต่อระบบไม่ได้ กรุณาโหลดข้อมูลใหม่แล้วลองอีกครั้ง';
    }finally{
      cancel.disabled=confirmButton.disabled=false;
      confirmButton.textContent='ยืนยันลบดีล';
    }
  };
  document.body.append(dialog);
  dialog.showModal();
}
function pipeline() {
  return `<div class="board">${Object.entries(stages).map(([id,label]) => {
    const leads = data.leads.filter(l => l.stage === id);
    return `<section class="lane"><h2>${label} · ${leads.length}</h2>${leads.map(l => `<article class="deal"><b>${esc(l.name)}</b><p>${esc(dealVehicle(l))}</p>${l.followup ? '<small>ติดตาม '+esc(l.followup)+'</small>' : ''}<select aria-label="เปลี่ยนขั้นตอนของ ${esc(l.name)}" data-stage="${esc(l.id)}">${options(stages,l.stage)}</select>${editButton(l.id)}
      <button type="button" class="deal-delete-button" data-delete-deal="${esc(l.id)}" aria-label="ลบดีลของ ${esc(l.name)}">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/></svg>ลบดีล
      </button></article>`).join('')}</section>`;
  }).join('')}</div>`;
}
function stockDays(day,now){
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||day>now||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return null;
  return (Date.parse(now)-Date.parse(day))/86400000;
}
function renderAging(){
  const now=today(),groups=['0–30 วัน','31–60 วัน','61–90 วัน','เกิน 90 วัน','ไม่ทราบวันที่'];
  const cars=data.cars.filter(c=>c.status!=='sold').map(c=>{
    const days=stockDays(c.receivedDay,now);
    return {...c,days,band:days===null?4:days<=30?0:days<=60?1:days<=90?2:3};
  }).sort((a,b)=>(b.days??-1)-(a.days??-1));
  const dated=cars.filter(c=>c.days!==null);
  const avg=dated.length?Math.round(dated.reduce((s,c)=>s+c.days,0)/dated.length)+' วัน':'—';
  const sum=list=>money(list.reduce((s,c)=>s+Number(c.price_thb||0),0));
  view.innerHTML=`<header class="heading"><div><h1>อายุสต็อก</h1><p class="muted">นับจากวันที่รถเข้า ตามเวลาไทย · เฉลี่ย ${avg} จาก ${dated.length} คันที่ทราบวันที่</p></div></header>
  <p class="muted" id="soldAverage"></p><div class="aging-bands">${['ทั้งหมด',...groups].map((name,i)=>{
    const list=i?cars.filter(c=>c.band===i-1):cars;
    return `<button class="panel" data-band="${i-1}" aria-pressed="${!i}">${name}<strong>${list.length} คัน</strong><small>${sum(list)}</small></button>`;
  }).join('')}</div><p class="muted">มูลค่าตามราคาตั้งขาย รวมรถจองแล้ว · เลือกช่วงเวลาเพื่อกรอง</p>
  <section class="panel"><input id="agingSearch" type="search" aria-label="ค้นหารถ" placeholder="ค้นหารหัสรถ ยี่ห้อ รุ่น"><div class="scroll" id="agingRows"></div></section>`;
  let band=-1,prices=[];
  const average=view.querySelector('#soldAverage');
  leadApi('aging-summary').then(result=>{
    if(!average.isConnected)return;
    prices=result.prices;
    average.textContent=result.sold.total?'ขายได้เฉลี่ยภายใน '+Math.round(result.sold.average)+' วัน จากรถที่ขายแล้ว '+result.sold.total+' คัน':'ยังไม่มีข้อมูลวันเข้าครบสำหรับคำนวณเวลาขาย';
    draw();
  }).catch(()=>average.textContent='โหลดเวลาขายและประวัติราคาไม่สำเร็จ');
  function priceCell(c){
    const history=prices.filter(p=>p.entity_id===c.stock_id);
    return money(c.price_thb)+(history.length?'<details><summary>ประวัติราคา</summary>'+history.map(p=>esc(new Date(p.at).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok'}))+' · '+esc(p.old)+' → '+esc(p.price)).join('<br>')+'</details>':'');
  }
  const field=view.querySelector('#agingSearch');
  function draw(){
    const rows=cars.filter(c=>(band<0||c.band===band)&&[c.stock_id,c.brand,c.model].join(' ').toLowerCase().includes(field.value.trim().toLowerCase()));
    view.querySelector('#agingRows').innerHTML=table(['รหัสรถ','รถ','สถานะ','วันที่เข้า','อายุสต็อก','ราคาขาย','ดีลที่พบ','คำแนะนำ'],rows.map(c=>[
      esc(c.stock_id),esc(c.brand+' '+c.model),esc(statuses[c.status]||''),c.days===null?'—':esc(c.receivedDay),c.days===null?'—':c.days+' วัน',priceCell(c),String(data.leads.filter(l=>l.car===c.stock_id).length),['ปกติ','ติดตาม','เร่งทำการตลาด','พิจารณาปรับราคา','ตรวจสอบวันที่เข้า'][c.band]
    ]));
  }
  field.oninput=draw;
  view.querySelectorAll('[data-band]').forEach(btn=>btn.onclick=()=>{
    band=Number(btn.dataset.band);
    view.querySelectorAll('[data-band]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    draw();
  });
  draw();
}
async function renderTrash(){
  view.innerHTML='<header class="heading"><h1>ถังขยะรถ</h1></header><section class="panel" id="trashList">กำลังโหลด…</section>';
  const box=view.querySelector('#trashList');
  const format=t=>new Date(t.replace(' ','T')+'Z').toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'});
  try{
    const {rows,days}=await leadApi('car-trash');
    box.innerHTML=`<p>เก็บรูป ${days} วันสำหรับรายการใหม่ เมื่อครบกำหนดจะกู้คืนไม่ได้และรูปจะถูกลบเมื่อรันงานเคลียร์รูป</p>
      ${storeOwnerAdmin?'<form class="toolbar"><label>ระยะเวลาเก็บ (วัน) <input type="number" min="1" max="365" required value="'+days+'"></label><button class="primary">บันทึก</button></form>':''}
      <div class="scroll">${table(['รถ','สาเหตุ','ผู้ดำเนินการ','วันที่นำออก','กำหนดลบรูป (ไทย)','จัดการ'],rows.map((r,i)=>{
        const sold=r.price!=null;
        const soon=Date.parse(r.deadline.replace(' ','T')+'Z')-Date.now()<=3*86400000;
        return [esc(r.stock+' · '+r.brand+' '+r.model),sold?'ขายแล้ว '+money(r.price):'นำออกจากคลัง',esc(r.actor||r.action_by||'—'),format(r.archived_at),
        r.photos_purged?'ลบรูปแล้ว':format(r.deadline)+(soon&&r.recoverable?' · ใกล้หมดเวลา':''),
        !r.recoverable?'กู้คืนไม่ได้':sold&&!storeOwnerAdmin?'เฉพาะเจ้าของร้าน':`<button class="quiet" data-restore-car="${i}">${sold?'ยกเลิกการขาย':'กู้คืนรถ'}</button>`];
      }))}</div>`;
    const settings=box.querySelector('form');
    if(settings)settings.onsubmit=async e=>{
      e.preventDefault();
      try{await leadApi('car-trash',{days:Number(settings.querySelector('input').value)});if(page==='trash')renderTrash();}
      catch{alert('บันทึกระยะเวลาไม่สำเร็จ');}
    };
    box.querySelectorAll('[data-restore-car]').forEach(button=>button.onclick=async()=>{
      const r=rows[button.dataset.restoreCar],undoSale=r.price!=null;
      if(!confirm((undoSale?'ยกเลิกยอดขาย '+money(r.price)+' และล้างรายการส่งมอบกับการจองเดิม?\n':'')+'คืนรถ '+r.stock+' เป็นรถพร้อมขายและแสดงในหน้าลูกค้าอีกครั้ง?'))return;
      button.disabled=true;
      try{
        await leadApi('car-restore',{id:r.stock,revision:r.revision,undoSale});
        await Promise.all([loadLeads(),getCars().then(list=>data.cars=list)]);
        render();
      }catch{alert('กรุณารีเฟรชเพื่อตรวจสอบสถานะรถและระยะเวลากู้คืน');button.disabled=false;}
    });
  }catch{box.textContent='โหลดถังขยะไม่สำเร็จ กรุณารีเฟรช';}
}

function render() {
  document.querySelector('#crumb').textContent = pages[page];
  nav.innerHTML = Object.entries(pages).map(([id,label]) => `<button data-page="${id}" class="${page === id ? 'active' : ''}" ${page === id ? 'aria-current="page"' : ''}>${['aging','trash'].includes(id)?icon(id):''}${label}</button>`).join('');
  if(page==='aging')return renderAging();
  if(page==='trash')return renderTrash();
  if (page === 'team') { renderTeam(); return; }
  if (page === 'inbox') { renderInbox(); return; }
  if (page === 'cleanup') { renderCleanup(); return; }
  if (page === 'audit') { renderAudit(); return; }
  if (page === 'analytics') { renderAnalytics(); return; }
  if (page === 'settings') { renderStoreSettings(); return; }
  const list = ['crm','inventory'].includes(page);
  view.innerHTML = `<header class="heading"><div><h1>${pages[page]}</h1><p class="muted">${labels[page]}</p></div>${page === 'dashboard' ? '' : `<div class="heading-actions">${page==='inventory'&&currentStoreId?`<a class="public-inventory-action" href="/s/${encodeURIComponent(currentStoreId)}/inventory" target="_blank" rel="noopener"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 3h7v7m0-7-10 10"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg><span>เปิดหน้ารวมรถสำหรับลูกค้า</span></a>`:''}<button class="primary" data-add>${page === 'inventory' ? 'เพิ่มรถ' : 'เพิ่มลูกค้า'}</button></div>`}</header>` +
    (list ? `<div class="toolbar${page==='inventory'?' inventory-toolbar':''}"><input type="search" id="search" aria-label="${page === 'inventory'?'ค้นหารุ่นรถ':'ค้นหา'}" placeholder="${page === 'inventory' ? 'ค้นหารหัสรถ ยี่ห้อ รุ่น…' : 'ค้นหาชื่อ เบอร์โทร รถ…'}" value="${esc(search)}">${page==='inventory'?`<select id="colorSearch" aria-label="ค้นหาสีรถ">${options({'':'ทุกสี',...vehicleColorOptions},colorSearch)}</select>`:''}<select id="filter" aria-label="กรองสถานะ">${options(page==='inventory'?{'':'รถในคลัง',available:'พร้อมขาย',reserved:'จองแล้ว',sold:'รถขายแล้ว'}:{'':'ทุกสถานะ',...customerStages},filter)}</select>${page==='inventory'?`<select id="priceSort" aria-label="เรียงตามราคา">${options({'':'ไม่เรียงราคา','low-to-high':'ถูกไปแพง','high-to-low':'แพงไปถูก'},priceSort)}</select>`:''}${page==='crm'?select('นัดติดตาม','followupFilter',{all:'ทุกนัด',today:'นัดวันนี้',overdue:'เกินนัด'},followupFilter)+exportControls()+'<button class="quiet" data-export-customers>ส่งออกรายชื่อ (CSV)</button>':''}</div><div id="results" class="${page === 'inventory' ? 'catalogue' : 'panel scroll'}">${records(page === 'inventory')}</div>` : page === 'dashboard' ? dashboard()+taskList(data.leads,data.cars,memberName)+'<section class="panel stats" id="stats"></section>'+bookingAlerts() : pipeline());
  if(page==='dashboard'){
    const banner=view.querySelector('.heading');
    banner.classList.add('work-hero');
    banner.innerHTML=`<div><h1>ภาพรวมการขาย</h1>
      <p>${new Intl.DateTimeFormat('th-TH',{dateStyle:'full',timeZone:'Asia/Bangkok'}).format(new Date())}</p>
      ${currentStoreId?`<a class="hero-link" href="/s/${encodeURIComponent(currentStoreId)}/inventory" target="_blank" rel="noopener">${icon('store')}เปิดหน้าร้าน</a>`:''}</div>`;
    drawStats(document.querySelector('#stats'));
    const notice=document.createElement('div');
    view.querySelector('header').after(notice);
    const now=today(),old=data.cars.filter(c=>c.status!=='sold'&&stockDays(c.receivedDay,now)>90);
    if(old.length)notice.innerHTML='<p><a href="#aging">รถค้างเกิน 90 วัน '+old.length+' คัน · ตรวจอายุสต็อก</a></p>';
    leadApi('car-trash').then(({rows})=>{
      const near=rows.filter(r=>r.recoverable&&Date.parse(r.deadline.replace(' ','T')+'Z')-Date.now()<=259200000);
      if(near.length)notice.insertAdjacentHTML('beforeend','<p><a href="#trash">รถ '+near.length+' คันจะหมดเวลากู้คืนภายใน 3 วัน · เปิดถังขยะ</a></p>');
    }).catch(()=>{});
  }
}
function bannerSettings(){
  return `<section class="panel banner-settings" aria-labelledby="bannerTitle">
    <div class="banner-heading">
      <div><h2 id="bannerTitle">แบนเนอร์หน้าร้าน</h2>
      <p class="muted">รูปพื้นหลังของช่องค้นหาในหน้ารวมรถสำหรับลูกค้า ใช้ทั้งธีมสว่างและมืด</p></div>
      <a href="/s/${encodeURIComponent(currentStoreId)}/inventory" target="_blank" rel="noopener">ดูหน้าร้าน</a>
    </div>
    <div class="banner-previews">
      ${['คอมพิวเตอร์','มือถือ'].map((label,index)=>`<figure>
        <div class="banner-sample ${index?'phone':'wide'}" aria-hidden="true">
          <img alt=""><b>ค้นหารถที่ใช่</b>
          <span>ค้นหายี่ห้อ รุ่น หรือรหัสรถ ${icon('search')}</span>
        </div><figcaption>${label}</figcaption></figure>`).join('')}
    </div>
    <p id="bannerHint" class="muted">แนะนำภาพแนวนอน 1800 × 600 พิกเซล วางจุดเด่นไว้ทางขวาเพื่อให้เห็นบนมือถือ · JPG, PNG หรือ WebP ไม่เกิน 4 MB</p>
    <div class="banner-controls">
      <label class="quiet banner-picker">${icon('inventory')} เลือกรูปใหม่<input type="file" id="bannerFile" accept="image/jpeg,image/png,image/webp" aria-describedby="bannerHint"></label>
      <button type="button" class="primary" id="saveBanner" disabled>บันทึกแบนเนอร์</button>
      <button type="button" class="quiet" id="cancelBanner" hidden>ยกเลิก</button>
      <button type="button" class="quiet" id="resetBanner">ใช้รูปเริ่มต้น</button>
    </div>
    <p role="status" id="bannerStatus"></p>
  </section>`;
}

function bindBannerSettings(){
  const panel=view.querySelector('.banner-settings');
  const input=panel.querySelector('#bannerFile'),save=panel.querySelector('#saveBanner');
  const reset=panel.querySelector('#resetBanner'),cancel=panel.querySelector('#cancelBanner');
  const status=panel.querySelector('#bannerStatus');
  let current=storeProfile.bannerUrl||'',pending=null;
  function preview(url){
    panel.querySelectorAll('.banner-sample img').forEach(image=>{
      image.onerror=()=>{image.onerror=null;image.src='/showroom.webp';};
      image.src=url||'/showroom.webp';
    });
  }
  function controls(busy=false){
    input.disabled=busy;
    save.disabled=busy||!pending;
    cancel.hidden=!pending;
    cancel.disabled=busy;
    reset.hidden=!current||!!pending;
    reset.disabled=busy;
  }
  function showSaved(message){
    pending=null;
    input.value='';
    preview(current);
    controls();
    status.textContent=message;
  }
  showSaved(current?'กำลังใช้รูปของร้าน':'กำลังใช้รูปเริ่มต้น');
  cancel.onclick=()=>showSaved('ยกเลิกการเปลี่ยนรูปแล้ว');
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>4*1024*1024){
      showSaved('กรุณาเลือกภาพ JPG, PNG หรือ WebP ไม่เกิน 4 MB');
      return;
    }
    controls(true);
    status.textContent='กำลังตรวจสอบรูป…';
    try{
      const reader=new FileReader();
      const url=await new Promise((resolve,reject)=>{
        reader.onload=()=>resolve(reader.result);
        reader.onerror=reject;
        reader.readAsDataURL(file);
      });
      const image=new Image();
      image.src=url;
      await image.decode();
      pending=file;
      preview(url);
      status.textContent=`ตัวอย่าง ${file.name} · รูปจะเปลี่ยนเมื่อกด “บันทึกแบนเนอร์”`;
    }catch{showSaved('เปิดรูปไม่ได้ กรุณาเลือกไฟล์ภาพใหม่');}
    finally{controls();}
  };
  async function persist(remove){
    if(!remove&&!pending)return;
    if(remove&&!confirm('กลับไปใช้แบนเนอร์เริ่มต้นของ MotoFlow ในหน้าร้านนี้หรือไม่?'))return;
    const data=new FormData();
    data.set('storeId',currentStoreId);
    data.set('previous',current);
    if(remove)data.set('action','reset');
    else data.set('banner',pending);
    controls(true);
    status.textContent='กำลังบันทึก…';
    try{
      const response=await fetch('/api/store-banner',{method:'POST',body:data});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'บันทึกแบนเนอร์ไม่สำเร็จ');
      storeProfile.bannerUrl=current=result.bannerUrl;
      showSaved(remove?'กลับไปใช้รูปเริ่มต้นแล้ว':'บันทึกแบนเนอร์หน้าร้านแล้ว');
    }catch(error){status.textContent=error.message||'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';}
    finally{controls();}
  }
  save.onclick=()=>persist(false);
  reset.onclick=()=>persist(true);
}


async function renderStoreSettings(){
  try{const response=await fetch('/api/store-settings');if(response.ok){const settings=await response.json();storeProfile={...storeProfile,...settings};}}catch{}
  const logoField=(theme,title,url,previewClass)=>`<section class="theme-logo-card ${previewClass}" data-logo-card="${theme}"><div class="theme-logo-heading"><div><h2>โลโก้ ${title}</h2><p class="muted">ใช้กับธีม ${title} เท่านั้น</p></div><button type="button" class="quiet danger" data-delete-logo="${theme}">ลบโลโก้</button></div><label>ลิงก์โลโก้ (HTTPS)<input name="logo${title}Url" type="text" maxlength="2000" placeholder="https://…" value="${esc(url)}"></label><label>เลือกไฟล์เพื่ออัปโหลดทันที<input name="logo${title}File" type="file" accept="image/png,image/jpeg,image/webp"></label><p class="logo-upload-status" data-upload-status="${theme}" role="status">PNG, JPG หรือ WebP · ไม่เกิน 4 MB</p><div class="theme-logo-preview" data-logo-preview="${theme}">${url?`<img src="${esc(url)}" alt="ตัวอย่างโลโก้ธีม ${title}">`:'<span>ยังไม่ได้ตั้งโลโก้ · ใช้รูปแบบเริ่มต้น</span>'}</div></section>`;
  view.innerHTML=`<header class="heading"><div><h1>ตั้งค่าร้าน</h1><p class="muted">แบนเนอร์ ข้อมูลติดต่อ โลโก้ร้าน และการแจ้งเตือนบนมือถือ</p></div></header>${bannerSettings()}<section class="panel"><form id="storeSettings" class="store-settings-form"><label class="store-header-field">ข้อความส่วนหัว<input name="headerText" maxlength="60" placeholder="ชื่อร้าน หรือข้อความส่วนหัว" value="${esc(storeProfile.headerText)}"></label><label class="store-header-field">เบอร์มือถือของร้าน<input name="mobilePhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="0812345678" value="${esc(storeProfile.mobilePhone||'')}"><small class="muted">เบอร์ติดต่อร้าน · เปิดรับแจ้งเตือนบนมือถือได้ในส่วนด้านล่าง</small></label><label class="store-header-field">ลิงก์ LINE<input name="lineUrl" type="url" maxlength="2000" placeholder="https://lin.ee/…" value="${esc(storeProfile.lineUrl||'')}"><small class="muted">ใช้ลิงก์ https://lin.ee/… หรือ https://line.me/… · เว้นว่างเพื่อซ่อนปุ่ม LINE ในรายละเอียดรถ</small></label><div class="theme-logo-grid">${logoField('light','Light',storeProfile.logoLightUrl,'light-preview')}${logoField('dark','Dark',storeProfile.logoDarkUrl,'dark-preview')}</div><p class="muted">ไฟล์ JPG, PNG หรือ WebP ขนาดไม่เกิน 4 MB ต่อภาพ · ชื่อร้าน: ${esc(storeProfile.storeName||'')}</p><button class="primary" type="submit">บันทึกการตั้งค่า</button><p id="settingsMessage" role="status"></p></form></section>${storeOwnerAdmin?'<section class="panel backup-settings"><h2>สำรองข้อมูลร้าน</h2><p>ดาวน์โหลด ZIP ที่รวมข้อมูลรถ ลูกค้า ดีล ประวัติ รูป/เอกสาร และซอร์สโค้ดของเว็บชุดนี้ เมื่อจำเป็นต้องกู้คืน ให้นำไฟล์นี้ส่งกลับมาให้ผู้ดูแลระบบ</p><p class="muted">ไฟล์มีข้อมูลลูกค้าและข้อมูลภายในร้าน ให้เก็บไว้ในที่ส่วนตัวและสำรองเป็นระยะ</p><div class="backup-actions"><button type="button" class="primary" id="downloadBackup">ดาวน์โหลดไฟล์สำรอง</button><span id="backupStatus" role="status"></span></div></section>':''}<section class="panel notification-settings" id="notificationSettings"></section>`;
  bindBannerSettings();
  mountNotifications(view.querySelector('#notificationSettings'),currentStoreId);
  const backupButton=view.querySelector('#downloadBackup');
  if(backupButton)backupButton.onclick=async()=>{
    const status=view.querySelector('#backupStatus');backupButton.disabled=true;status.textContent='กำลังรวบรวมข้อมูลร้าน… อย่าปิดหน้านี้';
    try{const result=await downloadStoreBackup({storeName:storeProfile.storeName,onProgress:({complete,total})=>{status.textContent=`กำลังดาวน์โหลดไฟล์ ${complete}/${total}… อย่าปิดหน้านี้`;}});status.textContent=`สำรองเสร็จแล้ว · ${result.files} ไฟล์ · ${(result.bytes/1024/1024).toFixed(1)} MB`;}
    catch(error){status.textContent=error.message||'สำรองข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง';}
    finally{backupButton.disabled=false;}
  };
  const form=view.querySelector('#storeSettings');
  const preview=(theme,url)=>{const target=form.querySelector(`[data-logo-preview="${theme}"]`);target.innerHTML=url?`<img src="${esc(url)}" alt="ตัวอย่างโลโก้ธีม ${theme==='light'?'Light':'Dark'}">`:'<span>ยังไม่ได้ตั้งโลโก้ · ใช้รูปแบบเริ่มต้น</span>';};
  for(const theme of ['light','dark']){
    const name=theme==='light'?'Light':'Dark',urlField=form.elements[`logo${name}Url`],fileField=form.elements[`logo${name}File`];
    urlField.oninput=()=>preview(theme,urlField.value.trim());
    fileField.onchange=async()=>{const file=fileField.files[0];if(!file)return;const status=form.querySelector(`[data-upload-status="${theme}"]`);preview(theme,URL.createObjectURL(file));status.textContent=`กำลังอัปโหลดโลโก้ ${name}…`;fileField.disabled=true;try{const upload=new FormData();upload.append('theme',theme);upload.append('logo',file);const response=await fetch('/api/store-logo',{method:'POST',body:upload});const result=await response.json();if(!response.ok)throw Error(result.error||`อัปโหลดโลโก้ ${name} ไม่สำเร็จ`);urlField.value=result.logoUrl;storeProfile[theme==='light'?'logoLightUrl':'logoDarkUrl']=result.logoUrl;applyStoreBranding();preview(theme,result.logoUrl);status.textContent=`อัปโหลดโลโก้ ${name} แล้ว`;}catch(error){status.textContent=error.message;fileField.value='';preview(theme,urlField.value.trim());}finally{fileField.disabled=false;}};
    form.querySelector(`[data-delete-logo="${theme}"]`).onclick=async event=>{const button=event.currentTarget;button.disabled=true;const message=form.querySelector('#settingsMessage');try{const response=await fetch('/api/store-logo-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({theme})});const result=await response.json();if(!response.ok)throw Error(result.error||'ลบโลโก้ไม่สำเร็จ');storeProfile[theme==='light'?'logoLightUrl':'logoDarkUrl']='';applyStoreBranding();await renderStoreSettings();view.querySelector('#settingsMessage').textContent=`ลบโลโก้ ${name} แล้ว`; }catch(error){message.textContent=error.message;button.disabled=false;}};
  }
  form.onsubmit=async event=>{event.preventDefault();const button=form.querySelector('[type="submit"]');button.disabled=true;const message=form.querySelector('#settingsMessage');try{const response=await fetch('/api/store-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({headerText:form.elements.headerText.value,mobilePhone:form.elements.mobilePhone.value,lineUrl:form.elements.lineUrl.value.trim(),logoLightUrl:form.elements.logoLightUrl.value.trim(),logoDarkUrl:form.elements.logoDarkUrl.value.trim()})});const result=await response.json();if(!response.ok)throw Error(result.error||'บันทึกไม่สำเร็จ');storeProfile.lineUrl=result.lineUrl;storeProfile.headerText=result.headerText;storeProfile.logoLightUrl=result.logoLightUrl;storeProfile.logoDarkUrl=result.logoDarkUrl;applyStoreBranding();await renderStoreSettings();view.querySelector('#settingsMessage').textContent='บันทึกการตั้งค่าแล้ว';}catch(error){message.textContent=error.message;}finally{button.disabled=false;}};
}
function applyStoreBranding(){
  if(storeProfile.storeName)document.title=storeProfile.storeName+' | ระบบจัดการงานขายรถมือสอง';
  const theme=document.documentElement.dataset.theme==='dark'?'dark':'light',url=theme==='dark'?storeProfile.logoDarkUrl:storeProfile.logoLightUrl;
  const label=storeProfile.headerText||storeProfile.storeName;
  document.querySelectorAll('.brand').forEach(brand=>{
    brand.classList.toggle('platform-brand',!label && !storeProfile.logoLightUrl && !storeProfile.logoDarkUrl);
    const name=brand.querySelector('.brand-name');
    if(name)name.textContent=label||'MotoFlow';
    let logo=brand.querySelector('.tenant-logo');if(url){if(!logo){logo=document.createElement('img');logo.className='tenant-logo';logo.alt='';brand.querySelector('.brand-mark')?.replaceWith(logo);if(!brand.querySelector('.brand-mark')&&!brand.querySelector('.tenant-logo'))brand.prepend(logo);}logo.src=url;}else if(logo){const mark=document.createElement('span');mark.className='brand-mark';mark.setAttribute('aria-hidden','true');logo.replaceWith(mark);}});const workspaceFooter=document.querySelector('aside footer');if(workspaceFooter?.firstChild)workspaceFooter.firstChild.textContent=(storeProfile.storeName||'MotoFlow')+' Workspace';
}
document.addEventListener('card-themechange',applyStoreBranding);
function renderAnalytics(){
  view.innerHTML=`<header class="heading"><div><h1>สถิติรวม</h1><p class="muted">${labels.analytics}</p></div><div class="analytics-controls"><label for="analyticsRange">ช่วงเวลา</label><select id="analyticsRange">${Object.entries(analyticsRanges).map(([id,label])=>`<option value="${id}" ${id==='12m'?'selected':''}>${label}</option>`).join('')}</select><button class="quiet" id="refreshAnalytics">รีเฟรช</button></div></header><div id="analyticsContent" aria-live="polite"></div>`;
  const range=view.querySelector('#analyticsRange'),content=view.querySelector('#analyticsContent');
  range.onchange=()=>drawAnalytics(content,range.value);
  view.querySelector('#refreshAnalytics').onclick=()=>drawAnalytics(content,range.value);
  drawAnalytics(content,range.value);
}
const auditEntityLabels={lead:'ลูกค้า',car:'รถ',sale:'การขาย',team:'ทีมเซลส์'};
const auditActionLabels={deal_deleted:'ลบดีล',created:'สร้าง',updated:'แก้ไข',reserved:'จอง',closed:'ปิดการขาย',sold:'ขาย'};
function auditValues(raw){
  if(!raw)return '—';
  try{return Object.entries(JSON.parse(raw)).map(([key,value])=>`${esc(key)}: ${esc(value)}`).join(' · ')||'—';}catch{return '—';}
}
function auditRows(){
  const query=(document.querySelector('#auditSearch')?.value||'').trim().toLowerCase();
  const type=document.querySelector('#auditType')?.value||'';
  const logs=(data.audit||[]).filter(row=>(!type||row.entity_type===type)&&(!query||[row.actor_name,row.summary,row.entity_id,row.entity_type].join(' ').toLowerCase().includes(query)));
  return table(['เวลา','ผู้ดำเนินการ','รายการ','ก่อนเปลี่ยน','หลังเปลี่ยน'],logs.map(row=>{
    const date=new Date(row.at);
    const at=Number.isNaN(date.valueOf())?'—':date.toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
    const entity=`${auditEntityLabels[row.entity_type]||row.entity_type} · ${row.entity_id}`;
    return [esc(at),esc(row.actor_name),`<b>${esc(auditActionLabels[row.action]||row.action)}</b><br>${esc(row.summary)}<br><small>${esc(entity)}</small>`,auditValues(row.before_json),auditValues(row.after_json)];
  }));
}
function renderCleanup(){
  view.innerHTML=`<header class="heading"><h1>ประวัติเคลียร์รูป</h1><button class="quiet" id="reloadCleanup">รีเฟรช</button></header>
    <section class="panel"><h2>ประวัติจริงของร้าน</h2><p class="muted">แสดง 200 รายการล่าสุด</p><div class="scroll" id="cleanupResults" aria-live="polite">กำลังโหลด…</div></section>
    <details class="panel tasks"><summary>ดูตัวอย่างย้อนหลัง 10 สัปดาห์</summary><p class="muted">ข้อมูลจำลอง · สัปดาห์ละ 1 รายการ</p><div class="scroll" id="cleanupExamples"></div></details>`;
  const results=view.querySelector('#cleanupResults');
  const headers=['วันและเวลา (ไทย)','รหัสรถ','รุ่นรถ','ไฟล์ที่ลบ','ผลการเคลียร์'];
  const formatter=new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'});
  const rows=items=>items.map(item=>[
    esc(formatter.format(new Date(item.at))),esc(item.stock),esc(item.model),item.files==null?'—':esc(item.files),
    item.done?(item.failed?'เสร็จแล้วหลังลองใหม่':'เสร็จแล้ว'):item.failed?'ลบไม่สำเร็จ · รอลองใหม่':'รอดำเนินการ'
  ]);
  const models=['Honda City','Toyota Yaris','Mazda 2','Honda Civic','Toyota Fortuner'];
  const counts=[8,12,0,5,9,14,6,10,4,7];
  const localDay=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const latest=Math.min(Date.now(),Date.parse(localDay+'T03:00:00+07:00'));
  const examples=counts.map((files,i)=>({at:latest-i*7*86400000,stock:'DEMO-'+String(10-i).padStart(3,'0'),model:models[i%models.length],files,done:true}));
  view.querySelector('#cleanupExamples').innerHTML=table(headers,rows(examples));
  async function refresh(){
    const button=view.querySelector('#reloadCleanup');
    button.disabled=true;
    try{
      const logs=await leadApi('photo-cleanup-log');
      results.innerHTML=logs.length?table(headers,rows(logs.map(item=>({...item,at:item.at.replace(' ','T')+'Z',model:[item.brand,item.model].filter(Boolean).join(' ')})))):'<p class="muted">ยังไม่มีรายการเคลียร์รูปของร้าน</p>';
    }catch{results.textContent='โหลดประวัติไม่สำเร็จ กรุณากดรีเฟรชอีกครั้ง';}
    finally{button.disabled=false;}
  }
  view.querySelector('#reloadCleanup').onclick=refresh;
  refresh();
}
function renderAudit(){
  view.innerHTML=`<header class="heading"><div><h1>Audit Log</h1><p class="muted">ประวัติการเปลี่ยนแปลงข้อมูลล่าสุด · ${data.audit?.length||0} รายการ</p></div><button class="quiet" id="reloadAudit">รีเฟรช</button></header><div class="toolbar audit-toolbar"><input type="search" id="auditSearch" placeholder="ค้นหาผู้ทำ รายการ หรือรหัสรถ / ลูกค้า"><select id="auditType"><option value="">ทุกประเภท</option><option value="lead">ลูกค้า</option><option value="car">รถ</option><option value="sale">การขาย</option><option value="team">ทีมเซลส์</option></select></div><section class="panel scroll audit-results" id="auditResults">${auditRows()}</section>`;
  view.querySelector('#reloadAudit').onclick=async()=>{try{data.audit=await leadApi('audit');render();}catch{view.querySelector('#auditResults').textContent='โหลดประวัติไม่สำเร็จ กรุณาลองอีกครั้ง';}};
  view.querySelector('#auditSearch').oninput=()=>{view.querySelector('#auditResults').innerHTML=auditRows();};
  view.querySelector('#auditType').onchange=()=>{view.querySelector('#auditResults').innerHTML=auditRows();};
}
const input = (label,name,value='',type='text',attrs='') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const select = (label,name,values,value) => `<label>${label}<select name="${name}">${options(values,value)}</select></label>`;
function drawCarPhotoPreviews(){
  const preview=form.querySelector('#carPhotoPreviews');
  const count=form.querySelector('#carPhotoCount');
  if(!preview||!count)return;
  preview.innerHTML=carPhotos.map((photo,index)=>`<figure data-photo-index="${index}"><button type="button" class="photo-drag-handle" aria-label="ลากเพื่อจัดลำดับรูปที่ ${index+1}" title="ลากเพื่อจัดลำดับ">⠿</button><img draggable="false" tabindex="0" src="${esc(photo.preview)}" alt="รูปที่ ${index+1} ใช้ปุ่มลูกศรซ้ายขวาเพื่อย้ายรูป"><button type="button" class="photo-remove" data-remove-photo="${index}" aria-label="ลบรูปที่ ${index+1}">×</button><figcaption>${index===0?'รูปปก':index+1}${photo.file?' · รอบันทึก':''}</figcaption></figure>`).join('');
  count.textContent=`${carPhotos.length} / 20 รูป`;
}
function moveCarPhoto(from,to){
  if(from===to || to<0 || to>=carPhotos.length)return;
  const [photo]=carPhotos.splice(from,1);
  carPhotos.splice(to,0,photo);
  drawCarPhotoPreviews();
}
function bindPhotoSorting(grid){
  let drag=null;
  function targetAt(event){
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-photo-index]');
    return grid.contains(target)?target:null;
  }
  function finish(event){
    if(!drag || event.pointerId!==drag.id)return;
    const target=event.type==='pointerup'?targetAt(event):null;
    const from=drag.from;
    drag=null;
    grid.querySelector('.sort-source')?.classList.remove('sort-source');
    grid.querySelector('.sort-target')?.classList.remove('sort-target');
    if(target)moveCarPhoto(from,Number(target.dataset.photoIndex));
  }
  grid.onpointerdown=event=>{
    const handle=event.target.closest('.photo-drag-handle');
    if(event.button!==0 || drag || !handle)return;
    const tile=handle.closest('figure');
    drag={id:event.pointerId,from:Number(tile.dataset.photoIndex)};
    grid.setPointerCapture(event.pointerId);
    tile.classList.add('sort-source');
  };
  grid.onpointermove=event=>{
    if(!drag || event.pointerId!==drag.id)return;
    grid.querySelector('.sort-target')?.classList.remove('sort-target');
    targetAt(event)?.classList.add('sort-target');
  };
  grid.onpointerup=grid.onpointercancel=grid.onlostpointercapture=finish;
  grid.onkeydown=event=>{
    if(!event.target.matches('img') || !['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    const from=Number(event.target.closest('figure').dataset.photoIndex);
    const to=from+(event.key==='ArrowRight'?1:-1);
    moveCarPhoto(from,to);
    grid.querySelector(`[data-photo-index="${to}"] img`)?.focus();
  };
}
function releaseCarPhotos(){
  carPhotos.filter(photo=>photo.file).forEach(photo=>URL.revokeObjectURL(photo.preview));
  carPhotos=[];
}
function releaseStaffCarPhotos(){
  staffCarPhotos.filter(photo=>photo.file).forEach(photo=>URL.revokeObjectURL(photo.preview));
  staffCarPhotos=[];
}
function drawStaffCarPhotoPreviews(){
  const grid=form.querySelector('#staffCarPhotoPreviews');
  if(!grid)return;
  grid.innerHTML=staffCarPhotos.map((photo,index)=>`<figure><img src="${esc(photo.preview)}" alt="รูปภายในร้าน ${index+1}"><figcaption>${photo.file?'รอบันทึก':'บันทึกแล้ว'}</figcaption></figure>`).join('');
  const count=form.querySelector('#staffCarPhotoCount');
  if(count)count.textContent=`${staffCarPhotos.length} / 20 รูป`;
}
function addStaffCarPhotoFiles(list){
  const files=Array.from(list||[]),allowed=files.filter(file=>['image/jpeg','image/png','image/webp'].includes(file.type));
  if(allowed.length<files.length)alert('กรุณาเลือกไฟล์ JPG, PNG หรือ WebP');
  const slots=Math.max(0,20-staffCarPhotos.length);
  if(allowed.length>slots)alert(`เพิ่มได้อีก ${slots} รูป (สูงสุด 20 รูปต่อคัน)`);
  staffCarPhotos.push(...allowed.slice(0,slots).map(file=>({file,preview:URL.createObjectURL(file)})));
  drawStaffCarPhotoPreviews();
}
function addCarPhotoFiles(list){
  const files=Array.from(list||[]);
  const invalid=files.filter(file=>!file.type.startsWith('image/'));
  if(invalid.length)alert('กรุณาเลือกไฟล์รูปภาพ');
  const allowed=files.filter(file=>file.type.startsWith('image/'));
  const slots=Math.max(0,20-carPhotos.length);
  if(allowed.length>slots)alert(`เพิ่มได้อีก ${slots} รูป (สูงสุด 20 รูปต่อคัน)`);
  carPhotos.push(...allowed.slice(0,slots).map(file=>({file,preview:URL.createObjectURL(file)})));
  drawCarPhotoPreviews();
}
async function compressCarPhoto(file){
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d');
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close?.();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
  if(!blob)throw Error('แปลงไฟล์ภาพไม่สำเร็จ');
  return blob;
}
async function uploadCarPhotos(stockId,revision){
  const payload=new FormData();
  payload.append('stock_id',stockId);
  payload.append('revision',String(revision));
  payload.append('layout',JSON.stringify(carPhotos.map(photo=>photo.file?null:photo.preview)));
  for(const photo of carPhotos.filter(photo=>photo.file)){
    const blob=await compressCarPhoto(photo.file);
    const name=photo.file.name.replace(/\.[^.]+$/,'')+'.jpg';
    payload.append('photos',blob,name);
  }
  const response=await fetch('/api/car-photos',{method:'POST',body:payload});
  if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'อัปโหลดภาพไม่สำเร็จ กรุณาลองใหม่');}
  const result=await response.json();
  releaseCarPhotos();
  carPhotos=result.photos.map(preview=>({preview}));
  return result;
}
async function uploadStaffCarPhotos(stockId,revision){
  const pending=staffCarPhotos.filter(photo=>photo.file);
  if(!pending.length)return null;
  const payload=new FormData();
  payload.append('stock_id',stockId);payload.append('revision',String(revision));payload.append('collection','staffPhotos');
  for(const photo of pending){
    const blob=await compressCarPhoto(photo.file),name=photo.file.name.replace(/\.[^.]+$/,'')+'.jpg';
    payload.append('photos',blob,name);
  }
  const response=await fetch('/api/car-photos',{method:'POST',body:payload});
  if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'อัปโหลดรูปภายในร้านไม่สำเร็จ กรุณาลองใหม่');}
  const result=await response.json();
  releaseStaffCarPhotos();staffCarPhotos=result.photos.map(preview=>({preview}));drawStaffCarPhotoPreviews();
  return result;
}
function statusButtons(selected = 'available') {
  return `<fieldset class="status-field"><legend>สถานะ</legend>
    <div class="status-options">${Object.entries(statuses).map(([value, label]) => `
      <label class="status-choice ${value}">
        <input type="radio" name="status" value="${value}" ${value === selected ? 'checked' : ''} required>
        <span>${label}</span>
      </label>`).join('')}</div>
  </fieldset>`;
}
function openEditor(id) {
  const inventory = page === 'inventory';
  const record = inventory ? carBy(id) : data.contacts.find(l => l.id === id);
  const r = record || {};
  editor.classList.toggle('customer-editor', !inventory);
  editing = {inventory, record};
  releaseCarPhotos();
  releaseStaffCarPhotos();
  carPhotos=(r.photos?.length?r.photos:(r.image_url?[r.image_url]:[])).map(preview=>({preview}));
  staffCarPhotos=(Array.isArray(r.staffPhotos)?r.staffPhotos:[]).map(preview=>({preview}));
  const channels=['LINE','Facebook','TikTok'];
  const channelSelection=channels.includes(r.channel)?r.channel:(r.channel?'other':'');
  const channelField=`<label>ช่องทางติดต่อ<select id="leadChannel" name="channel"><option value="" ${channelSelection===''?'selected':''}>เลือกช่องทาง</option>${channels.map(channel=>`<option value="${channel}" ${channelSelection===channel?'selected':''}>${channel}</option>`).join('')}<option value="other" ${channelSelection==='other'?'selected':''}>อื่นๆ</option></select></label><label id="otherChannelWrap" ${channelSelection==='other'?'':'hidden'}>ระบุช่องทาง<input id="otherChannel" maxlength="100" value="${channelSelection==='other'?esc(r.channel):''}" placeholder="เช่น โทรศัพท์ หรือหน้าร้าน"></label>`;
  const photoField=inventory?`<section class="car-photos-field"><div class="car-photos-heading"><strong>รูปภาพรถ</strong><small>ลากรูปย่อเพื่อเรียงลำดับ · รูปแรกเป็นรูปปก</small></div><div class="car-photo-drop" id="carPhotoDrop"><input id="carPhotoInput" type="file" accept="image/*" multiple hidden><span class="photo-upload-icon" aria-hidden="true">＋</span><strong>วางรูปภาพที่นี่</strong><small>รองรับภาพจากมือถือและไฟล์รูปทั่วไป</small><button type="button" class="quiet" id="chooseCarPhotos">เลือกภาพ</button><b id="carPhotoCount">0 / 20 รูป</b></div><div class="car-photo-previews" id="carPhotoPreviews"></div></section>`:'';
  const staffPhotoField=inventory?`<section class="car-photos-field car-staff-photos-field"><div class="car-photos-heading"><strong>รูปภาพภายในร้าน (เฉพาะเจ้าหน้าที่)</strong><small>ไม่แสดงในหน้าลูกค้าหรือลิงก์แชร์</small></div><label>เพิ่มรูปภายในร้าน<input id="staffCarPhotoInput" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><b id="staffCarPhotoCount">${staffCarPhotos.length} / 20 รูป</b><div class="car-photo-previews" id="staffCarPhotoPreviews"></div></section>`:'';

  const fields = inventory
    ? carFormFields({car:r,mode:record?'edit':'add',nextStockId:nextStockId(),today:today(),colors:{'':'เลือกสี',...(r.color&&!Object.hasOwn(vehicleColorOptions,r.color)?{[r.color]:r.color}:{}),...vehicleColorOptions},benefitOptions:carBenefitOptions,input,select,publicPhotos:photoField,staffPhotos:staffPhotoField}) + statusButtons(r.status)
    : r.deletedDeal
    ? input('ชื่อลูกค้า','name',r.name,'text','required') + input('เบอร์โทร','phone',r.phone,'tel') +
      `<label>บันทึก<textarea name="note">${esc(r.note)}</textarea></label><p class="muted">ลบดีลแล้ว · ขั้นตอนเดิม ${esc(stages[r.deletedDeal.stage]||'—')}<br>${esc(dealVehicle(r))}</p>`
    : input('ชื่อลูกค้า','name',r.name,'text','required') + input('เบอร์โทร','phone',r.phone,'tel') + channelField + select('รถที่สนใจ','car',Object.fromEntries([['','ยังไม่เลือกรถ'],...data.cars.map(c => [c.stock_id,c.stock_id+' · '+carName(c)])]),r.car) + select('ขั้นตอน','stage',stages,r.stage) + (teamAvailable ? select('เซลส์ผู้รับผิดชอบ','assignee',Object.fromEntries([['','ยังไม่มอบหมาย'],...members.filter(m=>!m.disabled || m.id===r.assignee).map(m => [m.id,m.name])]),r.assignee) : '') + input('นัดติดตาม','followup',r.followup,'date') + `<label>บันทึก<textarea name="note">${esc(r.note)}</textarea></label>`;
  const activity = !inventory && record ? `<section class="activity-panel"><h3>ประวัติการติดต่อลูกค้า</h3><div class="timeline-list" id="activityHistory">${historyList(r)||'<p class="muted timeline-empty">ยังไม่มีประวัติการติดต่อ</p>'}</div><div class="activity-form"><label>กิจกรรม<select id="activityKind">${options(activityKinds,'call')}</select></label><label>รายละเอียด<textarea id="activityResult" maxlength="3000" placeholder="สรุปสิ่งที่คุยหรือผลการติดตาม" required></textarea></label><label>นัดติดตามครั้งถัดไป (ถ้ามี)<input id="activityNext" type="date" min="${today()}"></label><div class="activity-actions"><button type="button" class="quiet" data-log-activity>บันทึกกิจกรรม</button><span role="status" id="activityMessage"></span></div></div></section>` : '';
  editor.querySelector('.sales-save-status')?.remove();
  form.innerHTML = `<h2>${record ? 'แก้ไข' : 'เพิ่ม'}${inventory ? 'รถ' : 'ลูกค้า'}</h2><div class="fields">${fields}</div>${activity}<div class="actions"><button type="button" class="quiet" data-cancel>ยกเลิก</button><button class="primary">${inventory?'<span class="sales-save-spinner" aria-hidden="true" hidden></span><span data-submit-label>':''}บันทึก${inventory?'</span>':''}</button></div>`;
  if(!inventory && r.deletedDeal)form.querySelector('.activity-form')?.remove();
  if(inventory)form.insertAdjacentHTML('afterend','<p class="sales-save-status" role="status" aria-live="polite"></p>');
  form.querySelectorAll('[data-grouped-number]').forEach(field=>{
    const format=()=>{
      const raw=field.value;
      if(!/^[0-9,\s]*$/.test(raw)){field.setCustomValidity('กรุณากรอกตัวเลขจำนวนเต็มตั้งแต่ 0 ขึ้นไป');return;}
      const digits=raw.replace(/[,\s]/g,'');
      field.setCustomValidity(digits&&!Number.isSafeInteger(Number(digits))?'จำนวนสูงเกินไป':'');
      const before=raw.slice(0,field.selectionStart??raw.length).replace(/[^0-9]/g,'').length;
      field.value=digits.replace(/\B(?=(\d{3})+(?!\d))/g,',');
      let caret=0,count=0;
      while(caret<field.value.length&&count<before){if(/[0-9]/.test(field.value[caret]))count++;caret++;}
      field.setSelectionRange(caret,caret);
    };
    field.addEventListener('beforeinput',event=>{
      const start=field.selectionStart,end=field.selectionEnd;
      if(start!==end)return;
      if(event.inputType==='deleteContentBackward'&&field.value[start-1]===',')field.setSelectionRange(Math.max(0,start-2),start);
      if(event.inputType==='deleteContentForward'&&field.value[start]===',')field.setSelectionRange(start,start+2);
    });
    field.addEventListener('input',format);
    format();
  });
  const logButton=form.querySelector('[data-log-activity]');
  const leadChannel=form.querySelector('#leadChannel');
  if(inventory){const customBrand=form.querySelector('#customBrandField');form.elements.brand.onchange=()=>{customBrand.hidden=form.elements.brand.value!=='อื่นๆ';const field=form.elements.customBrand;if(field)field.required=form.elements.brand.value==='อื่นๆ';};form.elements.brand.dispatchEvent(new Event('change'));}
  const stockIdMode=form.elements.stockIdMode;
  const stockIdInput=form.elements.stock_id;
  if(stockIdMode)stockIdMode.onchange=()=>{
    const automatic=stockIdMode.value==='auto';
    stockIdInput.readOnly=automatic;
    stockIdInput.value=automatic?nextStockId():'';
    if(!automatic)stockIdInput.focus();
  };
  const photoInput=form.querySelector('#carPhotoInput');
  const photoDrop=form.querySelector('#carPhotoDrop');
  if(photoInput&&photoDrop){
    form.querySelector('#chooseCarPhotos').onclick=()=>photoInput.click();
    photoDrop.onclick=event=>{if(!event.target.closest('button'))photoInput.click();};
    photoInput.onchange=()=>{addCarPhotoFiles(photoInput.files);photoInput.value='';};
    for(const name of ['dragenter','dragover'])photoDrop.addEventListener(name,event=>{event.preventDefault();photoDrop.classList.add('drag-active');});
    for(const name of ['dragleave','drop'])photoDrop.addEventListener(name,event=>{event.preventDefault();photoDrop.classList.remove('drag-active');});
    photoDrop.addEventListener('drop',event=>addCarPhotoFiles(event.dataTransfer.files));
    bindPhotoSorting(form.querySelector('#carPhotoPreviews'));
    form.querySelector('#carPhotoPreviews').onclick=event=>{
      const button=event.target.closest('[data-remove-photo]');if(!button)return;
      const index=Number(button.dataset.removePhoto),[removed]=carPhotos.splice(index,1);
      if(removed?.file)URL.revokeObjectURL(removed.preview);
      drawCarPhotoPreviews();
    };
    drawCarPhotoPreviews();
  }
  const staffPhotoInput=form.querySelector('#staffCarPhotoInput');
  if(staffPhotoInput)staffPhotoInput.onchange=()=>{addStaffCarPhotoFiles(staffPhotoInput.files);staffPhotoInput.value='';};
  drawStaffCarPhotoPreviews();
  if(leadChannel)leadChannel.onchange=()=>{form.querySelector('#otherChannelWrap').hidden=leadChannel.value!=='other';};
  if(logButton)logButton.onclick=async()=>{
    const result=form.querySelector('#activityResult').value.trim();
    const message=form.querySelector('#activityMessage');
    if(!result){message.textContent='กรุณาใส่รายละเอียดกิจกรรม';form.querySelector('#activityResult').focus();return;}
    logButton.disabled=true;message.textContent='กำลังบันทึก…';
    try{
      await leadApi('followup',{id:record.id,revision:editing.record.revision,type:form.querySelector('#activityKind').value,result,next:form.querySelector('#activityNext').value||null});
      await loadLeads();
      editing.record=data.leads.find(lead=>lead.id===record.id);
      form.querySelector('#activityHistory').innerHTML=historyList(editing.record)||'<p class="muted timeline-empty">ยังไม่มีประวัติการติดต่อ</p>';
      form.querySelector('#activityResult').value='';form.querySelector('#activityNext').value='';
      message.textContent='บันทึกกิจกรรมแล้ว';
    }catch(error){message.textContent=error.message||'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';}
    finally{logButton.disabled=false;}
  };
  editor.showModal();
}
editor.addEventListener('close',()=>{releaseCarPhotos();releaseStaffCarPhotos();});
editor.addEventListener('cancel',event=>{if(form.inert)event.preventDefault();});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const {inventory,record} = editing;
  const values = Object.fromEntries([...new FormData(form)].map(([k,v]) => [k,v.trim()]));
  const required = inventory ? ['stock_id','brand','model'] : ['name'];
  if (required.some(key => !values[key])) {alert('กรุณากรอกข้อมูลที่จำเป็น');return;}

  if (inventory) {
    const stockIdMode=form.elements.stockIdMode;
    if(!record && stockIdMode?.value==='auto'){values.stock_id=nextStockId();form.elements.stock_id.value=values.stock_id;}
    delete values.stockIdMode;
    values.benefits=carBenefitOptions.filter(([key])=>values[`benefit_${key}`]==='1').map(([key])=>key);
    for(const [key] of carBenefitOptions)delete values[`benefit_${key}`];
    values.benefitNotes=values.benefitNotes||'';
    values.staffNote=values.staffNote||'';
    if(values.registration_year){const registrationYear=Number(values.registration_year);if(!Number.isInteger(registrationYear)||registrationYear<2443||registrationYear>2643){alert('กรุณากรอกปีที่จดเป็น พ.ศ. ระหว่าง 2443 ถึง 2643');return;}values.registration_year=registrationYear-543;}else delete values.registration_year;
    if ((!record || values.stock_id!==record.stock_id) && carBy(values.stock_id)) {alert('รหัสรถนี้มีอยู่แล้ว');return;}
    if(values.brand==='อื่นๆ')values.brand=form.elements.customBrand.value.trim()||'อื่นๆ';
    for (const name of ['year','mileage_km','price_thb']) values[name] = Number(values[name].replace(/[,\s]/g,''));
  } else {
    values.id = record?.id || crypto.randomUUID();
    if(values.channel==='other')values.channel=form.querySelector('#otherChannel').value.trim()||'อื่นๆ';
  }
  if(inventory && values.status==='sold' && record?.status!=='sold'){
    if(!record){alert('บันทึกรถเข้าคลังก่อนปิดการขาย');return;}
    editor.close();closeSale(record,data.leads,async()=>{await refreshLeads();await refreshCars();});return;
  }
  const entry = {...record,...values};
  if (inventory) {
    delete entry.is_clean;
    if(form.inert)return;
    const saveButton=form.querySelector('.actions .primary'),saveStatus=editor.querySelector('.sales-save-status'),saveSpinner=form.querySelector('.sales-save-spinner'),saveLabel=form.querySelector('[data-submit-label]');
    const setSaveProgress=(busy,message)=>{
      saveButton.disabled=busy;saveSpinner.hidden=!busy;saveLabel.textContent=busy?'กำลังบันทึก…':'บันทึก';
      if(busy)saveButton.setAttribute('aria-busy','true');else saveButton.removeAttribute('aria-busy');
      saveStatus.textContent=message||'';
    };
    form.inert=true;
    setSaveProgress(true,'กำลังบันทึก อย่าปิด');
    const savedPhotos=carPhotos.filter(photo=>!photo.file).map(photo=>photo.preview);
    const hasNewPhotos=carPhotos.some(photo=>photo.file);
    if(!hasNewPhotos){
      entry.photos=savedPhotos;
      delete entry.image_url;
    }
    try {
      const saved=await fetch('/api/car',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({car:entry,...(record?{previous_stock_id:record.stock_id}:{})})});
      if(!saved.ok){setSaveProgress(false,saved.status===409?'ข้อมูลรถเปลี่ยนแล้ว กรุณาตรวจสอบก่อนลองอีกครั้ง':'บันทึกไม่ได้ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง');await refreshCars();alert(saved.status===409?'รหัสรถนี้มีอยู่แล้ว หรือข้อมูลถูกแก้ไขจากที่อื่น กรุณาตรวจสอบแล้วลองอีกครั้ง':'บันทึกไม่ได้ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง');return;}
      await refreshCars();
      if(!record){form.elements.stockIdMode.disabled=true;form.elements.stock_id.readOnly=true;}
      editing.record=carBy(values.stock_id);
      if(hasNewPhotos){
        saveStatus.textContent='กำลังบันทึก อย่าปิด · กำลังอัปโหลดรูปรถ';
        try{await uploadCarPhotos(values.stock_id,(record?.revision||0)+1);await refreshCars();}
        catch(error){editing.record=carBy(values.stock_id);setSaveProgress(false,'บันทึกข้อมูลแล้ว แต่เพิ่มรูปไม่สำเร็จ');alert(error.message||'อัปโหลดภาพไม่สำเร็จ กรุณาลองใหม่');return;}
      }
      if(staffCarPhotos.some(photo=>photo.file)){
        saveStatus.textContent='กำลังบันทึก อย่าปิด · กำลังอัปโหลดรูป/เอกสารภายในร้าน';
        try{await uploadStaffCarPhotos(values.stock_id,carBy(values.stock_id)?.revision);await refreshCars();}
        catch(error){editing.record=carBy(values.stock_id);setSaveProgress(false,'บันทึกข้อมูลแล้ว แต่เพิ่มรูปภายในร้านไม่สำเร็จ');alert(error.message||'อัปโหลดรูปภายในร้านไม่สำเร็จ กรุณาลองใหม่');return;}
      }
      const updatedCar=carBy(values.stock_id);
      saveStatus.textContent='บันทึกเสร็จแล้ว · กำลังเปิดพรีวิวรถ';
      await new Promise(resolve=>setTimeout(resolve,350));
      editor.close();
      if(updatedCar)showCarDetails(updatedCar,currentStoreId,undefined,storeProfile.lineUrl);
    } catch(error) {setSaveProgress(false,error.message||'บันทึกไม่สำเร็จ');alert(error.message||'โหลดข้อมูลจากคลังกลางไม่สำเร็จ');}
    finally {form.inert=false;}
    return;
  }
  if (await saveLead(entry)) editor.close();
});
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if(button.dataset.delivery)openDelivery(button.dataset.delivery,refreshCars);
  if(button.dataset.vehicleHistory)vehicleHistory(button.dataset.vehicleHistory);
  if(button.dataset.sell)confirmCloseSale(carBy(button.dataset.sell),data.leads,async()=>{await refreshLeads();await refreshCars();});
  if(button.dataset.deleteDeal)confirmDeleteDeal(button.dataset.deleteDeal);
  if(button.dataset.deleteCar)deleteInventoryCar(button.dataset.deleteCar,Number(button.dataset.revision),button);
  if ('exportCustomers' in button.dataset) exportCustomers();
  if (button.dataset.page) { closeMobileMenu(); location.hash = button.dataset.page; }
  if ('add' in button.dataset) openEditor();
  if ('edit' in button.dataset) openEditor(button.dataset.edit);
  if ('viewCar' in button.dataset) showCarDetails(carBy(button.dataset.viewCar),currentStoreId,undefined,storeProfile.lineUrl);
  if ('cancel' in button.dataset) editor.close();
});
function closeMobileMenu(){
  document.body.classList.remove('mobile-menu-open');
  if(menuToggle){menuToggle.setAttribute('aria-expanded','false');menuToggle.setAttribute('aria-label','เปิดเมนู');}
}
menuToggle?.addEventListener('click',()=>{
  const open=menuToggle.getAttribute('aria-expanded')!=='true';
  document.body.classList.toggle('mobile-menu-open',open);
  menuToggle.setAttribute('aria-expanded',String(open));
  menuToggle.setAttribute('aria-label',open?'ปิดเมนู':'เปิดเมนู');
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMobileMenu();});
document.addEventListener('input', event => {
  if (event.target.id === 'search') search = event.target.value;
  else if(event.target.id === 'colorSearch') colorSearch=event.target.value;
  else return;
  document.querySelector('#results').innerHTML = records(page === 'inventory');
});
document.addEventListener('change', async event => {
  const target = event.target;
  if(target.id==='colorSearch'){
    colorSearch=target.value;
    document.querySelector('#results').innerHTML=records(page==='inventory');
    return;
  }
  if(target.id==='priceSort'){
    priceSort=target.value;
    document.querySelector('#results').innerHTML=records(true);
    return;
  }
  if(target.name==='followupFilter'){
    followupFilter=target.value;
    document.querySelector('#results').innerHTML=records(false);
    return;
  }
  if(target.name==='exportPeriod'){exportPeriod=target.value;render();return;}
  if(target.name==='exportBasis'){exportBasis=target.value;render();return;}
  if(target.name==='periodValue'){
    periodValues[exportPeriod]=target.value;
    document.querySelector('#results').innerHTML=records(false);
    return;
  }
  if (target.id === 'filter') {
    filter = target.value;
    document.querySelector('#results').innerHTML = records(page === 'inventory');
  }
  if (target.dataset.stage) {
    const lead = data.leads.find(l => l.id === target.dataset.stage);
    await saveLead({...lead,stage:target.value});
  }
});
async function getCars(){
  const r=await fetch('/api/cars');if(!r.ok)throw Error();return r.json();
}
async function refreshCars(){data.cars=await getCars();render();}
async function deleteInventoryCar(id,revision,button){
  const car=carBy(id);
  if(!car)return;
  const description=[car.brand,car.model,car.variant].filter(Boolean).join(' ');
  if(!confirm(`ยืนยันลบรถ ${id} · ${description} ออกจากคลังหรือไม่?\n\nรถจะไม่แสดงในคลังและหน้าลูกค้า ประวัติและสถิติจะเก็บไว้ กู้คืนได้จากถังขยะรถก่อนครบกำหนดของร้าน`))return;
  button.disabled=true;
  try{
    const response=await fetch('/api/car-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,revision})});
    if(!response.ok){const result=await response.json().catch(()=>({}));await refreshCars();alert(result.error||'ลบรถไม่สำเร็จ ข้อมูลรถอาจถูกแก้ไขหรือจองจากที่อื่นแล้ว กรุณาตรวจสอบใหม่');return;}
    await refreshCars();
  }catch{button.disabled=false;alert('เชื่อมต่อระบบไม่ได้ กรุณาลองอีกครั้ง');}
}
async function route() {
  window.scrollTo(0,0);
  const hash = location.hash.slice(1);
  page = Object.hasOwn(pages, hash) ? hash : 'dashboard';
  search = ''; colorSearch = ''; filter = ''; followupFilter = 'all';
  if(page==='audit'){
    view.textContent='กำลังโหลด Audit Log…';
    try{data.audit=await leadApi('audit');}catch{view.textContent='ไม่มีสิทธิ์ดู Audit Log หรือโหลดข้อมูลไม่สำเร็จ';return;}
  }
  render();
}
const logoutButton=document.querySelector('#storeLogout');
logoutButton.onclick=async()=>{
  logoutButton.disabled=true;
  try{
    await unregisterCurrentPush(currentStoreId).catch(()=>{});
    const response=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!response.ok && response.status!==401)throw Error();
    location.replace(currentStoreId?'/s/'+encodeURIComponent(currentStoreId):location.pathname);
  }catch{
    logoutButton.disabled=false;
    window.alert('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
  }
};
try {
  const me=await leadApi('me');
  currentStoreId=me.storeId||'';
  preparePWA(currentStoreId).catch(()=>{});
  storeProfile={lineUrl:me.lineUrl||'',storeName:me.storeName||'',headerText:me.headerText||'',logoLightUrl:me.logoLightUrl||'',logoDarkUrl:me.logoDarkUrl||''};
  const user=document.querySelector('#session-user');
  if(!me.superAdmin){applyStoreBranding();user.textContent=me.name+' · แอดมิน · '+(me.storeName||'ร้านของคุณ');}else user.textContent=me.name+' · Super Admin';user.hidden=false;
  const saved = localStorage.getItem(key);
  if (saved) data = JSON.parse(saved);
  else {
    const response = await fetch('/cars.json');
    if (!response.ok) throw Error('Inventory unavailable');
    data = {cars:(await response.json()).vehicles,leads:sample};
  }
  if (saved) {
    for (const lead of data.leads) {
      const demo = sample.find(row => row.id === lead.id && row.name === lead.name);
      if (demo && !Object.hasOwn(lead,'assignee')) lead.assignee = demo.assignee;
    }
  }
  let central=await getCars();
  if(!central.length&&currentStoreId==='legacy'){
    const r=await fetch('/api/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cars:data.cars})});
    if(!r.ok)throw Error();
    central=await getCars();
  }
  data.cars=central;
  if(currentStoreId==='legacy'&&!localStorage.getItem('carflow-crm-imported-v1')){
    await leadApi('import-leads',{leads:data.leads});
    localStorage.setItem('carflow-crm-imported-v1','1');
  }
  await loadLeads();
  await loadTeam();
  route();
  window.addEventListener('focus',async()=>{if(document.querySelector('dialog[open]') || view.querySelector('.task[open]'))return;try{await loadLeads();await refreshCars();}catch{}});
  window.addEventListener('hashchange',route);
} catch {
  view.textContent = 'โหลดข้อมูล MotoFlow ไม่สำเร็จ กรุณารีเฟรชหน้า';
}
