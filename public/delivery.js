const escape=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export async function openDelivery(id,refresh){
  const dialog=document.createElement('dialog');
  dialog.innerHTML=`<h2>เช็กลิสต์ส่งมอบ · ${escape(id)}</h2><div class="delivery-body">กำลังโหลด…</div><p role="status"></p><button class="quiet" type="button">ปิด</button>`;
  document.body.append(dialog);
  let changed=false;
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();if(changed)refresh().catch(()=>{});};
  dialog.showModal();
  const content=dialog.querySelector('.delivery-body'),message=dialog.querySelector('[role=status]');
  async function load(){
    const response=await fetch('/api/delivery?id='+encodeURIComponent(id));
    if(!response.ok)throw Error();
    const data=await response.json();
    const done=data.items.filter(item=>item.done).length;
    content.innerHTML=`<p>${escape(data.customer)} · นัดส่งมอบ ${escape(data.date)}<br>ยอดหลังหักมัดจำ ฿${Number(data.remaining).toLocaleString('th-TH')}</p><strong>เสร็จแล้ว ${done}/${data.items.length} รายการ</strong>`+
      data.items.map(item=>{
        const owners=new Map([['admin','แอดมิน'],...data.people.map(p=>[p.id,p.name]),[item.owner,item.ownerName]]);
        return `<div class="delivery-row"><label><input type="checkbox" data-key="${item.key}" ${item.done?'checked':''} ${item.canEdit?'':'disabled'}> ${item.label}</label>${data.admin?`<label>ผู้รับผิดชอบ <select data-key="${item.key}">${[...owners].map(([key,name])=>`<option value="${escape(key)}" ${key===item.owner?'selected':''}>${escape(name)}</option>`).join('')}</select></label>`:`<small>ผู้รับผิดชอบ · ${escape(item.ownerName)}</small>`}</div>`;
      }).join('');
    content.onchange=async e=>{
      const target=e.target,item=data.items.find(i=>i.key===target.dataset.key);
      if(!item)return;
      content.inert=true;
      try{
        const r=await fetch('/api/delivery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,item:item.key,revision:item.revision,owner:target.tagName==='SELECT'?target.value:item.owner,done:target.type==='checkbox'?target.checked:item.done})});
        changed ||= r.ok;message.textContent=r.ok?'บันทึกแล้ว':'บันทึกไม่ได้ กรุณาตรวจสอบข้อมูลล่าสุด';
        await load();
      }catch{content.textContent='โหลดข้อมูลไม่สำเร็จ กรุณาปิดแล้วเปิดรายการอีกครั้ง';}
      finally{content.inert=false;}
    };
  }
  try{await load();}catch{content.textContent='โหลดเช็กลิสต์ไม่สำเร็จ';}
}
