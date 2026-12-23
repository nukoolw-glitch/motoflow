self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
// No offline caching of account data, customer records or photographs.
self.addEventListener('push',event=>{
  event.waitUntil(self.registration.showNotification('MotoFlow · แจ้งเตือนจากร้าน',{
    body:'มีรายการแจ้งเตือนใหม่ แตะเพื่อเปิด CRM และตรวจสอบลูกค้าที่สนใจรถ',
    icon:'/app-icon-192.png?v=motoflow',badge:'/app-icon-192.png?v=motoflow',tag:'card-interest',
    data:{url:self.registration.scope+'#crm'}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const url=self.registration.scope+'#crm';
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const current=windows.find(client=>client.url.startsWith(self.registration.scope));
    if(current){await current.navigate(url);return current.focus();}
    return self.clients.openWindow(url);
  })());
});
