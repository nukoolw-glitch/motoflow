import {catalogue,lineContactButton,carStatusLabel,financeEstimator,bindFinanceEstimator,vehicleColorOptions,registrationYearBE} from './catalogue.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const route=location.pathname.match(/^\/s\/([^/]+)\/inventory\/?$/);
const storeId=route?decodeURIComponent(route[1]):'';
const root=document.querySelector('#publicCars'),notice=document.querySelector('#publicNotice');
const benefitLabels={warranty_center:'วารันตีศูนย์คงเหลือ',insurance_class1:'ประกันภัยชั้น 1 คงเหลือ',maintenance_package:'แพ็กเกจเช็กระยะ/บำรุงรักษาคงเหลือ',roadside_assistance:'บริการช่วยเหลือฉุกเฉินคงเหลือ',tax_valid:'ภาษีรถยนต์ยังไม่หมดอายุ',compulsory_insurance:'พ.ร.บ. ยังไม่หมดอายุ',spare_key:'มีกุญแจสำรอง',service_history:'มีประวัติเข้าศูนย์/ใบเสร็จ',owners_manual:'มีคู่มือ/สมุดประจำรถ',original_accessories:'อุปกรณ์เดิมติดรถครบ'};
let cars=[];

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
  const status=carStatusLabel(car)||'ไม่ระบุสถานะ';
  const bodyLabels={'2door':'รถเก๋ง 2 ประตู',Pickup:'รถกระบะ',Sedan:'รถเก๋ง 4 ประตู',Hatchback:'แฮชแบ็ค',SUV:'SUV',Convertible:'เปิดประทุน',Van:'รถตู้',Minivan:'มินิแวน',Compact:'รถเล็ก',Other:'อื่นๆ'};
  const conditionLabels={excellent:'ดีเยี่ยม',very_good:'ดีมาก',good:'ดี',fair:'พอใช้',poor:'แย่'};
  const fuelLabels={Diesel:'ดีเซล',Electric:'ไฟฟ้า',Any:'ใช้ได้ทุกประเภท',Hybrid:'ไฮบริด',Petrol:'เบนซิน',PlugInHybrid:'ปลั๊กอินไฮบริด',Other:'อื่นๆ'};
  const gearLabels={Manual:'เกียร์ธรรมดา',Automatic:'เกียร์อัตโนมัติ'};
  const extraSpecs=[['รูปแบบตัวถัง',bodyLabels[car.body_type]],['สีภายใน',car.interior_color],['สภาพรถ',conditionLabels[car.condition]],['น้ำมันเชื้อเพลิง',fuelLabels[car.fuel]],['เกียร์',gearLabels[car.transmission]]].filter(([,value])=>value).map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('');
  dialog.innerHTML=`<div class="car-details-layout"><section class="car-detail-gallery"><div class="car-detail-topbar"><button type="button" class="car-detail-back">ดูรถทั้งหมด</button></div>${photos.length?`<img class="car-detail-main-photo" id="publicCarMainPhoto" src="${esc(photos[0])}" alt="${esc(car.brand+' '+car.model)}">${photos.length>1?`<div class="car-detail-thumbs">${photos.map((photo,index)=>`<button type="button" data-public-photo="${index}" aria-pressed="${index===0}" aria-label="ดูภาพที่ ${index+1}"><img src="${esc(photo)}" alt="" loading="lazy"></button>`).join('')}</div>`:''}`:'<div class="car-detail-no-photo">ยังไม่มีภาพรถ</div>'}</section><section class="car-detail-copy"><small>${esc(car.stock_id)}</small><h2>${esc(car.brand+' '+car.model)}</h2><p class="car-detail-variant">${esc(car.variant||'')}</p><span class="tag ${status==='ปรับราคา'?'price-adjusted':esc(car.status)}">${esc(status)}</span><strong class="car-detail-price">฿${Number(car.price_thb||0).toLocaleString('th-TH')}</strong>${lineContactButton(window.carDStore?.lineUrl)}${financeEstimator(car)}<dl><div><dt>ปี</dt><dd>${esc(car.year||'—')}</dd></div>${car.registration_year?`<div><dt>ปีที่จด (พ.ศ.)</dt><dd>${registrationYearBE(car.registration_year)}</dd></div>`:''}<div><dt>เลขไมล์</dt><dd>${Number(car.mileage_km||0).toLocaleString('th-TH')} กม.</dd></div>${car.color?`<div><dt>สี</dt><dd>${esc(car.color)}</dd></div>`:''}</dl><dl>${extraSpecs}</dl>${benefits.length||car.benefitNotes?`<section class="car-detail-benefits"><h3>สิทธิประโยชน์และรายการที่เหลือ</h3>${benefits.length?`<ul>${benefits.map(label=>`<li>${esc(label)}</li>`).join('')}</ul>`:''}${car.benefitNotes?`<p>${esc(car.benefitNotes)}</p>`:''}</section>`:''}<h3>รายละเอียดรถ</h3><p class="car-detail-description">${esc(car.details||'ยังไม่มีรายละเอียดเพิ่มเติม')}</p></section></div>`;
  if(car.status!=='sold'){
    const box=document.createElement('details');
    box.className='car-interest';
    box.innerHTML=`<summary class="primary">สนใจคันนี้</summary><form>
      <label>ชื่อผู้ติดต่อ<input name="name" autocomplete="name" required maxlength="150"></label>
      <label>เบอร์โทรศัพท์<input name="phone" type="tel" autocomplete="tel" required maxlength="25"></label>
      <button class="primary">ส่งให้ร้านติดต่อกลับ</button></form><p role="status"></p>`;
    dialog.querySelector('.car-detail-price').after(box);
    const form=box.querySelector('form'),message=box.querySelector('[role=status]');
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button');button.disabled=true;
      try{
        const response=await fetch('/api/car-interest',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...Object.fromEntries(new FormData(form)),storeId,car:car.stock_id,ref:new URLSearchParams(location.search).get('ref')||''})});
        if(!response.ok)throw Error((await response.json()).error||'ส่งข้อมูลไม่สำเร็จ');
        form.remove();message.textContent='ส่งข้อมูลแล้ว ทีมงานจะติดต่อกลับตามเบอร์ที่แจ้งไว้';
      }catch(error){message.textContent=error.message;button.disabled=false;}
    };
  }
  dialog.querySelector('.car-detail-back').onclick=()=>dialog.close();
  dialog.querySelectorAll('[data-public-photo]').forEach(button=>button.onclick=()=>{dialog.querySelector('#publicCarMainPhoto').src=photos[Number(button.dataset.publicPhoto)];dialog.querySelectorAll('[data-public-photo]').forEach(thumb=>thumb.setAttribute('aria-pressed',String(thumb===button)));});
  bindFinanceEstimator(dialog,car);
  dialog.scrollTop=0;
  dialog.showModal();
}

function draw(){
  const search=document.querySelector('#carSearch').value.trim().toLocaleLowerCase();
  const colorSearch=document.querySelector('#carColorSearch').value.trim().toLocaleLowerCase();
  const status=document.querySelector('#carStatus').value;
  const priceSort=document.querySelector('#carPriceSort').value;
  const filtered=cars.filter(car=>(!status||car.status===status)&&[car.stock_id,car.brand,car.model,car.variant,car.year].join(' ').toLocaleLowerCase().includes(search)&&(!colorSearch||[car.color,car.interior_color].join(' ').toLocaleLowerCase().includes(colorSearch)));
  document.querySelector('#carCount').textContent=`${filtered.length} คัน`;
  root.innerHTML=catalogue(filtered,false,true,false,priceSort);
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
    window.carDStore=brand;cars=Array.isArray(data.cars)?data.cars:[];applyBranding(brand);draw();
    const sharedStockId=new URLSearchParams(location.search).get('car');
    if(sharedStockId){
      const car=cars.find(item=>item.stock_id===sharedStockId);
      if(car)showDetails(car);
      else notice.textContent='ไม่พบรถจากลิงก์นี้';
    }
  }catch(error){notice.textContent=error.message;root.textContent='โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';}
}
start();
