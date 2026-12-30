import {readStoreBackup,restoreStoreBackup} from './backup.js';
const root=document.querySelector('#stores'),msg=document.querySelector('#createMessage');
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
import {shortcuts} from './workspace.js';
shortcuts([['dashboard','ภาพรวม','.super-top'],['add','สร้างร้าน','#createSection'],['store','รายชื่อร้าน','#storeDirectory'],['restore','กู้คืน','#restoreSection']]);
let pendingRestore=null;
async function api(path,body){const response=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'ทำรายการไม่สำเร็จ');return data;}
let state={stores:[],admins:[]};

function draw(){
  document.querySelector('#storeTotals').textContent=`${state.stores.length} ร้าน · ผู้ดูแลร้าน ${state.admins.length} บัญชี`;
  root.innerHTML=state.stores.length?state.stores.map(store=>{
    const admins=state.admins.filter(admin=>admin.store_id===store.id);
    const base=`${location.origin}/s/${encodeURIComponent(store.id)}`;
    const inventoryUrl=base+'/inventory';
    return `<article class="store-row">
      <div><div class="store-name">${esc(store.name)}</div><div class="store-meta">สร้างเมื่อ ${esc(String(store.created_at||'').slice(0,10)||'—')} · ${Number(store.users||0)} บัญชี</div></div>
      <div class="store-admins"><strong>ผู้ดูแลร้าน ${admins.length}</strong><br>${admins.map(admin=>`<div class="manager">
        <span>${esc(admin.name)} · @${esc(admin.username||'ไม่มีบัญชี')}${admin.disabled?' (ปิดใช้งาน)':''}</span>
        ${admin.username?`<details><summary>ตั้งรหัสผ่านใหม่</summary>
          <form data-password-form="${esc(admin.id)}" data-store="${esc(store.id)}">
            <label>รหัสผ่านใหม่ของ @${esc(admin.username)}<input name="password" type="password" autocomplete="new-password" required minlength="8" pattern="[a-z0-9]{8,128}" title="ใช้เฉพาะ a–z และ 0–9 จำนวน 8–128 ตัว" maxlength="128" placeholder="a–z หรือ 0–9 จำนวน 8–128 ตัว"></label>
            <label>ยืนยันรหัสผ่านใหม่<input name="confirm" type="password" autocomplete="new-password" required maxlength="128"></label>
            <button class="primary">บันทึกรหัสผ่าน</button>
          </form></details><span role="status"></span>`:''}
        <button type="button" class="quiet" data-delete-admin="${esc(admin.id)}" data-store="${esc(store.id)}">ลบผู้ดูแลร้าน</button>
        <span role="status"></span>
      </div>`).join('')||'ยังไม่มีผู้ดูแลร้าน' }</div>
      <div class="store-meta"><strong>URL เข้าสู่ระบบร้าน</strong><a class="store-url" href="${esc(base)}" target="_blank" rel="noopener">${esc(base)}</a><button type="button" class="copy-store-url" data-store-url="${esc(base)}">คัดลอก URL Login</button><strong class="public-url-title">หน้ารวมรถสำหรับลูกค้า</strong><a class="store-url" href="${esc(inventoryUrl)}" target="_blank" rel="noopener">${esc(inventoryUrl)}</a><button type="button" class="copy-store-url" data-store-url="${esc(inventoryUrl)}">คัดลอกลิงก์หน้ารวมรถ</button><small class="store-id">รหัสร้าน: ${esc(store.id)}</small></div>
      <div class="store-actions">${store.disabled===2?'<span class="deletion-state">ลบยังไม่เสร็จ · ร้านถูกระงับแล้ว</span>':`<button class="quiet" data-add-admin="${esc(store.id)}">＋ เพิ่มแอดมิน</button>`}<button type="button" class="danger" data-delete-store="${esc(store.id)}">${store.disabled===2?'ลองลบต่อ':'ลบร้านถาวร'}</button></div>
      <template><form class="inline-admin" data-admin-form="${esc(store.id)}" autocomplete="off"><input name="name" required maxlength="100" placeholder="ชื่อผู้ดูแล"><input name="username" required pattern="[A-Za-z0-9._\\-]{3,40}" placeholder="Username"><input name="password" autocomplete="new-password" type="password" required minlength="8" pattern="[a-z0-9]{8,128}" title="ใช้เฉพาะ a–z และ 0–9 จำนวน 8–128 ตัว" maxlength="128" placeholder="a–z หรือ 0–9 จำนวน 8–128 ตัว"><button class="primary">สร้างบัญชี</button><span class="admin-message" role="status"></span></form></template>
    </article>`;
  }).join(''):'ยังไม่มีร้าน';
  root.querySelectorAll('[data-delete-store]').forEach(button=>button.onclick=()=>openDeleteStore(state.stores.find(store=>store.id===button.dataset.deleteStore)));
  root.querySelectorAll('[data-delete-admin]').forEach(button=>button.onclick=async()=>{
    const store=state.stores.find(item=>item.id===button.dataset.store);
    const admin=state.admins.find(item=>item.id===button.dataset.deleteAdmin && item.store_id===store.id);
    const account=admin.username?`${admin.name} (@${admin.username})`:admin.name;
    const lastAdmin=!admin.disabled && !state.admins.some(item=>item.store_id===store.id && item.id!==admin.id && !item.disabled);
    const warning=lastAdmin?' หลังลบ ร้านนี้จะไม่มีผู้ดูแลที่ใช้งานได้':'';
    if(!window.confirm(`ลบผู้ดูแล ${account} ออกจากร้าน “${store.name}” หรือไม่? บัญชีนี้จะหมดสิทธิ์เข้าร้านทันที${warning}`))return;
    button.disabled=true;
    try{
      await api('store-admin-delete',{storeId:store.id,adminId:admin.id});
      await load();
    }catch(error){button.nextElementSibling.textContent=error.message;button.disabled=false;}
  });
  root.querySelectorAll('[data-password-form]').forEach(form=>{
    const details=form.closest('details'), message=details.nextElementSibling;
    const {password,confirm}=form.elements;
    details.ontoggle=()=>{if(!details.open)form.reset();};
    form.onsubmit=async event=>{
      event.preventDefault();
      if(password.value!==confirm.value){message.textContent='รหัสผ่านทั้งสองช่องไม่ตรงกัน';confirm.focus();return;}
      const button=form.querySelector('button');
      button.disabled=true;
      message.textContent='กำลังบันทึก…';
      try{
        await api('store-admin-password',{adminId:form.dataset.passwordForm,storeId:form.dataset.store,password:password.value});
        form.reset();details.open=false;
        message.textContent='ตั้งรหัสผ่านใหม่แล้ว';
      }catch(error){message.textContent=error.message;}
      finally{button.disabled=false;}
    };
  });
  root.querySelectorAll('[data-add-admin]').forEach(button=>{
    button.setAttribute('aria-expanded','false');
    button.onclick=()=>{
      const row=button.closest('.store-row'), existing=row.querySelector('.inline-admin');
      if(existing){existing.remove();button.setAttribute('aria-expanded','false');return;}
      row.append(row.querySelector('template').content.cloneNode(true));
      const form=row.querySelector('.inline-admin');
      form.onsubmit=addAdmin;
      button.setAttribute('aria-expanded','true');
      form.elements.name.focus();
    };
  });
  root.querySelectorAll('[data-store-url]').forEach(button=>button.onclick=async()=>{try{await navigator.clipboard.writeText(button.dataset.storeUrl);button.textContent='คัดลอกแล้ว';setTimeout(()=>button.textContent=button.dataset.storeUrl.endsWith('/inventory')?'คัดลอกลิงก์หน้ารวมรถ':'คัดลอก URL Login',1600);}catch{window.prompt('คัดลอก URL ร้านนี้',button.dataset.storeUrl);}});

}

function openDeleteStore(store){
  const dialog=document.createElement('dialog');
  dialog.className='delete-store-dialog';
  dialog.innerHTML=`<form><h2>ลบร้านถาวร</h2><p>ร้าน <strong>${esc(store.name)}</strong></p><p>บัญชีผู้ใช้ รถ รูปภาพ ลูกค้า และประวัติทั้งหมดของร้านจะถูกลบถาวรและกู้คืนไม่ได้ ร้านจะหยุดใช้งานทันทีที่เริ่มลบ</p><p>หากลบไม่เสร็จ สามารถกด “ลองลบต่อ” ได้ แม้ปิดหน้านี้ไปแล้ว</p><label>พิมพ์ชื่อร้านให้ตรงเพื่อยืนยัน<input name="confirmName" autocomplete="off" required aria-label="ชื่อร้านยืนยันการลบ"></label><p role="status" aria-live="polite"></p><div class="delete-actions"><button type="button" class="quiet" data-close>ยกเลิก</button><button type="submit" class="danger" disabled>ยืนยันลบร้านถาวร</button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),input=form.elements.confirmName,submit=form.querySelector('[type=submit]'),close=form.querySelector('[data-close]'),status=form.querySelector('[role=status]');
  let busy=false,started=false;
  input.oninput=()=>submit.disabled=busy||input.value!==store.name;
  close.onclick=()=>dialog.close();
  dialog.oncancel=event=>{if(busy)event.preventDefault();};
  dialog.onclose=()=>{dialog.remove();if(started)load();};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy||input.value!==store.name)return;
    busy=true;started=true;submit.disabled=true;close.disabled=true;input.readOnly=true;
    status.textContent='กำลังเริ่มลบร้าน…';
    try{
      for(let step=0;step<200;step++){
        const result=await api('store-delete',{storeId:store.id,confirmName:input.value});
        if(result.done){dialog.close();msg.textContent=`ลบร้าน ${store.name} ถาวรแล้ว`;return;}
        status.textContent=result.message||'กำลังลบข้อมูล…';
        if(result.retryAfter)await new Promise(resolve=>setTimeout(resolve,result.retryAfter*1000));
      }
      status.textContent='ยังมีงานค้าง กดลองลบต่อเพื่อดำเนินการ';
    }catch(error){status.textContent=error.message+' หากการเชื่อมต่อขาดหาย กดลองลบต่อได้อย่างปลอดภัย';}
    finally{busy=false;submit.disabled=false;submit.textContent='ลองลบต่อ';close.disabled=false;close.textContent='ปิด';}
  };
  dialog.showModal();input.focus();
}

async function addAdmin(event){
  event.preventDefault();
  const form=event.currentTarget, button=form.querySelector('button');
  button.disabled=true;
  try{
    await api('store-admin',{...Object.fromEntries(new FormData(form)),storeId:form.dataset.adminForm});
    form.reset();
    await load();
  }catch(error){form.querySelector('.admin-message').textContent=error.message;}
  finally{button.disabled=false;}
}

async function load(){root.textContent='กำลังโหลด…';try{state=await api('stores');draw();}catch(error){root.textContent=error.message;}}
document.querySelector('#createStore').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;msg.textContent='';try{const result=await api('stores',Object.fromEntries(new FormData(form)));msg.textContent=`สร้างร้าน ${result.storeName} และบัญชี @${result.admin.username} แล้ว`;form.reset();await load();}catch(error){msg.textContent=error.message;}finally{button.disabled=false;}};
document.querySelector('#refreshStores').onclick=load;
const restoreFile=document.querySelector('#restoreFile'),restoreName=document.querySelector('#restoreName'),restoreButton=document.querySelector('#restoreButton'),restoreSummary=document.querySelector('#restoreSummary'),restoreStatus=document.querySelector('#restoreStatus');
restoreFile.onchange=async()=>{
  pendingRestore=null;restoreName.value='';restoreName.disabled=true;restoreButton.disabled=true;restoreSummary.textContent='';restoreStatus.textContent='';
  const file=restoreFile.files?.[0];if(!file)return;
  restoreStatus.textContent='กำลังตรวจไฟล์ ZIP…';
  try{
    pendingRestore=await readStoreBackup(file);
    const backup=pendingRestore.backup,counts=backup.tables;
    restoreSummary.textContent=`ร้าน ${backup.storeName} · สำรองเมื่อ ${new Date(backup.createdAt).toLocaleString('th-TH')} · รถ ${counts.inventory?.length||0} คัน · ลูกค้า ${counts.crm_leads?.length||0} ราย · รูป/โลโก้ ${backup.fileKeys.length} ไฟล์ · มีซอร์สโค้ดเว็บ`;
    restoreName.disabled=false;restoreName.placeholder=backup.storeName;restoreButton.disabled=true;restoreStatus.textContent='ตรวจไฟล์ผ่านแล้ว พิมพ์ชื่อร้านให้ตรงเพื่อเปิดปุ่มกู้คืน';
  }catch(error){restoreStatus.textContent=error.message||'อ่านไฟล์สำรองไม่สำเร็จ';}
};
restoreName.oninput=()=>restoreButton.disabled=!pendingRestore||restoreName.value!==pendingRestore.backup.storeName;
restoreButton.onclick=async()=>{
  if(!pendingRestore||restoreName.value!==pendingRestore.backup.storeName)return;
  const name=pendingRestore.backup.storeName;
  if(!window.confirm(`กู้คืนร้าน “${name}” หรือไม่? ข้อมูลปัจจุบันของร้านนี้จะถูกแทนที่ด้วยข้อมูลในไฟล์สำรอง`))return;
  restoreButton.disabled=true;restoreFile.disabled=true;restoreName.disabled=true;restoreStatus.textContent='กำลังเตรียมกู้คืน… อย่าปิดหน้านี้';
  try{
    const result=await restoreStoreBackup({...pendingRestore,confirmName:restoreName.value,onProgress:({phase,complete,total})=>{restoreStatus.textContent=`กำลังกู้คืน${phase} ${complete}/${total}… อย่าปิดหน้านี้`;}});
    restoreStatus.textContent=`กู้คืนเสร็จแล้ว · ${result.rows} รายการ · ${result.files} ไฟล์`;await load();
  }catch(error){restoreStatus.textContent=error.message||'กู้คืนไม่สำเร็จ ไฟล์เดิมยังใช้ลองกู้คืนต่อได้';restoreButton.disabled=false;restoreName.disabled=false;}
  finally{restoreFile.disabled=false;}
};
load();
