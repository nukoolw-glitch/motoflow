import {preparePWA,installApp,isIOS,isStandalone} from './pwa.js';
async function api(path,body){
  const response=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const result=await response.json();if(!response.ok){const error=Error(result.error||'ทำรายการไม่สำเร็จ');error.expired=result.expired;throw error;}return result;
}
const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
export async function mountNotifications(container,storeId){
  container.innerHTML=`<h2>แจ้งเตือนลูกค้าสนใจรถ</h2><p>เมื่อลูกค้ากรอกข้อมูลจากหน้ารวมรถ ระบบจะแจ้งเตือนไปยังเครื่องของผู้ดูแลร้านที่เปิดรับไว้ แตะแจ้งเตือนเพื่อเปิด CRM</p><p class="muted">เบอร์มือถือเป็นข้อมูลติดต่อร้าน การแจ้งเตือนผูกกับเครื่องที่กดอนุญาต ไม่ได้ส่งเป็น SMS</p><div class="notification-actions"><button type="button" class="quiet" data-install>เพิ่มไอคอนบนมือถือ</button><button type="button" class="primary" data-enable disabled>เปิดรับแจ้งเตือนเครื่องนี้</button><button type="button" class="quiet" data-test disabled>ทดสอบแจ้งเตือน</button><button type="button" class="quiet" data-disable disabled>ปิดรับเครื่องนี้</button></div><p data-status role="status" aria-live="polite">กำลังตรวจสอบการแจ้งเตือน…</p><p data-help class="muted">iPhone / iPad: iOS 16.4 ขึ้นไป เพิ่มไปยังหน้าจอโฮม แล้วเปิดจากไอคอนก่อนกดเปิดรับแจ้งเตือน<br>Android: ใช้ Chrome เพิ่มแอปลงหน้าจอหลัก แล้วอนุญาตการแจ้งเตือน</p><div data-pending></div>`;
  const status=container.querySelector('[data-status]'),enable=container.querySelector('[data-enable]'),disable=container.querySelector('[data-disable]'),test=container.querySelector('[data-test]');
  const install=container.querySelector('[data-install]');
  install.onclick=async()=>{status.textContent=await installApp();};
  let registration,config,subscribed=false;
  const supported='serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  async function refresh(){
    config=await api('push-config');
    if(!config.ready){status.textContent='ระบบแจ้งเตือนยังไม่พร้อมใช้งาน';return;}
    if(isIOS()&&!isStandalone()){status.textContent='เพิ่มไอคอนบนหน้าจอโฮม แล้วเปิดแอปจากไอคอนก่อนเปิดรับแจ้งเตือน';return;}
    if(!supported){status.textContent='เบราว์เซอร์นี้ไม่รองรับแจ้งเตือน กรุณาเปิดด้วย Safari บน iPhone หรือ Chrome บน Android';return;}
    registration=await preparePWA(storeId);
    if(!registration.active)await new Promise((resolve,reject)=>{const worker=registration.installing||registration.waiting;if(!worker){reject(Error('เตรียมแอปไม่สำเร็จ กรุณารีเฟรช'));return;}const timer=setTimeout(()=>reject(Error('เตรียมแอปไม่สำเร็จ กรุณารีเฟรช')),10000);worker.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(timer);resolve();}});});
    const subscription=await registration.pushManager.getSubscription();
    subscribed=!!subscription&&(await api('push-status',{endpoint:subscription.endpoint})).subscribed;
    enable.disabled=subscribed||Notification.permission==='denied';disable.disabled=!subscribed;test.disabled=!subscribed;
    status.textContent=Notification.permission==='denied'?'การแจ้งเตือนถูกบล็อก กรุณาเปิดสิทธิ์ในตั้งค่ามือถือหรือเบราว์เซอร์':subscribed?`เปิดรับแจ้งเตือนเครื่องนี้แล้ว · บัญชีนี้เปิดรับ ${config.devices} เครื่อง`:'ยังไม่ได้เปิดรับแจ้งเตือนเครื่องนี้';
    const pending=container.querySelector('[data-pending]');
    pending.replaceChildren();
    if(config.pending){pending.innerHTML='<p>มีแจ้งเตือนที่ยังส่งไม่สำเร็จ (ลองใหม่หลัง 1 นาที) <button type="button" class="quiet">ลองส่งที่ค้าง</button></p>';pending.querySelector('button').onclick=async()=>{try{await api('push-retry',{});await refresh();}catch(error){status.textContent=error.message;}};}
  }
  enable.onclick=async()=>{
    enable.disabled=true;
    try{
      // Permission is requested directly from the tap, before any network call.
      const permission=await Notification.requestPermission();
      if(permission!=='granted')throw Error('ยังไม่ได้อนุญาตการแจ้งเตือน');
      let subscription=await registration.pushManager.getSubscription();
      const expected=decode(config.publicKey);
      if(subscription&&!subscribed){await subscription.unsubscribe();subscription=null;}
      if(subscription){const actual=new Uint8Array(subscription.options.applicationServerKey||[]);if(actual.length!==expected.length||actual.some((b,i)=>b!==expected[i])){await subscription.unsubscribe();subscription=null;}}
      subscription=subscription||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:expected});
      await api('push-subscribe',{endpoint:subscription.endpoint});await refresh();
    }catch(error){status.textContent=error.message;enable.disabled=false;}
  };
  disable.onclick=async()=>{disable.disabled=true;try{const subscription=await registration.pushManager.getSubscription();if(subscription){await api('push-unsubscribe',{endpoint:subscription.endpoint});await subscription.unsubscribe();}await refresh();}catch(error){status.textContent=error.message;disable.disabled=false;}};
  test.onclick=async()=>{test.disabled=true;try{const subscription=await registration.pushManager.getSubscription();if(!subscription)throw Error('กรุณาเปิดรับแจ้งเตือนอีกครั้ง');await api('push-test',{endpoint:subscription.endpoint});status.textContent='ส่งทดสอบแล้ว ตรวจที่ศูนย์การแจ้งเตือนของมือถือ หากยังไม่เห็น ให้ตรวจโหมดห้ามรบกวนและสิทธิ์แจ้งเตือน';}catch(error){if(error.expired)await refresh();status.textContent=error.message;}finally{test.disabled=!subscribed;}};
  try{await refresh();}catch(error){status.textContent=error.message;}
}
export async function unregisterCurrentPush(storeId){
  if(!('serviceWorker' in navigator)||!storeId)return;
  const registration=await navigator.serviceWorker.getRegistration('/s/'+encodeURIComponent(storeId)+'/');
  const subscription=await registration?.pushManager.getSubscription();
  if(subscription){try{await api('push-unsubscribe',{endpoint:subscription.endpoint});}finally{await subscription.unsubscribe();}}
}
