import {openDelivery} from './delivery.js';
import {confirmCloseSale,vehicleHistory} from './closing.js';
import {taskList,bindFollowups,today,pageOf,pager} from './tasks.js';
import {catalogue,showCarDetails,carBenefitOptions,vehicleColorOptions,carPhotoFilename} from './catalogue.js';
import {carFormFields} from './car-form.js';
import {icon,shortcuts} from './workspace.js';
shortcuts([['dashboard','ภาพรวม','.portal-bar'],['crm','ลูกค้า','#salesTeam'],['inventory','คลังรถ','#salesStock'],['add','เพิ่มลูกค้า']]);
const content=document.querySelector('#content'),notice=document.querySelector('#notice');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const formInput=(label,name,value='',type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const formSelect=(label,name,values,value='')=>`<label>${label}<select name="${name}">${Object.entries(values).map(([key,text])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
const routeStoreId=decodeURIComponent(location.pathname.match(/^\/s\/([^/]+)\/?$/)?.[1]||'');
async function api(path,body){
  const response=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!response.ok)throw Object.assign(Error(),{status:response.status});
  return response.json();
}
function credentials(first){
  document.body.classList.add('sign-in');
  if(!first && window.self!==window.top){
    content.innerHTML=`<section class="panel login"><h1>เข้าสู่ระบบ${currentBranding.storeName?' · '+esc(currentBranding.storeName):''}</h1><p>เปิดหน้าร้านในแท็บใหม่เพื่อเข้าสู่ระบบ</p><a class="primary" target="_blank" rel="noopener" href="${esc(location.origin+location.pathname)}">เปิดหน้าเข้าสู่ระบบร้าน</a></section>`;
    return;
  }
  content.innerHTML=`<form class="panel login" autocomplete="on">
    <h1>${first?'เปลี่ยนรหัสผ่านชั่วคราว':'เข้าสู่ระบบทีมขาย'}</h1>
    <label ${first?'hidden':''}>ชื่อผู้ใช้
      <span class="login-input">${icon('user')}<input name="username" placeholder="Username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" ${first?'disabled':'required'}></span>
    </label>
    <label>${first?'รหัสผ่านใหม่ (12–128 ตัวอักษร)':'รหัสผ่าน'}
      <span class="login-input">${icon('lock')}<input name="password" placeholder="${first?'ตั้งรหัสผ่านใหม่':'Password'}" type="password" autocomplete="${first?'new-password':'current-password'}" minlength="${first?12:8}" maxlength="128" required>
      <button type="button" id="togglePassword" aria-label="แสดงรหัสผ่าน">${icon('eye')}</button></span>
    </label>
    <button type="submit" class="primary">${first?'บันทึกรหัสผ่านใหม่':'เข้าสู่ระบบ'}</button>
    ${first?'':routeStoreId?`<a class="admin-login" href="/s/${encodeURIComponent(routeStoreId)}/inventory">${icon('inventory')}ดูรถในร้าน</a>`:`<a class="admin-login" href="/signin-with-chatgpt?return_to=%2F" target="_top">${icon('user')}เข้าสู่ระบบสำหรับแอดมิน</a>`}
  </form>`;
  const toggle=content.querySelector('#togglePassword'),password=content.querySelector('[name=password]');
  toggle.onclick=()=>{
    const show=password.type==='password';
    password.type=show?'text':'password';
    toggle.innerHTML=icon(show?'hidden':'eye');
    toggle.setAttribute('aria-label',show?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน');
  };
  content.querySelector('form').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;notice.textContent='';
    try{await api(first?'password':'login',{...Object.fromEntries(new FormData(form)),storeId:routeStoreId||undefined});await start();}
    catch(error){notice.textContent=error.status===429?'ลองใหม่อีกครั้งใน 15 นาที':first?'ตั้งรหัสผ่านใหม่ที่ต่างจากรหัสเดิม':'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบ Username และ Password';}
    finally{button.disabled=false;}
  };
}
let currentBranding={};
function applyBranding(me=currentBranding){
  currentBranding=me;
  const brand=document.querySelector('.brand'),name=brand?.querySelector('.brand-name');
  const label=me.headerText||me.storeName;
  if(name)name.textContent=label||'MotoFlow';
  brand?.classList.toggle('platform-brand',!label && !me.logoLightUrl && !me.logoDarkUrl);
  if(brand){const theme=document.documentElement.dataset.theme==='dark'?'dark':'light',url=theme==='dark'?me.logoDarkUrl:me.logoLightUrl;let logo=brand.querySelector('.tenant-logo');if(url){if(!logo){logo=document.createElement('img');logo.className='tenant-logo';logo.alt='';brand.querySelector('.brand-mark')?.replaceWith(logo);}logo.src=url;}else if(logo){const mark=document.createElement('span');mark.className='brand-mark';mark.setAttribute('aria-hidden','true');logo.replaceWith(mark);}}
  if(me.storeName)document.title=me.storeName+' | ทีมขาย';
}
document.addEventListener('card-themechange',()=>applyBranding());
function salesForm(title,fields,onSave){
  const dialog=document.createElement('dialog');
  dialog.innerHTML=`<form><h2>${esc(title)}</h2><div class="fields">${fields}</div><p role="status"></p><div class="actions"><button class="quiet" type="button">ยกเลิก</button><button class="primary">บันทึก</button></div></form>`;
  document.body.append(dialog);
  const f=dialog.querySelector('form'), submit=f.querySelector('.primary');
  const channel=f.querySelector('#leadChannel');
  if(channel){const other=f.querySelector('#otherChannelWrap');channel.onchange=()=>{other.hidden=channel.value!=='other';};}
  f.querySelector('.quiet').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  f.onsubmit=async e=>{
    e.preventDefault();submit.disabled=true;
    try{const values=Object.fromEntries(new FormData(f));if(values.channel==='other')values.channel=f.querySelector('#otherChannel').value.trim()||'อื่นๆ';await onSave(values);dialog.close();await start();}
    catch(error){f.querySelector('[role=status]').textContent=error.message || 'บันทึกไม่สำเร็จ';submit.disabled=false;}
  };
  dialog.showModal();
  return f;
}
const teamFilter={query:'',scope:'all',page:1};
async function inventory(){
  const [cars,leads,deals]=await Promise.all([api('cars'),api('leads'),api('deal-statuses')]);
  const stages={new:'ลูกค้าใหม่',contact:'ติดต่อแล้ว',visit:'นัดดูรถ',offer:'เสนอราคา',won:'ปิดการขาย',lost:'ไม่สำเร็จ'};
  function dealRow(d){
    const status=d.mine && d.stage!=='won' ? `<select aria-label="ขั้นตอนของ ${esc(d.name)}" data-deal-stage="${esc(d.id)}" data-rev="${Number(d.revision)}">${Object.entries(stages).filter(([key])=>key!=='won').map(([key,label])=>`<option value="${key}" ${key===d.stage?'selected':''}>${label}</option>`).join('')}</select>` : esc(stages[d.stage]);
    const car=cars.find(c=>c.stock_id===d.car);
    return `<tr><td>${esc(d.name)}</td><td>${car?esc(car.brand+' '+car.model):'—'}</td><td>${esc(d.owner||'ยังไม่มอบหมาย')}</td><td>${status}</td></tr>`;
  }
  document.body.classList.remove('sign-in');
  const team=`<section class="panel" id="salesTeam"><h2>สถานะลูกค้าของทีม</h2><div class="toolbar"><input id="teamQuery" type="search" aria-label="ค้นหาลูกค้าหรือรุ่นรถ" placeholder="ค้นหาชื่อลูกค้าหรือรุ่นรถ"><select id="teamScope" aria-label="ผู้ดูแลลูกค้า"><option value="all">ทั้งทีม</option><option value="mine">ของฉัน</option></select></div><div id="teamResults" class="scroll"></div></section>`;
  content.innerHTML=`<header class="heading work-hero"><div><h1>พื้นที่ทำงานเซลส์</h1><p>พร้อมขาย ${cars.filter(c=>c.status==='available').length} คัน · จองแล้ว ${cars.filter(c=>c.status==='reserved').length} คัน</p><button class="hero-link" id="newLead">เพิ่มลูกค้า</button></div><button class="quiet" id="logout">ออกจากระบบ</button></header>${taskList(leads,cars)}${team}<div id="salesStock" class="heading-actions"><h2>คลังรถ</h2><button class="primary" id="newCar">เพิ่มรถ</button><button class="quiet" id="reload">อัปเดตสถานะ</button></div><div class="toolbar car-category-tabs"><button class="primary" type="button" data-portal-category="inventory" aria-pressed="true">รถในคลัง</button><button class="quiet" type="button" data-portal-category="sold" aria-pressed="false">รถขายแล้ว</button></div><section id="portalInventoryCars" class="catalogue">${catalogue(cars.filter(car=>car.status!=='sold'),false,false,true)}</section><section id="portalSoldCars" class="catalogue" hidden>${catalogue(cars.filter(car=>car.status==='sold'),false,false,true)}</section>`;
  const query=content.querySelector('#teamQuery'),scope=content.querySelector('#teamScope'),results=content.querySelector('#teamResults');
  query.value=teamFilter.query;
  scope.value=teamFilter.scope;
  const models=new Map(cars.map(c=>[c.stock_id,c.brand+' '+c.model]));
  function drawTeam(){
    const term=teamFilter.query.trim().toLocaleLowerCase();
    const matches=deals.filter(d=>(teamFilter.scope==='all'||d.mine) && [d.name,models.get(d.car)].join(' ').toLocaleLowerCase().includes(term));
    const result=pageOf(matches,teamFilter.page);
    teamFilter.page=result.page;
    results.innerHTML=result.items.length?`<table><thead><tr><th>ลูกค้า</th><th>รถที่สนใจ</th><th>เซลส์</th><th>ขั้นตอน</th></tr></thead><tbody>${result.items.map(dealRow).join('')}</tbody></table>${pager(result)}`:'<p class="muted">ไม่พบลูกค้า</p>';
    bindStatusFields(results);
  }
  query.oninput=()=>{teamFilter.query=query.value;teamFilter.page=1;drawTeam();};
  scope.onchange=()=>{teamFilter.scope=scope.value;teamFilter.page=1;drawTeam();};
  results.onclick=e=>{const step=e.target.closest('[data-step]');if(step){teamFilter.page+=Number(step.dataset.step);drawTeam();}};
  drawTeam();
  for(const button of content.querySelectorAll('[data-view-car]')){
    button.onclick=()=>showCarDetails(cars.find(car=>car.stock_id===button.dataset.viewCar),currentBranding.storeId,currentBranding.sellerId);
  }
  for(const button of content.querySelectorAll('[data-edit]'))button.onclick=()=>editCar(cars.find(car=>car.stock_id===button.dataset.edit));
  for(const button of content.querySelectorAll('[data-referral]')){
    button.onclick=async()=>{
      const link=new URL('/s/'+encodeURIComponent(currentBranding.storeId)+'/inventory',location.origin);
      link.searchParams.set('car',button.dataset.referral);
      link.searchParams.set('ref',currentBranding.sellerId);
      try{await navigator.clipboard.writeText(link.href);button.textContent='คัดลอกลิงก์แล้ว';button.classList.remove('share-copied');void button.offsetWidth;button.classList.add('share-copied');}
      catch{window.prompt('คัดลอกลิงก์รถของคุณ',link.href);}
    };
  }
  document.querySelector('#newLead').onclick=()=>salesForm('เพิ่มลูกค้าใหม่',`
    <label>ชื่อลูกค้า<input name="name" maxlength="150" required></label><label>เบอร์โทร<input type="tel" name="phone" required></label>
    <label>ช่องทางติดต่อ<select id="leadChannel" name="channel"><option value="">เลือกช่องทาง</option><option value="LINE">LINE</option><option value="Facebook">Facebook</option><option value="TikTok">TikTok</option><option value="other">อื่นๆ</option></select></label><label id="otherChannelWrap" hidden>ระบุช่องทาง<input id="otherChannel" maxlength="100" placeholder="เช่น โทรศัพท์ หรือหน้าร้าน"></label><label>รถที่สนใจ<select name="car"><option value="">ยังไม่เลือกรถ</option>${cars.map(c=>`<option value="${esc(c.stock_id)}">${esc(c.stock_id+' · '+c.brand+' '+c.model)}</option>`).join('')}</select></label>
    <label>วันนัดติดตาม<input name="followup" type="date"></label>`,async values=>{
      try{await api('new-lead',values);notice.textContent='เพิ่มลูกค้าและมอบหมายให้คุณแล้ว';}
      catch(e){throw Error(e.status===409?'เบอร์นี้อาจมีดีลอยู่แล้ว กรุณาตรวจสอบกับแอดมิน และตรวจสอบว่ารถยังอยู่ในคลัง':'ตรวจสอบชื่อ เบอร์โทร และวันนัดอีกครั้ง');}
    });
  document.querySelector('#logout').onclick=async()=>{await api('logout',{});location.reload()};
  document.querySelector('#newCar').onclick=addCar;
  document.querySelector('#reload').onclick=start;
  for(const b of content.querySelectorAll('[data-sell]'))b.onclick=()=>confirmCloseSale(cars.find(c=>c.stock_id===b.dataset.sell),leads,start);
  for(const button of content.querySelectorAll('[data-portal-category]'))button.onclick=()=>{
    const sold=button.dataset.portalCategory==='sold';
    content.querySelector('#portalInventoryCars').hidden=sold;
    content.querySelector('#portalSoldCars').hidden=!sold;
    for(const tab of content.querySelectorAll('[data-portal-category]')){
      tab.classList.toggle('primary',tab===button);
      tab.classList.toggle('quiet',tab!==button);
      tab.setAttribute('aria-pressed',String(tab===button));
    }
  };
  for(const b of content.querySelectorAll('[data-delivery]'))b.onclick=()=>openDelivery(b.dataset.delivery,start);
  for(const b of content.querySelectorAll('[data-vehicle-history]'))b.onclick=()=>vehicleHistory(b.dataset.vehicleHistory);
  function bindStatusFields(root){
  for(const field of root.querySelectorAll('[data-car-status],[data-deal-stage]')){
    const prior=field.value;
    field.onchange=async()=>{
      if(!confirm('ยืนยันเปลี่ยนสถานะเป็น '+field.selectedOptions[0].textContent+'?')){field.value=prior;return;}
      field.disabled=true;
      const car=field.dataset.carStatus;
      const body=car?{id:car,status:field.value}:{id:field.dataset.dealStage,stage:field.value};
      try{await api(car?'car-status':'deal-stage',{...body,revision:Number(field.dataset.rev)});notice.textContent='อัปเดตสถานะแล้ว';}
      catch{alert('เปลี่ยนสถานะไม่ได้ กรุณาตรวจสอบข้อมูลและผู้รับผิดชอบอีกครั้ง');}
      await start();
    };
  }
  }
  bindStatusFields(content.querySelector('.catalogue'));
  for(const b of content.querySelectorAll('[data-reserve]'))b.onclick=async()=>{
    const eligible=leads.filter(l=>!['won','lost'].includes(l.stage));
    const form=salesForm('จองรถ '+b.dataset.reserve,`<label>ลูกค้าที่จอง<select name="leadId" required><option value="">เลือกลูกค้า</option><option value="walk-in" ${eligible.length?'':'selected'}>ลูกค้า Walk-in (พิมพ์ชื่อเอง)</option>${eligible.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select></label><label data-walk-in>ชื่อลูกค้า Walk-in<input name="walkInName" maxlength="150" placeholder="พิมพ์ชื่อลูกค้า"></label><label>มัดจำ (บาท)<input type="number" step="0.01" min="0" max="1000000000" name="deposit" value="0" required></label><label>วันหมดอายุการจอง<input name="expires" type="date" min="${today()}" required></label>`,async values=>{
      if(values.leadId==='walk-in'){
        delete values.leadId;
        values.walkInName=values.walkInName.trim();
        if(!values.walkInName)throw Error('กรุณาพิมพ์ชื่อลูกค้า Walk-in');
      }
      try{await api('reserve',{...values,deposit:Number(values.deposit),id:b.dataset.reserve});notice.textContent='บันทึกการจองแล้ว';}
      catch{throw Error('จองไม่สำเร็จ กรุณาตรวจสอบสถานะรถ เจ้าของดีล และวันหมดอายุ');}
    });
    const name=form.elements.walkInName;
    function toggleName(){
      const walkIn=form.elements.leadId.value==='walk-in';
      name.closest('label').hidden=!walkIn;
      name.disabled=!walkIn;
      name.required=walkIn;
      if(walkIn)name.focus();
    }
    form.elements.leadId.onchange=toggleName;
    toggleName();
  };
}
function nextStockId(cars=[]){
  const numbers=cars.map(car=>/^CF-(\d+)$/i.exec(String(car.stock_id||''))).filter(Boolean).map(match=>Number(match[1]));
  const next=Math.max(0,...numbers)+1,width=Math.max(3,...numbers.map(number=>String(number).length));
  return 'CF-'+String(next).padStart(width,'0');
}
async function addCar(){
  const existingCars=await api('cars');
  const dialog=document.createElement('dialog');
  dialog.className='sales-add-car-dialog';
  const publicPhotos='<section class="car-photos-field"><strong>รูปภาพรถ</strong><label>เลือกรูปรถ<input name="newPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label></section>';
  const staffPhotos='<section class="car-photos-field car-staff-photos-field"><strong>รูปภาพภายในร้าน (เฉพาะเจ้าหน้าที่)</strong><label>เลือกรูปหรือเอกสารภายในร้าน<input name="staffNewPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><div class="staff-photo-grid"></div></section>';
  dialog.innerHTML=`<form><h2>เพิ่มรถ</h2><div class="fields">${carFormFields({mode:'add',nextStockId:nextStockId(existingCars),today:today(),colors:{'':'เลือกสี',...vehicleColorOptions},benefitOptions:carBenefitOptions,input:formInput,select:formSelect,publicPhotos,staffPhotos})}</div><p class="sales-save-status" role="status" aria-live="polite"></p><div class="actions"><button class="quiet" type="button">ยกเลิก</button><button class="primary"><span class="sales-save-spinner" aria-hidden="true" hidden></span><span data-submit-label>บันทึกรถ</span></button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),submit=form.querySelector('.primary'),cancel=form.querySelector('.quiet'),submitLabel=form.querySelector('[data-submit-label]'),spinner=form.querySelector('.sales-save-spinner'),status=form.querySelector('[role="status"]');
  const brandSelect=form.elements.brand,customBrandWrap=form.querySelector('#customBrandField'),customBrandInput=form.elements.customBrand;
  const syncBrandField=()=>{const custom=brandSelect.value==='อื่นๆ';customBrandWrap.hidden=!custom;customBrandInput.required=custom;};
  brandSelect.addEventListener('change',syncBrandField);syncBrandField();
  const stockIdMode=form.elements.stockIdMode,stockIdInput=form.elements.stock_id;
  stockIdMode.value='auto';
  stockIdMode.addEventListener('change',()=>{const automatic=stockIdMode.value==='auto';stockIdInput.readOnly=automatic;stockIdInput.value=automatic?nextStockId(existingCars):'';if(!automatic)stockIdInput.focus();});
  const showProgress=(buttonText,message)=>{
    submit.disabled=Boolean(buttonText);
    cancel.disabled=Boolean(buttonText);
    spinner.hidden=!buttonText;
    submitLabel.textContent=buttonText||'บันทึกรถ';
    if(buttonText)submit.setAttribute('aria-busy','true');else submit.removeAttribute('aria-busy');
    status.textContent=message||'';
  };
  form.querySelector('.quiet').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  let createdStockId='',uploadedCollections=new Set();
  form.onsubmit=async event=>{
    event.preventDefault();showProgress('กำลังบันทึก…',createdStockId?'กำลังบันทึก อย่าปิด · จะอัปโหลดส่วนที่ยังไม่สำเร็จต่อ':'ขั้นตอน 1/3 · กำลังบันทึกข้อมูลรถ');
    try{
      const data=new FormData(form);let stock_id=String(data.get('stock_id')||'').trim();const brandChoice=String(data.get('brand')||'').trim(),brand=(brandChoice==='อื่นๆ'?String(data.get('customBrand')||'').trim():brandChoice),model=String(data.get('model')||'').trim();
      const registrationYear=String(data.get('registration_year')||'').trim();
      if(data.get('stockIdMode')==='auto')stock_id=nextStockId(existingCars);
      const numeric=name=>Number(String(data.get(name)||'').replace(/[\s,]/g,''));
      const car={stock_id,brand,model,year:numeric('year'),mileage_km:numeric('mileage_km'),price_thb:numeric('price_thb'),status:'available',receivedDay:String(data.get('receivedDay')||today()),vehicle_manager:String(data.get('vehicle_manager')||'').trim(),body_type:String(data.get('body_type')||''),color:String(data.get('color')||''),interior_color:String(data.get('interior_color')||'').trim(),condition:String(data.get('condition')||''),fuel:String(data.get('fuel')||''),transmission:String(data.get('transmission')||''),details:String(data.get('details')||'').trim(),staffNote:String(data.get('staffNote')||'').trim(),benefits:carBenefitOptions.filter(([key])=>data.get('benefit_'+key)==='1').map(([key])=>key),benefitNotes:String(data.get('benefitNotes')||'').trim()};
      if(registrationYear){const value=Number(registrationYear);if(!Number.isInteger(value)||value<2443||value>2643)throw Error('ปีที่จดต้องเป็น พ.ศ. ระหว่าง 2443 ถึง 2643');car.registration_year=value-543;}
      const publicFiles=[...form.elements.newPhotos.files],privateFiles=[...form.elements.staffNewPhotos.files];
      if(publicFiles.length>20||privateFiles.length>20)throw Error('เลือกรูปได้ไม่เกิน 20 รูปต่อหมวด');
      if(!createdStockId){const saved=await fetch('/api/car',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({car})});if(!saved.ok)throw Error(saved.status===409?'รหัสรถนี้มีอยู่แล้ว กรุณาใช้รหัสอื่น':'เพิ่มรถไม่สำเร็จ กรุณาตรวจสอบข้อมูล');createdStockId=stock_id;}
      status.textContent='ขั้นตอน 2/3 · บันทึกข้อมูลรถแล้ว กำลังเตรียมอัปโหลดรูป';
      let latest=(await api('cars')).find(item=>item.stock_id===stock_id);
      if(!latest)throw Error('เพิ่มรถแล้ว แต่โหลดข้อมูลรถกลับมาไม่สำเร็จ');
      for(const [collection,files] of [['photos',publicFiles],['staffPhotos',privateFiles]])if(files.length&&!uploadedCollections.has(collection)){
        status.textContent=collection==='photos'?`ขั้นตอน 2/3 · กำลังอัปโหลดรูปรถ ${files.length} รูป`:`ขั้นตอน 2/3 · กำลังอัปโหลดรูป/เอกสารภายในร้าน ${files.length} รูป`;
        const payload=new FormData();payload.append('stock_id',stock_id);payload.append('revision',String(latest.revision));payload.append('collection',collection);payload.append('layout',JSON.stringify(files.map(()=>null)));for(const file of files)payload.append('photos',file);
        const response=await fetch('/api/car-photos',{method:'POST',body:payload});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'เพิ่มรถแล้ว แต่อัปโหลดรูปไม่สำเร็จ');latest.revision=result.revision;uploadedCollections.add(collection);
      }
      status.textContent='ขั้นตอน 3/3 · กำลังอัปเดตคลังรถ';
      await start();
      spinner.hidden=true;submitLabel.textContent='บันทึกแล้ว';submit.setAttribute('aria-busy','false');status.textContent='บันทึกรถเรียบร้อย ✓';
      await new Promise(resolve=>setTimeout(resolve,650));
      dialog.close();notice.textContent='เพิ่มรถเข้าคลังแล้ว';const savedCar=(await api('cars')).find(item=>item.stock_id===stock_id);if(savedCar)showCarDetails(savedCar,currentBranding.storeId,currentBranding.sellerId);
    }catch(error){
      showProgress('',createdStockId?`${error.message||'อัปโหลดไม่สำเร็จ'} · รถถูกบันทึกแล้ว กดปุ่มเพื่อทำต่อ`:(error.message||'เพิ่มรถไม่สำเร็จ'));
      if(createdStockId)submitLabel.textContent='อัปโหลดต่อ';
    }
  };
  dialog.showModal();
}
function editCar(car){
  if(!car)return;
  const initialPhotos=Array.isArray(car.photos)?car.photos:(car.image_url?[car.image_url]:[]);
  const dialog=document.createElement('dialog');
  dialog.className='sales-edit-car-dialog';
  const colorChoices={'':'เลือกสี',...(car.color&&!Object.hasOwn(vehicleColorOptions,car.color)?{[car.color]:car.color}:{}),...vehicleColorOptions};
  const photos=initialPhotos.map((url,i)=>`<label class="sales-photo-row"><input type="checkbox" name="removePhoto" value="${i}"><img src="${esc(url)}" alt="รูป ${i+1}"><span>ลบรูปนี้</span></label>`).join('');
  const publicPhotos=`<section class="car-photos-field"><strong>รูปภาพรถ (${initialPhotos.length}/20)</strong><p class="muted">เลือกรูปที่ต้องการลบ แล้วเลือกรูปใหม่เพิ่มได้</p><div class="sales-photo-list">${photos||'<p class="muted">ยังไม่มีรูป</p>'}</div><label>เพิ่มรูป<input name="newPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label></section>`;
  const privatePhotos=`<section class="car-photos-field car-staff-photos-field"><strong>รูปภาพภายในร้าน (เฉพาะเจ้าหน้าที่)</strong><small>ไม่แสดงในหน้าลูกค้าหรือลิงก์แชร์</small><label>เพิ่มรูปหรือเอกสารภายในร้าน<input name="staffNewPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><div class="staff-photo-grid"></div></section>`;
  dialog.innerHTML=`<form><h2>แก้ไขรถ ${esc(car.stock_id)}</h2><div class="fields">${carFormFields({car,mode:'edit',today:today(),colors:colorChoices,benefitOptions:carBenefitOptions,input:formInput,select:formSelect,publicPhotos,staffPhotos:privatePhotos})}</div><p class="sales-save-status" role="status" aria-live="polite"></p><div class="actions"><button class="quiet" type="button">ยกเลิก</button><button class="primary"><span class="sales-save-spinner" aria-hidden="true" hidden></span><span data-submit-label>บันทึกข้อมูล</span></button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),submit=form.querySelector('.primary'),submitLabel=form.querySelector('[data-submit-label]'),spinner=form.querySelector('.sales-save-spinner'),status=form.querySelector('[role="status"]');
  const brandSelect=form.elements.brand,customBrandWrap=form.querySelector('#customBrandField'),customBrandInput=form.elements.customBrand;
  const syncBrandField=()=>{const custom=brandSelect.value==='อื่นๆ';customBrandWrap.hidden=!custom;customBrandInput.required=custom;};
  brandSelect.addEventListener('change',syncBrandField);syncBrandField();
  const showProgress=(buttonText,message)=>{
    submit.disabled=Boolean(buttonText);
    spinner.hidden=!buttonText;
    submitLabel.textContent=buttonText||'บันทึกข้อมูล';
    if(buttonText)submit.setAttribute('aria-busy','true');else submit.removeAttribute('aria-busy');
    status.textContent=message||'';
  };
  const staffGrid=form.querySelector('.staff-photo-grid');
  (Array.isArray(car.staffPhotos)?car.staffPhotos:[]).forEach((url,index)=>{const figure=document.createElement('figure'),image=document.createElement('img'),download=document.createElement('a');image.src=url;image.alt=`รูป/เอกสารภายในร้าน ${index+1}`;image.loading='lazy';download.className='quiet';download.href=url;download.download=carPhotoFilename(car.stock_id,index,url,'staff');download.textContent='ดาวน์โหลด';figure.append(image,download);staffGrid.append(figure);});
  const staffFiles=form.elements.staffNewPhotos;
  staffFiles.onchange=()=>{for(const file of staffFiles.files){const caption=document.createElement('small');caption.textContent=file.name;staffGrid.append(caption);}};
  form.querySelector('.quiet').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.onsubmit=async event=>{
    event.preventDefault();showProgress('กำลังบันทึก…','กำลังบันทึก อย่าปิด');
    try{
      const values=Object.fromEntries(new FormData(form));delete values.removePhoto;delete values.newPhotos;delete values.staffNewPhotos;values.brand=values.brand==='อื่นๆ'?String(values.customBrand||'').trim()||'อื่นๆ':values.brand;delete values.customBrand;
      const files=[...form.elements.newPhotos.files],removed=new Set([...form.querySelectorAll('[name="removePhoto"]:checked')].map(node=>Number(node.value)));
      const privateFiles=[...staffFiles.files];
      if(initialPhotos.length-removed.size+files.length>20)throw Error('รถหนึ่งคันเพิ่มภาพได้สูงสุด 20 รูป');
      if((Array.isArray(car.staffPhotos)?car.staffPhotos.length:0)+privateFiles.length>20)throw Error('รถหนึ่งคันเพิ่มรูปภายในร้านได้สูงสุด 20 รูป');
      if(values.registration_year){const registrationYear=Number(values.registration_year);if(!Number.isInteger(registrationYear)||registrationYear<2443||registrationYear>2643)throw Error('กรุณากรอกปีที่จดเป็น พ.ศ. ระหว่าง 2443 ถึง 2643');values.registration_year=registrationYear-543;}else delete values.registration_year;
      values.benefits=carBenefitOptions.filter(([key])=>values['benefit_'+key]==='1').map(([key])=>key);for(const [key] of carBenefitOptions)delete values['benefit_'+key];
      const numberValue=value=>Number(String(value||'').replace(/[\s,]/g,''));
      const entry={...car,...values,year:numberValue(values.year),mileage_km:numberValue(values.mileage_km),price_thb:numberValue(values.price_thb),photos:initialPhotos};
      delete entry.actual_price;delete entry.booking;delete entry.booked_name;delete entry.mine;delete entry.delivery_count;delete entry.is_clean;
      const saved=await fetch('/api/car',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({car:entry,previous_stock_id:car.stock_id})});
      if(!saved.ok)throw Error(saved.status===409?'รถถูกแก้ไขจากที่อื่นแล้ว กรุณาปิดหน้าต่างและเปิดใหม่':'บันทึกข้อมูลรถไม่สำเร็จ');
      let nextRevision=Number(car.revision)+1;
      if(removed.size||files.length){
        status.textContent=files.length?'กำลังบันทึก อย่าปิด · กำลังอัปโหลดรูปรถ':'กำลังบันทึก อย่าปิด · กำลังจัดการรูปรถ';
        const kept=initialPhotos.filter((_,i)=>!removed.has(i));
        const payload=new FormData();payload.append('stock_id',entry.stock_id);payload.append('revision',String(Number(car.revision)+1));payload.append('layout',JSON.stringify([...kept,...files.map(()=>null)]));
        for(const file of files)payload.append('photos',file);
        const result=await fetch('/api/car-photos',{method:'POST',body:payload});
        if(!result.ok){const detail=await result.json().catch(()=>({}));throw Error(detail.error||'บันทึกข้อมูลแล้ว แต่จัดการรูปไม่สำเร็จ กรุณาลองใหม่');}
        const photoResult=await result.json();nextRevision=photoResult.revision;entry.photos=photoResult.photos;delete entry.image_url;
      }
      car.revision=nextRevision;
      if(privateFiles.length){
        status.textContent='กำลังบันทึก อย่าปิด · กำลังอัปโหลดรูป/เอกสารภายในร้าน';
        const payload=new FormData();payload.append('stock_id',entry.stock_id);payload.append('revision',String(nextRevision));payload.append('collection','staffPhotos');
        for(const file of privateFiles)payload.append('photos',file);
        const result=await fetch('/api/car-photos',{method:'POST',body:payload});
        if(!result.ok){const detail=await result.json().catch(()=>({}));throw Error(detail.error||'บันทึกข้อมูลแล้ว แต่เพิ่มรูปภายในร้านไม่สำเร็จ');}
        const photoResult=await result.json();car.revision=photoResult.revision;entry.staffPhotos=photoResult.photos;
      }
      entry.revision=car.revision;
      status.textContent='บันทึกแล้ว · กำลังเปิดพรีวิวรถ';
      await start();
      dialog.close();notice.textContent='บันทึกข้อมูลรถและรูปภาพแล้ว';
      showCarDetails(entry,currentBranding.storeId,currentBranding.sellerId);
    }catch(error){showProgress('',error.message||'บันทึกไม่สำเร็จ');}
  };
  dialog.showModal();
}
async function start(){
  const user=document.querySelector('#session-user');
  try{
    const me=await api('me');
    if(me.admin){location.reload();return;}
    applyBranding(me);user.textContent=me.name+' · '+(me.storeName||'ทีมขาย');user.hidden=false;
    if(me.temporary)credentials(true);else await inventory();
  }
  catch(e){if(e.status===401){user.hidden=true;user.textContent='';credentials(false);}else notice.textContent='โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้า';}
}
bindFollowups(content,start);
(async()=>{if(routeStoreId){try{applyBranding(await api('store-brand?storeId='+encodeURIComponent(routeStoreId)));}catch{notice.textContent='ไม่พบร้านนี้หรือร้านถูกปิดใช้งาน';}}await start();})();
