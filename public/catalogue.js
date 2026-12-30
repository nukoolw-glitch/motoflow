const modelPhotos = {
  "toyota yaris ativ": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2022_Toyota_Yaris_ATIV_Smart.png",
    "author": "Chanokchon",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/56/2022_Toyota_Yaris_ATIV_Smart.png/960px-2022_Toyota_Yaris_ATIV_Smart.png"
  },
  "honda civic": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2019-2021HondaCivicSedan.jpg",
    "author": "Bull-Doser",
    "license": "Public domain",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/13/2019-2021HondaCivicSedan.jpg/960px-2019-2021HondaCivicSedan.jpg"
  },
  "toyota corolla altis": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2020_Toyota_Corolla_Altis_petrol_version_front.jpg",
    "author": "LuvsMG481",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b0/2020_Toyota_Corolla_Altis_petrol_version_front.jpg/960px-2020_Toyota_Corolla_Altis_petrol_version_front.jpg"
  },
  "mazda mazda2": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2020_Mazda_2_Sedan_100th_Anniversary_Edition.jpg",
    "author": "Chanokchon",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/56/2020_Mazda_2_Sedan_100th_Anniversary_Edition.jpg/960px-2020_Mazda_2_Sedan_100th_Anniversary_Edition.jpg"
  },
  "honda hr-v": {
    "page": "https://commons.wikimedia.org/wiki/File%3AHonda_HR-V_e-hev_%282023%29.jpg",
    "author": "JoachimKohler-HB",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/77/Honda_HR-V_e-hev_%282023%29.jpg/960px-Honda_HR-V_e-hev_%282023%29.jpg"
  },
  "toyota fortuner": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2020_Toyota_Fortuner_2.4V.jpg",
    "author": "Chanokchon",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cf/2020_Toyota_Fortuner_2.4V.jpg/960px-2020_Toyota_Fortuner_2.4V.jpg"
  },
  "isuzu d-max": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2021_Isuzu_D-Max.jpg",
    "author": "Calreyn88",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/01/2021_Isuzu_D-Max.jpg/960px-2021_Isuzu_D-Max.jpg"
  },
  "bmw 320d": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2021_BMW_320d_M_Sport_MHEV_Auto.jpg",
    "author": "Calreyn88",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/2021_BMW_320d_M_Sport_MHEV_Auto.jpg/960px-2021_BMW_320d_M_Sport_MHEV_Auto.jpg"
  },
  "mercedes-benz c220d": {
    "page": "https://commons.wikimedia.org/wiki/File%3AMercedes-Benz_C_220d_AVANTGARDE_%28W206%29_front.jpg",
    "author": "Tokumeigakarinoaoshima",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/Mercedes-Benz_C_220d_AVANTGARDE_%28W206%29_front.jpg/960px-Mercedes-Benz_C_220d_AVANTGARDE_%28W206%29_front.jpg"
  },
  "mitsubishi pajero sport": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2442cc_2021_Mitsubishi_Pajero_Sport_facelift.jpg",
    "author": "QImaker",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/2442cc_2021_Mitsubishi_Pajero_Sport_facelift.jpg/960px-2442cc_2021_Mitsubishi_Pajero_Sport_facelift.jpg"
  },
  "ford ranger": {
    "page": "https://commons.wikimedia.org/wiki/File%3AFord_Ranger_4x2_Wildtrak_2021.jpg",
    "author": "Captainmorlypogi1959",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/08/Ford_Ranger_4x2_Wildtrak_2021.jpg/960px-Ford_Ranger_4x2_Wildtrak_2021.jpg"
  },
  "nissan almera": {
    "page": "https://commons.wikimedia.org/wiki/File%3A2021_Nissan_Almera_1.0_Turbo_white_front_view_in_Brunei.jpg",
    "author": "AIMHO'S REBELLION 8490s",
    "license": "CC BY-SA 4.0",
    "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/2021_Nissan_Almera_1.0_Turbo_white_front_view_in_Brunei.jpg/960px-2021_Nissan_Almera_1.0_Turbo_white_front_view_in_Brunei.jpg"
  }
};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const colors = {'ขาว':'#e0e6ed','ดำ':'#495364','เทา':'#909ca7','แดง':'#ce4350','น้ำเงิน':'#3f6fad','เงิน':'#b1bbc7','ส้ม':'#d97d3f'};
const labels = {available:'พร้อมขาย',reserved:'จองแล้ว',sold:'ขายแล้ว'};
export const vehicleColorOptions={'ขาว':'ขาว','ขาวมุก':'ขาวมุก','ดำ':'ดำ','ดำด้าน':'ดำด้าน','เทา':'เทา','เทาเข้ม':'เทาเข้ม','เงิน':'เงิน','แดง':'แดง','น้ำเงิน':'น้ำเงิน','น้ำตาล':'น้ำตาล','ทอง':'ทอง','เขียว':'เขียว','เหลือง':'เหลือง','ส้ม':'ส้ม','ม่วง':'ม่วง','อื่นๆ':'อื่นๆ'};
const priceReductionTime = car => car.status==='available' && Number.isFinite(car.priceReducedAt) ? car.priceReducedAt : 0;
export const carStatusLabel = car => priceReductionTime(car) ? 'ปรับราคา' : labels[car.status];
function carArt(car,index){
  const suv=car.body_type==='SUV', pickup=car.body_type==='Pickup';
  const roof=pickup?'M80 64 Q95 30 121 29 L165 29 L177 64':suv?'M70 64 L92 32 Q98 25 117 25 L209 27 Q224 27 232 59':'M71 64 Q101 39 119 37 Q151 28 184 38 L220 62';
  const glass=pickup?'M91 59 L108 36 L134 35 L134 59 Z M140 35 L159 35 L169 59 L140 59 Z':suv?'M82 59 L99 33 L139 32 L139 59 Z M145 32 L181 33 L185 59 L145 59 Z M188 33 L209 34 L220 58 L192 59 Z':'M85 60 Q108 42 125 40 L144 38 L142 59 Z M151 38 Q173 36 185 42 L206 59 L149 59 Z';
  const id='finish'+index;
  const wheels=[66,228].map(x=>`<g transform="translate(${x} 85)"><circle r="18" fill="#161a21"/><circle r="12" fill="#a9b3bd" stroke="#3e4550" stroke-width="2"/>${[0,60,120,180,240,300].map(a=>`<path d="M-2 -3 L-3 -10 L2 -11 L2 -3Z" fill="#48505c" transform="rotate(${a})"/>`).join('')}<circle r="3" fill="#d6dde4"/></g>`).join('');
  return `<svg viewBox="0 0 300 115" role="img" aria-label="ภาพประกอบประเภทรถ"><defs><linearGradient id="${id}" x2=".18" y2="1"><stop stop-color="#fff"/><stop offset=".38" stop-color="${colors[car.color]||'#829eb6'}"/><stop offset=".76" stop-color="${colors[car.color]||'#829eb6'}"/><stop offset="1" stop-color="#46525f"/></linearGradient></defs><ellipse cx="149" cy="102" rx="132" ry="4" fill="#172337" opacity=".13"/><path d="${roof} Z" fill="url(#${id})" stroke="#626d78"/><path d="${glass}" fill="#334452" stroke="#8b9baa"/><path d="M18 79 Q21 67 40 64 L78 58 L154 60 L219 58 L261 59 Q271 60 275 70 L277 83 Q275 91 251 92 L38 92 Q14 90 18 79Z" fill="url(#${id})" stroke="#606b76"/><path d="M28 74 Q117 65 257 64 M91 83 L201 82" fill="none" stroke="white" opacity=".6"/><path d="M19 77 L28 71 L42 70 L36 75Z" fill="#effaff"/><path d="M260 65 L272 66 L273 71 L259 70Z" fill="#ae3448"/><path d="M144 64 L143 84 M151 66 h8 M104 66 h8" stroke="#5c646e" fill="none"/>${wheels}</svg>`;
}
export function bookingExpiryLabel(value){
  return String(value ?? '').replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');
}
export function catalogue(cars,admin,publicView=false,staffEdit=false,priceSort='',renderPublicCard){
  if(!cars.length)return '<p class="muted">ไม่พบรถในคลังตามเงื่อนไขนี้</p>';
  const inputOrder=new Map(cars.map((car,index)=>[car,index]));
  const byRecent=(a,b)=>{
    if(publicView&&!a.receivedDay&&!b.receivedDay)return inputOrder.get(a)-inputOrder.get(b);
    return String(b.receivedDay||'').localeCompare(String(a.receivedDay||'')) || String(b.stock_id||'').localeCompare(String(a.stock_id||''),undefined,{numeric:true});
  };
  const sortedCars=[...cars].sort((a,b)=>{
    if(priceSort==='low-to-high')return Number(a.price_thb||0)-Number(b.price_thb||0)||byRecent(a,b);
    if(priceSort==='high-to-low')return Number(b.price_thb||0)-Number(a.price_thb||0)||byRecent(a,b);
    return byRecent(a,b);
  });
  return '<div class="car-grid">'+sortedCars.map((c,index)=>{
    const id=escape(c.stock_id);
    const reference = modelPhotos[(c.brand+' '+c.model).trim().toLowerCase()];
    const uploadedPhoto=Array.isArray(c.photos)&&c.photos.find(value=>typeof value==='string');
    const ownPhoto = !!uploadedPhoto || /^https:\/\//i.test(c.image_url || '');
    const photo = uploadedPhoto || (ownPhoto ? c.image_url : reference?.url);
    const art = photo ? `<img src="${escape(photo)}" alt="${ownPhoto?'ภาพรถในสต็อก':'ภาพตัวอย่างรุ่น'} ${escape(c.brand+' '+c.model)}" loading="lazy" referrerpolicy="no-referrer">` : carArt(c,index);
    const credit = reference && !ownPhoto ? `<small class="photo-credit">ภาพตัวอย่างรุ่น · <a href="${escape(reference.page)}" target="_blank" rel="noopener noreferrer">${escape(reference.author)} · ${reference.license}</a></small>` : '';
    if(publicView && renderPublicCard)return renderPublicCard(c,art,credit);
    const action=publicView?'':admin||staffEdit?`<button class="quiet" data-edit="${id}">แก้ไขรถ</button>`:c.mine && c.status!=='sold'?`<label>สถานะรถ<select aria-label="สถานะรถ ${id}" data-car-status="${id}" data-rev="${Number(c.revision)}">${Object.entries(labels).filter(([key])=>key!=='sold').map(([key,label])=>`<option value="${key}" ${key===c.status?'selected':''}>${label}</option>`).join('')}</select></label>`:c.status==='available'?`<button class="primary" data-reserve="${id}">จองรถ</button>`:'';
    return `<article class="stock-card panel"><div class="line"><small>${id}</small><span class="tag ${priceReductionTime(c)?'price-adjusted':escape(c.status)}">${escape(carStatusLabel(c))}</span></div><h2>${escape(c.brand)} ${escape(c.model)}</h2><small>${escape(c.variant)}</small><div class="car-art ${photo ? 'has-photo' : ''}">${art}</div>${credit}<strong class="car-price">฿${Number(c.price_thb).toLocaleString('th-TH')}</strong><div class="car-spec"><span>ปี ${escape(c.year)}</span><span>${Number(c.mileage_km).toLocaleString('th-TH')} กม.</span></div>${!publicView&&c.vehicle_manager?`<small class="vehicle-manager">ผู้ดูแลรถ: ${escape(c.vehicle_manager)}</small>`:''}${!publicView&&c.booked_name?'<small><span class="booking-owner">ผู้จอง '+escape(c.booked_name)+'</span></small>':''}${!publicView&&c.status==='reserved'&&c.booking?`<small>ลูกค้า ${escape(c.booking.customer)} · มัดจำ ฿${Number(c.booking.deposit).toLocaleString('th-TH')}<br>หมดอายุ ${escape(bookingExpiryLabel(c.booking.expires))}</small>`:''}<button class="quiet car-detail-trigger" data-view-car="${id}">ดูรายละเอียด${Array.isArray(c.photos)&&c.photos.length?` · ${c.photos.length} รูป`:''}</button>${action}${!publicView&&!admin&&c.status!=='sold'?`<button class="quiet" data-referral="${id}">แชร์ลิงก์ของฉัน</button>`:''}${!publicView&&Number.isInteger(c.delivery_count)?`<button class="primary" data-delivery="${id}">เช็กลิสต์ส่งมอบ · ${c.delivery_count}/4</button>`:''}${!publicView?`<button class="quiet" data-vehicle-history="${id}">ประวัติรถ</button>`:''}${!publicView&&c.status!=='sold'?`<button class="primary" data-sell="${id}">ปิดการขาย</button>`:''}${!publicView&&admin&&c.status==='available'&&!c.booking?`<button class="danger car-delete-button" data-delete-car="${id}" data-revision="${Number(c.revision)||0}">ลบรถ</button>`:''}</article>`;
  }).join('')+'</div>';
}

export const carBenefitOptions=[['warranty_center','วารันตีศูนย์คงเหลือ'],['insurance_class1','ประกันภัยชั้น 1 คงเหลือ'],['maintenance_package','แพ็กเกจเช็กระยะ/บำรุงรักษาคงเหลือ'],['roadside_assistance','บริการช่วยเหลือฉุกเฉินคงเหลือ'],['tax_valid','ภาษีรถยนต์ยังไม่หมดอายุ'],['compulsory_insurance','พ.ร.บ. ยังไม่หมดอายุ'],['spare_key','มีกุญแจสำรอง'],['service_history','มีประวัติเข้าศูนย์/ใบเสร็จ'],['owners_manual','มีคู่มือ/สมุดประจำรถ'],['original_accessories','อุปกรณ์เดิมติดรถครบ']];
export function lineContactButton(value){
  if(!value)return '';
  try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port||!['line.me','lin.ee','www.line.me'].includes(url.hostname))return '';}catch{return '';}
  return `<a class="line-contact-button" href="${escape(value)}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true" class="line-contact-icon">LINE</span><span>ติดต่อทาง LINE</span></a>`;
}
export function carPhotoFilename(stockId,index,url,label='photo'){
  let extension='jpg';
  try{extension=new URL(url,location.origin).pathname.match(/\.(jpe?g|png|webp)$/i)?.[1]?.replace('jpeg','jpg').toLowerCase()||'jpg';}catch{}
  const safeId=String(stockId||'car').replace(/[^a-z0-9_-]/gi,'_');
  return `${safeId}-${label}-${index+1}.${extension}`;
}
export function registrationYearBE(year){
  const value=Number(year);
  return Number.isInteger(value)&&value>=1900&&value<=2100?value+543:'';
}
export function showCarDetails(car,currentStoreId,sellerId,lineUrl=''){
  if(!car)return;
  const photos=Array.isArray(car.photos)&&car.photos.length?car.photos:(car.image_url?[car.image_url]:[]);
  let dialog=document.querySelector('#carDetailsDialog');
  if(!dialog){dialog=document.createElement('dialog');dialog.id='carDetailsDialog';dialog.className='car-details-dialog';document.body.append(dialog);}
  const benefits=Array.isArray(car.benefits)?car.benefits:[];
  const benefitDetails=benefits.map(id=>carBenefitOptions.find(([key])=>key===id)?.[1]).filter(Boolean);
  const bodyLabels={'2door':'รถเก๋ง 2 ประตู',Pickup:'รถกระบะ',Sedan:'รถเก๋ง 4 ประตู',Hatchback:'แฮชแบ็ค',SUV:'SUV',Convertible:'เปิดประทุน',Van:'รถตู้',Minivan:'มินิแวน',Compact:'รถเล็ก',Other:'อื่นๆ'};
  const conditionLabels={excellent:'ดีเยี่ยม',very_good:'ดีมาก',good:'ดี',fair:'พอใช้',poor:'แย่'};
  const fuelLabels={Diesel:'ดีเซล',Electric:'ไฟฟ้า',Any:'ใช้ได้ทุกประเภท',Hybrid:'ไฮบริด',Petrol:'เบนซิน',PlugInHybrid:'ปลั๊กอินไฮบริด',Other:'อื่นๆ'};
  const gearLabels={Manual:'เกียร์ธรรมดา',Automatic:'เกียร์อัตโนมัติ'};
  const extraSpecs=[['รูปแบบตัวถัง',bodyLabels[car.body_type]],['สีภายใน',car.interior_color],['สภาพรถ',conditionLabels[car.condition]],['น้ำมันเชื้อเพลิง',fuelLabels[car.fuel]],['เกียร์',gearLabels[car.transmission]]].filter(([,value])=>value).map(([label,value])=>`<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('');
  dialog.innerHTML=`<div class="car-details-layout"><section class="car-detail-gallery">${photos.length?`<img class="car-detail-main-photo" id="carDetailMainPhoto" src="${escape(photos[0])}" alt="${escape(car.brand+' '+car.model)}"><div class="car-detail-download-row"><a class="quiet" data-download-car-photo href="${escape(photos[0])}" download="${escape(carPhotoFilename(car.stock_id,0,photos[0]))}">ดาวน์โหลดรูปนี้</a>${photos.length>1?'<button type="button" class="quiet" data-download-all-car-photos>ดาวน์โหลดรูปทั้งหมด</button>':''}</div><small class="car-download-status" data-car-download-status role="status" aria-live="polite"></small>${photos.length>1?`<div class="car-detail-thumbs">${photos.map((photo,index)=>`<button type="button" data-detail-photo="${index}" aria-pressed="${index===0}" aria-label="ดูภาพที่ ${index+1}"><img src="${escape(photo)}" alt="" loading="lazy"></button>`).join('')}</div>`:''}`:'<div class="car-detail-no-photo">ยังไม่มีภาพรถ</div>'}</section><section class="car-detail-copy"><div class="car-detail-actions">${currentStoreId?'<button type="button" class="quiet" data-share-car>คัดลอกหน้านี้ส่งให้ลูกค้า</button>':''}<button type="button" class="car-detail-close" aria-label="ปิดรายละเอียด">×</button></div><p class="car-share-status" role="status"></p><input type="url" data-share-url aria-label="URL รายละเอียดรถ" readonly hidden><small>${escape(car.stock_id)}</small><h2>${escape(car.brand+' '+car.model)}</h2><p class="car-detail-variant">${escape(car.variant||'')}</p>${car.vehicle_manager?`<p class="vehicle-manager">ผู้ดูแลรถ: ${escape(car.vehicle_manager)}</p>`:''}<strong class="car-detail-price">฿${Number(car.price_thb||0).toLocaleString('th-TH')}</strong>${lineContactButton(lineUrl)}${financeEstimator(car)}<dl><div><dt>ปี</dt><dd>${escape(car.year||'—')}</dd></div>${car.registration_year?`<div><dt>ปีที่จด (พ.ศ.)</dt><dd>${registrationYearBE(car.registration_year)}</dd></div>`:''}<div><dt>เลขไมล์</dt><dd>${Number(car.mileage_km||0).toLocaleString('th-TH')} กม.</dd></div><div><dt>วันที่รถเข้า</dt><dd>${escape(car.receivedDay||'—')}</dd></div></dl>${benefitDetails.length||car.benefitNotes?`<section class="car-detail-benefits"><h3>สิทธิประโยชน์และรายการที่เหลือ</h3>${benefitDetails.length?`<ul>${benefitDetails.map(item=>`<li>${escape(item)}</li>`).join('')}</ul>`:''}${car.benefitNotes?`<p>${escape(car.benefitNotes)}</p>`:''}</section>`:''}<dl>${extraSpecs}</dl><h3>รายละเอียดรถ</h3><p class="car-detail-description">${escape(car.details||'ยังไม่มีรายละเอียดเพิ่มเติม')}</p>${car.staffNote?`<section class="car-staff-note-preview"><h3>หมายเหตุ (เฉพาะเจ้าหน้าที่)</h3><p>${escape(car.staffNote)}</p></section>`:''}</section></div>`;
  if(Array.isArray(car.staffPhotos)&&car.staffPhotos.length){
    const section=document.createElement('section');section.className='car-staff-photos-preview';
    const heading=document.createElement('h3');heading.textContent='รูป/เอกสารภายในร้าน (เฉพาะเจ้าหน้าที่)';section.append(heading);
    const grid=document.createElement('div');grid.className='staff-photo-grid';
    car.staffPhotos.forEach((url,index)=>{const figure=document.createElement('figure');const image=document.createElement('img');image.src=url;image.alt=`รูป/เอกสารภายในร้าน ${index+1}`;image.loading='lazy';const download=document.createElement('a');download.className='quiet';download.href=url;download.download=carPhotoFilename(car.stock_id,index,url,'staff');download.textContent='ดาวน์โหลด';download.setAttribute('aria-label',`ดาวน์โหลดรูปหรือเอกสารภายใน ${index+1}`);figure.append(image,download);grid.append(figure);});
    section.append(grid);dialog.querySelector('.car-detail-copy').append(section);
  }
  dialog.querySelector('.car-detail-close').onclick=()=>dialog.close();
  bindFinanceEstimator(dialog,car);
  const shareButton=dialog.querySelector('[data-share-car]');
  if(shareButton)shareButton.onclick=async ()=>{
    const url=new URL('/s/'+encodeURIComponent(currentStoreId)+'/inventory',location.origin);
    url.searchParams.set('car',car.stock_id);
    if(sellerId)url.searchParams.set('ref',sellerId);
    const status=dialog.querySelector('.car-share-status');
    const input=dialog.querySelector('[data-share-url]');
    try{
      await navigator.clipboard.writeText(url.href);
      input.hidden=true;
      status.textContent='';
      sparkle(shareButton);
    }catch{
      input.value=url.href;
      input.hidden=false;
      status.textContent='เลือกคัดลอก URL ด้านล่าง';
      input.focus();
      input.select();
    }
  };
  const downloadAllButton=dialog.querySelector('[data-download-all-car-photos]');
  if(downloadAllButton)downloadAllButton.onclick=()=>{
    const status=dialog.querySelector('[data-car-download-status]');
    let started=0;
    for(let index=0;index<photos.length;index++){
      const link=document.createElement('a');
      try{
        link.href=photos[index];
        link.download=carPhotoFilename(car.stock_id,index,photos[index]);
        link.style.position='fixed';
        link.style.left='-10000px';
        document.body.append(link);
        link.click();
        started++;
      }catch{}
      finally{link.remove();}
    }
    status.textContent=started===photos.length
      ?`ส่งคำสั่งดาวน์โหลดครบ ${started} รูปแล้ว · หาก Chrome ถาม ให้เลือกอนุญาตดาวน์โหลดหลายไฟล์`
      :`ส่งคำสั่งได้ ${started}/${photos.length} รูป กรุณาลองใหม่`;
  };
  dialog.querySelectorAll('[data-detail-photo]').forEach(button=>button.onclick=()=>{const index=Number(button.dataset.detailPhoto),image=dialog.querySelector('#carDetailMainPhoto'),download=dialog.querySelector('[data-download-car-photo]');image.src=photos[index];download.href=photos[index];download.download=carPhotoFilename(car.stock_id,index,photos[index]);dialog.querySelectorAll('[data-detail-photo]').forEach(thumb=>thumb.setAttribute('aria-pressed',String(thumb===button)));});
  dialog.showModal();
}

export function financeEstimator(car){
  return `<section class="finance-estimator" aria-labelledby="financeTitle"><div class="finance-estimator-head"><div><strong id="financeTitle">คำนวณค่างวดคร่าวๆ</strong><small>ปรับราคา เงินดาวน์ และดอกเบี้ยได้ · คิดดอกเบี้ยคงที่ (Flat)</small><small class="finance-vat-note">ค่างวดที่แสดงรวม VAT 7% แล้ว</small></div></div><div class="finance-input-grid"><label>ราคารถ (บาท)<input data-finance-price type="number" min="0" step="1000" value="${Number(car.price_thb||0)}"></label><label>เงินดาวน์ (บาท)<input data-finance-down type="number" min="0" step="1000" value="${Math.round(Number(car.price_thb||0)*.1)}"></label><label>ดอกเบี้ย (%/ปี)<input data-finance-rate type="number" min="0" max="20" step="0.1" value="5.5"></label></div><p class="finance-principal" data-finance-principal aria-live="polite"></p><div class="finance-terms" aria-live="polite">${[48,60,72].map(months=>`<article class="finance-term"><span>${months} เดือน</span><strong data-finance-month="${months}">—</strong><small data-finance-total="${months}"></small></article>`).join('')}</div><small class="finance-disclaimer">ตัวเลขประเมินเบื้องต้น ไม่รวมค่าธรรมเนียม ประกัน และเงื่อนไขเฉพาะของแต่ละไฟแนนซ์</small><button type="button" class="quiet" data-copy-finance>คัดลอกสรุปค่างวด</button><small role="status" data-copy-status></small><textarea aria-label="สรุปค่างวดสำหรับคัดลอก" data-copy-text readonly hidden></textarea></section>`;
}

export function bindFinanceEstimator(dialog,car){
  const priceInput=dialog.querySelector('[data-finance-price]');
  const downInput=dialog.querySelector('[data-finance-down]');
  const rateInput=dialog.querySelector('[data-finance-rate]');
  const copyStatus=dialog.querySelector('[data-copy-status]');
  const copyText=dialog.querySelector('[data-copy-text]');
  const updateFinance=()=>{
    copyStatus.textContent='';
    copyText.hidden=true;
    const price=Math.max(0,Number(priceInput.value)||0);
    const down=Math.min(price,Math.max(0,Number(downInput.value)||0));
    const rate=Math.min(20,Math.max(0,Number(rateInput.value)||0));
    const principal=Math.max(0,price-down);
    dialog.querySelector('[data-finance-principal]').textContent=`ยอดจัดประมาณ ฿${principal.toLocaleString('th-TH')}`;
    const lines=[
      [car.brand,car.model,car.variant,car.year].filter(Boolean).join(' ')+' · '+car.stock_id,
      `ราคารถ ฿${price.toLocaleString('th-TH')} · เงินดาวน์ ฿${down.toLocaleString('th-TH')}`,
      `ยอดจัด ฿${principal.toLocaleString('th-TH')} · ดอกเบี้ยคงที่ ${rate}% ต่อปี`
    ];
    for(const months of [48,60,72]){
      const beforeVat=Math.round((principal+principal*rate/100*months/12)/months);
      const payment=Math.round(beforeVat*1.07);
      const vat=payment-beforeVat;
      lines.push(`${months} งวด × ฿${payment.toLocaleString('th-TH')} / เดือน (รวม VAT 7%: ฿${beforeVat.toLocaleString('th-TH')} + ฿${vat.toLocaleString('th-TH')})`);
      dialog.querySelector(`[data-finance-month="${months}"]`).textContent=`฿${payment.toLocaleString('th-TH')} / เดือน`;
      dialog.querySelector(`[data-finance-total="${months}"]`).textContent=`ยอดชำระรวม ฿${(payment*months).toLocaleString('th-TH')}`;
    }
    lines.push(dialog.querySelector('.finance-disclaimer').textContent);
    copyText.value=lines.join('\n');
  };
  const copyButton=dialog.querySelector('[data-copy-finance]');
  copyButton.onclick=async ()=>{
    updateFinance();
    try{
      await navigator.clipboard.writeText(copyText.value);
      sparkle(copyButton);
    }catch{
      copyText.hidden=false;
      copyText.focus();
      copyText.select();
      copyStatus.textContent='เลือกข้อความไว้แล้ว กดคัดลอกได้เลย';
    }
  };
  [priceInput,downInput,rateInput].forEach(input=>input.addEventListener('input',updateFinance));
  updateFinance();
}

  function sparkle(button){
    button.classList.remove('share-copied');
    void button.offsetWidth; // Restart the animation even on consecutive clicks.
    button.classList.add('share-copied');
  }
