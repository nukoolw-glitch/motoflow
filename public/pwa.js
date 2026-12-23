let installPrompt=null;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
export const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
export const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export async function preparePWA(storeId){
  if(!storeId)return null;
  const base='/s/'+encodeURIComponent(storeId)+'/';
  let manifest=document.querySelector('link[rel=manifest]');
  if(!manifest){manifest=document.createElement('link');manifest.rel='manifest';document.head.append(manifest);}
  manifest.href=base+'manifest.webmanifest';
  if('serviceWorker' in navigator)return navigator.serviceWorker.register(base+'push-worker.js',{scope:base,updateViaCache:'none'});
  return null;
}
export async function installApp(){
  if(isStandalone())return 'เปิดจากไอคอนเว็บแอปแล้ว';
  if(installPrompt){const prompt=installPrompt;installPrompt=null;await prompt.prompt();const result=await prompt.userChoice;return result.outcome==='accepted'?'เพิ่มแอปแล้ว เปิดจากไอคอนบนมือถือเพื่อเปิดรับแจ้งเตือน':'ยังไม่ได้เพิ่มแอป สามารถทำใหม่ได้';}
  return isIOS()?'เปิดลิงก์ร้านใน Safari แล้วแตะ แชร์ → เพิ่มไปยังหน้าจอโฮม → เพิ่ม จากนั้นเปิดไอคอนของร้าน':'เปิดเมนู ⋮ ของเบราว์เซอร์ แล้วเลือก ติดตั้งแอป หรือ เพิ่มลงในหน้าจอหลัก จากนั้นเปิดไอคอนของร้าน';
}
const match=location.pathname.match(/^\/s\/([^/]+)\/?$/);
if(match)preparePWA(decodeURIComponent(match[1])).catch(()=>{});
