import {catalogue,lineContactButton,carStatusLabel,financeEstimator,bindFinanceEstimator,vehicleColorOptions,registrationYearBE} from './catalogue.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const route=location.pathname.match(/^\/s\/([^/]+)\/inventory\/?$/);
const storeId=route?decodeURIComponent(route[1]):'';
const root=document.querySelector('#publicCars'),notice=document.querySelector('#publicNotice');
const benefitLabels={warranty_center:'วารันตีศูนย์คงเหลือ',insurance_class1:'ประกันภัยชั้น 1 คงเหลือ',maintenance_package:'แพ็กเกจเช็กระยะ/บำรุงรักษาคงเหลือ',roadside_assistance:'บริการช่วยเหลือฉุกเฉินคงเหลือ',tax_valid:'ภาษีรถยนต์ยังไม่หมดอายุ',compulsory_insurance:'พ.ร.บ. ยังไม่หมดอายุ',spare_key:'มีกุญแจสำรอง',service_history:'มีประวัติเข้าศูนย์/ใบเสร็จ',owners_manual:'มีคู่มือ/สมุดประจำรถ',original_accessories:'อุปกรณ์เดิมติดรถครบ'};
const banner=document.querySelector('.store-banner');
if(banner){
  const fallback=()=>{
    banner.closest('.hero')?.classList.remove('custom-banner');
    banner.remove();
  };
  banner.addEventListener('error',fallback,{once:true});
  if(banner.complete&&!banner.naturalWidth)fallback();
}
let cars=[];

const $=selector=>document.querySelector(selector);
const icons={
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M9 17h6',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 7 0 0 1 16 0',
  heart:'M12 21 4 13C-3 5 7 0 12 7 17 0 27 5 20 13Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0 M16 16l5 5',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  moon:'M21 14A9 9 0 0 1 10 3 9.2 9.2 0 1 0 21 14Z',
  filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sort:'M4 6h16M4 12h11M4 18h6',
  color:'M12 2C11 4 5 10 5 14a7 7 0 0 0 14 0c0-4-6-10-7-12ZM9 14q.1 2 2 3',
  check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M8 12l3 3 5-6',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
  meter:'M3 18a10 10 0 1 1 18 0H3ZM12 15l4-6M6 12l1 1m1-5 1 1m3-3v1m6 5-1 1',
  photo:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  fuel:'M3 21V4h11v17m-13 0h15M3 11h11m0 3h2q1 0 1 2 0 4 2 4t2-3V9l-4-4',
  gear:'M5 4v16M12 4v16M19 4v8H5',
  close:'M6 6l12 12M18 6 6 18',
  share:'M9 8l-4 0v13h14V8h-4M12 14V2M8 6l4-4 4 4',
};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const types={Sedan:'เก๋ง 4 ประตู',Pickup:'กระบะ',Hatchback:'แฮตช์แบ็ก',SUV:'SUV','2door':'เก๋ง 2 ประตู',Van:'รถตู้',Minivan:'มินิแวน',Compact:'รถเล็ก',Convertible:'เปิดประทุน',Other:'อื่นๆ'};
// Side profiles share a baseline. Shorter bodies have a shorter wheelbase.
const profiles={
  Sedan:[63,'M10 29H5Q3 29 3 27V22Q3 19 7 18L22 15L32 8Q35 6 40 6H48Q52 6 55 8L65 15L75 16Q77 16 77 19V27Q77 29 75 29H70 M27 16H58 M43 6V16 M47 21H50'],
  Pickup:[63,'M10 29H4Q2 29 2 27V23L4 22V16L19 13L25 5Q26 4 29 4H41V14H77V27Q77 29 75 29H70 M26 14H36 M34 19H37 M41 14V23'],
  Hatchback:[59,'M10 29H5Q3 29 3 26Q3 20 8 18L20 15Q27 8 34 6Q37 5 43 5H58Q61 5 63 8L71 17V26Q71 29 68 29H66 M27 16H64 M44 5V16 M48 21H51'],
  SUV:[63,'M10 29H5Q3 29 3 27V17Q3 15 6 15L22 13L31 4Q32 3 36 3H65Q68 3 69 6L75 15V23L77 24V28Q77 29 75 29H70 M27 14H68 M44 3V14 M58 3V14 M48 19H51'],
  '2door':[63,'M10 29H5Q3 29 3 26V23Q3 19 10 18L25 16Q33 8 44 8Q54 8 67 16H76L77 23L75 29H70 M31 17H52L57 14 M47 22H50'],
  Van:[63,'M10 29H5Q3 29 3 27V17L14 4Q15 3 18 3H73Q77 3 77 7V27Q77 29 75 29H70 M9 17H69 M28 3V17 M42 9V12 M59 9V12 M32 22H35'],
  Minivan:[63,'M10 29H5Q3 29 3 27V21Q3 18 7 17L16 15L28 5Q30 3 35 3H66Q71 3 72 8L76 24V27Q76 29 74 29H70 M22 16H67 M40 3V16 M55 3V16 M44 21H47'],
  Compact:[55,'M10 29H6Q3 29 3 26Q3 18 14 16L22 8Q26 4 32 4H44Q53 4 58 11L66 21V27Q66 29 62 29 M21 16H55 M38 4V16 M32 21H35'],
  Convertible:[63,'M10 29H5Q3 29 3 27V22Q3 19 10 18L23 16L31 7 M23 16H72Q76 16 76 20V27Q76 29 74 29H70 M39 16L42 10 M54 16L57 10 M44 21H47'],
  Other:[63,'M10 29H5Q3 29 3 27V21Q3 18 7 17L21 14Q30 6 41 6H48Q54 6 59 11L64 15L73 17Q77 18 77 22V27Q77 29 74 29H70 M28 16H56 M44 21H47']
};
function silhouette(type){
  const [rear,body]=profiles[type]||profiles.Other;
  const wheels=[17,rear].map(x=>`<circle cx="${x}" cy="29" r="7"/><circle cx="${x}" cy="29" r="1.65" fill="currentColor" stroke="none"/>`).join('');
  return `<svg class="profile" aria-hidden="true" viewBox="0 0 80 40"><g transform="translate(${(63-rear)/2} 0)"><path d="${body} M24 29H${rear-7}"/>${wheels}</g></svg>`;
}
const key='motoflow:favorites:'+storeId;
let favorites=new Set(), savedOnly=false, bodyType='';
try{favorites=new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch{}
const carName=c=>[c.model?.toLowerCase().startsWith(c.brand?.toLowerCase()+' ')?'':c.brand,c.model].filter(Boolean).join(' ');
const money=c=>'฿'+Number(c.price_thb||0).toLocaleString('th-TH');
const heart=c=>`<button class="heart" data-favorite="${esc(c.stock_id)}" aria-label="ถูกใจ ${esc(carName(c))}" aria-pressed="${favorites.has(c.stock_id)}">${icon('heart')}</button>`;
const tag=c=>`<span class="tag ${carStatusLabel(c)==='ปรับราคา'?'discount':esc(c.status)}">${esc(carStatusLabel(c))}</span>`;
function card(c,art,credit){
  return `<article class="vehicle">
    <div class="photo">${art}${tag(c)}${heart(c)}
      ${c.photos?.length?`<span class="counter">${icon('photo')} ${c.photos.length}</span>`:''}
    </div>${credit}
    <div class="info">
      <h3><button data-view-car="${esc(c.stock_id)}" aria-label="ดูรายละเอียด ${esc(carName(c))}"><span>${esc(carName(c))}</span></button></h3>
      ${c.variant?`<p>${esc(c.variant)}</p>`:''}
      <div class="spec"> <span>${icon('calendar')}${esc(c.year||'—')}</span><span>${icon('meter')}${Number(c.mileage_km||0).toLocaleString('th-TH')} กม.</span></div>
      <div class="price"><strong>${money(c)}</strong><small>${esc(c.stock_id)}</small></div>
    </div>
  </article>`;
}
function renderTypes(){
  const groups=['',...Object.keys(types).filter(t=>cars.some(c=>c.body_type===t))];
  $('#types').innerHTML=groups.map(t=>`<button data-type="${t}" aria-pressed="${bodyType===t}">${t?silhouette(t):icon('grid')}${types[t]||'ทุกประเภท'}</button>`).join('');
}
$('#types').onclick=e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  bodyType=btn.dataset.type;
  document.querySelectorAll('[data-type]').forEach(node=>node.setAttribute('aria-pressed',node===btn));
  draw();
};
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-favorite]');
  if(!btn)return;
  const id=btn.dataset.favorite;
  favorites.has(id)?favorites.delete(id):favorites.add(id);
  try{localStorage.setItem(key,JSON.stringify([...favorites]));}catch{}
  document.querySelectorAll('[data-favorite]').forEach(el=>el.setAttribute('aria-pressed',favorites.has(el.dataset.favorite)));
  if(savedOnly)draw();
});
function resetFilters(){
  document.querySelectorAll('#filters select, #carSearch').forEach(el=>el.value='');
  bodyType='';renderTypes();$('#types').scrollLeft=0;
  draw();
}
function showSaved(value){
  savedOnly=value;
  $('#home').setAttribute('aria-pressed',!value);
  $('#saved').setAttribute('aria-pressed',value);
  $('#resultTitle').textContent=value?'รถที่ถูกใจ':'รถทั้งหมด';
  resetFilters();
  if(value)$('#results').scrollIntoView();else window.scrollTo(0,0);
}
$('#home').onclick=()=>showSaved(false);
$('#saved').onclick=()=>showSaved(!savedOnly);
$('#clear').onclick=resetFilters;
$('#find').onclick=()=>{window.scrollTo(0,0);$('#carSearch').focus();};
$('#searchForm').onsubmit=e=>{e.preventDefault();$('#carSearch').blur();draw();$('#results').scrollIntoView();};
$('#filterButton').onclick=e=>{
  const btn=e.currentTarget;
  btn.setAttribute('aria-expanded',btn.getAttribute('aria-expanded')!=='true');
};



function applyBranding(store){
  const brand=document.querySelector('.brand'),name=brand.querySelector('.brand-name');
  const label=store.headerText||store.storeName;
  name.textContent=label||'MotoFlow';
  brand.classList.toggle('platform-brand',!label && !store.logoLightUrl && !store.logoDarkUrl);
  const theme=document.documentElement.dataset.theme==='dark'?'dark':'light';
  const logoUrl=theme==='dark'?store.logoDarkUrl:store.logoLightUrl;
  let logo=brand.querySelector('.tenant-logo');
  if(logoUrl){if(!logo){logo=document.createElement('img');logo.className='tenant-logo';logo.alt='';brand.querySelector('.brand-mark')?.replaceWith(logo);}logo.src=logoUrl;}
  else if(logo){const mark=document.createElement('span');mark.className='brand-mark';mark.setAttribute('aria-hidden','true');logo.replaceWith(mark);}
  document.title=`คลังรถ | ${store.storeName||'MotoFlow'}`;
}

function showDetails(car){
  const photos=Array.isArray(car.photos)&&car.photos.length?car.photos:(car.image_url?[car.image_url]:[]);
  const benefits=(Array.isArray(car.benefits)?car.benefits:[]).map(key=>benefitLabels[key]).filter(Boolean);
  let dialog=document.querySelector('#publicCarDetails');
  if(!dialog){dialog=document.createElement('dialog');dialog.id='publicCarDetails';dialog.className='car-details-dialog';document.body.append(dialog);}

  const bodyLabels={'2door':'รถเก๋ง 2 ประตู',Pickup:'รถกระบะ',Sedan:'รถเก๋ง 4 ประตู',Hatchback:'แฮชแบ็ค',SUV:'SUV',Convertible:'เปิดประทุน',Van:'รถตู้',Minivan:'มินิแวน',Compact:'รถเล็ก',Other:'อื่นๆ'};
  const conditionLabels={excellent:'ดีเยี่ยม',very_good:'ดีมาก',good:'ดี',fair:'พอใช้',poor:'แย่'};
  const fuelLabels={Diesel:'ดีเซล',Electric:'ไฟฟ้า',Any:'ใช้ได้ทุกประเภท',Hybrid:'ไฮบริด',Petrol:'เบนซิน',PlugInHybrid:'ปลั๊กอินไฮบริด',Other:'อื่นๆ'};
  const gearLabels={Manual:'เกียร์ธรรมดา',Automatic:'เกียร์อัตโนมัติ'};

  const specs=[
    ['calendar','ปี',car.year||'—'],['meter','เลขไมล์',Number(car.mileage_km||0).toLocaleString('th-TH')+' กม.'],
    ['gear','เกียร์',gearLabels[car.transmission]],['fuel','เชื้อเพลิง',fuelLabels[car.fuel]],['color','สี',car.color],
    ['grid','รูปแบบตัวถัง',bodyLabels[car.body_type]],['color','สีภายใน',car.interior_color],
    ['check','สภาพรถ',conditionLabels[car.condition]],['calendar','ปีที่จด (พ.ศ.)',registrationYearBE(car.registration_year)]
  ];
  dialog.setAttribute('aria-labelledby','carTitle');
  dialog.innerHTML=`<div class="detail-scroll">
    <div class="bar"><button class="car-detail-back" aria-label="กลับไปดูรถทั้งหมด">${icon('close')}</button>
      <span id="shareMessage" role="status"></span><button id="share" aria-label="แชร์รถ">${icon('share')}</button>${heart(car)}
    </div>
    <div class="layout">
      <section class="gallery">
        ${photos.length?`<div class="main-photo"><img id="publicCarMainPhoto" src="${esc(photos[0])}" alt="${esc(carName(car))}"><span class="counter">1 / ${photos.length}</span></div>
        ${photos.length>1?`<div class="thumbs">${photos.map((photo,index)=>`<button data-public-photo="${index}" aria-pressed="${index===0}" aria-label="ดูภาพที่ ${index+1}"><img src="${esc(photo)}" alt="" loading="lazy"></button>`).join('')}</div>`:''}`:'<div class="main-photo">ยังไม่มีภาพรถ</div>'}
      </section>
      <section class="copy">
        <div class="meta">${tag(car)} ${esc(car.stock_id)}</div>
        <h2 id="carTitle">${esc(carName(car))}</h2>${car.variant?`<p>${esc(car.variant)}</p>`:''}
        <h3>ข้อมูลรถ</h3>
        <dl>${specs.filter(([,label,value])=>value).map(([name,label,value])=>`<div><dt>${icon(name)}${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
        ${benefits.length||car.benefitNotes?`<section><h3>สิทธิประโยชน์และรายการที่เหลือ</h3>${benefits.length?`<ul>${benefits.map(label=>`<li>${esc(label)}</li>`).join('')}</ul>`:''}${car.benefitNotes?`<p>${esc(car.benefitNotes)}</p>`:''}</section>`:''}
        <h3>รายละเอียดรถ</h3><p class="description">${esc(car.details||'ยังไม่มีรายละเอียดเพิ่มเติม')}</p>
        ${financeEstimator(car)}
      </section>
    </div>
  </div>
  <div class="actions"><strong class="car-detail-price">${money(car)}</strong>${lineContactButton(window.carDStore?.lineUrl)}</div>`;
  dialog.querySelector('#share').onclick=async()=>{
    const link=new URL(location.href);
    link.searchParams.set('car',car.stock_id);
    try{
      if(navigator.share)await navigator.share({title:carName(car),url:link.href});
      else{await navigator.clipboard.writeText(link.href);$('#shareMessage').textContent='คัดลอกลิงก์แล้ว';}
    }catch(e){if(e.name!=='AbortError')window.prompt('คัดลอกลิงก์รถ',link.href);}
  };

  if(car.status!=='sold'){
    const box=document.createElement('details');
    box.className='car-interest';
    box.innerHTML=`<summary class="primary">สนใจคันนี้</summary><form>
      <label>ชื่อผู้ติดต่อ<input name="name" autocomplete="name" required maxlength="150"></label>
      <label>เบอร์โทรศัพท์<input name="phone" type="tel" autocomplete="tel" required maxlength="25"></label>
      <button class="primary">ส่งให้ร้านติดต่อกลับ</button></form><p role="status"></p>`;
    dialog.querySelector('.actions').append(box);
    box.ontoggle=()=>{if(box.open)box.querySelector('input')?.focus();};
    const form=box.querySelector('form'),message=box.querySelector('[role=status]');
    form.append(message);
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button');button.disabled=true;
      try{
        const response=await fetch('/api/car-interest',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...Object.fromEntries(new FormData(form)),storeId,car:car.stock_id,ref:new URLSearchParams(location.search).get('ref')||''})});
        if(!response.ok)throw Error((await response.json()).error||'ส่งข้อมูลไม่สำเร็จ');
        form.replaceWith(message);message.textContent='ส่งข้อมูลแล้ว ทีมงานจะติดต่อกลับตามเบอร์ที่แจ้งไว้';
      }catch(error){message.textContent=error.message;button.disabled=false;}
    };
  }
  dialog.querySelector('.car-detail-back').onclick=()=>dialog.close();
  const thumbs=[...dialog.querySelectorAll('[data-public-photo]')];
  let index=0;
  function selectPhoto(next){
    if(!thumbs[next])return;
    index=next;
    $('#publicCarMainPhoto').src=photos[index];
    $('.main-photo .counter').textContent=(index+1)+' / '+photos.length;
    thumbs.forEach((thumb,i)=>thumb.setAttribute('aria-pressed',i===index));
    const strip=$('.thumbs'),active=thumbs[index];
    strip.scrollLeft+=active.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-active.offsetWidth)/2;
  }
  thumbs.forEach((thumb,i)=>thumb.onclick=()=>selectPhoto(i));
  const stage=dialog.querySelector('.main-photo');
  let start;
  stage.ontouchstart=e=>{start=e.touches[0];};
  stage.ontouchend=e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    if(Math.abs(dx)>Math.max(42,Math.abs(dy)))selectPhoto(index-Math.sign(dx));
  };
  dialog.onkeydown=e=>{
    if(e.target.matches('input,textarea'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();selectPhoto(index+(e.key==='ArrowLeft'?-1:1));}
  };
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  bindFinanceEstimator(dialog,car);
  dialog.scrollTop=0;
  dialog.showModal();
}

function draw(){
  const search=document.querySelector('#carSearch').value.trim().toLocaleLowerCase();
  const colorSearch=document.querySelector('#carColorSearch').value.trim().toLocaleLowerCase();
  const status=document.querySelector('#carStatus').value;
  const priceSort=document.querySelector('#carPriceSort').value;
  const filtered=cars.filter(car=>(!savedOnly||favorites.has(car.stock_id))&&(!bodyType||car.body_type===bodyType)&&(!status||car.status===status)&&[car.stock_id,car.brand,car.model,car.variant,car.year].join(' ').toLocaleLowerCase().includes(search)&&(!colorSearch||[car.color,car.interior_color].join(' ').toLocaleLowerCase().includes(colorSearch)));
  document.querySelector('#carCount').textContent=`${filtered.length} คัน`;
  const active=!!(status||colorSearch||priceSort||search||bodyType);
  $('#clear').hidden=!active;
  $('#filterButton').classList.toggle('active',active);
  root.innerHTML=filtered.length?catalogue(filtered,false,true,false,priceSort,card):
    '<div class="empty">'+(active?'ไม่พบรถตามเงื่อนไขนี้<button>ล้างตัวกรอง</button>':savedOnly?'ยังไม่มีรถที่ถูกใจ<button>ดูรถทั้งหมด</button>':'ยังไม่มีรถในคลัง')+'</div>';
  const empty=root.querySelector('.empty button');
  if(empty)empty.onclick=active?resetFilters:()=>showSaved(false);
  root.querySelectorAll('[data-view-car]').forEach(button=>button.onclick=()=>{const car=cars.find(item=>item.stock_id===button.dataset.viewCar);if(car)showDetails(car);});
}

document.addEventListener('card-themechange',()=>{if(window.carDStore)applyBranding(window.carDStore);});
document.querySelector('#carColorSearch').insertAdjacentHTML('beforeend',Object.entries(vehicleColorOptions).map(([value,label])=>`<option value="${esc(value)}">${esc(label)}</option>`).join(''));
document.querySelector('#carSearch').addEventListener('input',draw);
document.querySelector('#carColorSearch').addEventListener('input',draw);
document.querySelector('#carStatus').addEventListener('change',draw);
document.querySelector('#carPriceSort').addEventListener('change',draw);
document.querySelector('#storeLogin').href='/s/'+encodeURIComponent(storeId);

async function start(){
  if(!storeId){notice.textContent='ไม่พบร้านนี้';root.replaceChildren();return;}
  try{
    const [brandResponse,carsResponse]=await Promise.all([fetch('/api/store-brand?storeId='+encodeURIComponent(storeId)),fetch('/api/public-cars?storeId='+encodeURIComponent(storeId))]);
    if(!brandResponse.ok||!carsResponse.ok)throw Error('ไม่พบร้านหรือไม่สามารถโหลดคลังรถได้');
    const brand=await brandResponse.json(),data=await carsResponse.json();
    window.carDStore=brand;cars=Array.isArray(data.cars)?data.cars:[];applyBranding(brand);renderTypes();draw();
    const sharedStockId=new URLSearchParams(location.search).get('car');
    if(sharedStockId){
      const car=cars.find(item=>item.stock_id===sharedStockId);
      if(car)showDetails(car);
      else notice.textContent='ไม่พบรถจากลิงก์นี้';
    }
  }catch(error){notice.textContent=error.message;root.textContent='โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';}
}
start();
