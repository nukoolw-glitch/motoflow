const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const activityLabels={followup:'ติดตามผล',call:'โทรศัพท์',chat:'แชต / LINE',visit:'นัดดูรถ',quote:'ส่งใบเสนอราคา',other:'อื่นๆ'};
export function historyList(lead){
  return (lead.history||[]).slice().reverse().map(h=>{
    const date=new Date(h.at);
    const when=Number.isNaN(date.valueOf())?'':date.toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'});
    return `<article class="timeline-entry"><div class="timeline-meta"><strong>${esc(activityLabels[h.type]||'ติดตามผล')}</strong><time datetime="${esc(h.at)}">${esc(when)}</time></div><p>${esc(h.result)}${h.next?' · นัดถัดไป '+esc(h.next):''}</p><small>บันทึกโดย ${esc(h.by||'ทีมขาย')}</small></article>`;
  }).join('');
}
export function pageOf(items,requested){
  const pages=Math.max(1,Math.ceil(items.length/10));
  const page=Math.min(pages,Math.max(1,requested));
  return {page,pages,items:items.slice((page-1)*10,page*10)};
}
export function pager({page,pages}){
  if(pages<2)return '';
  return `<div class="list-pager"><button type="button" class="quiet" data-step="-1" ${page===1?'disabled':''}>ก่อนหน้า</button><span>หน้า ${page} / ${pages}</span><button type="button" class="quiet" data-step="1" ${page===pages?'disabled':''}>ถัดไป</button></div>`;
}
let groups,renderRow,searchText;
const titles={overdue:'งานค้างเกินนัด',due:'ครบกำหนดวันนี้',later:'นัดถัดไปและยังไม่นัด'};
function taskPage(group,number,query=''){
  const term=query.trim().toLocaleLowerCase();
  const list=term?groups[group].filter(l=>searchText(l).includes(term)):groups[group];
  const result=pageOf(list,number);
  return `<div data-task-page="${result.page}">${result.items.map(renderRow).join('')||'<p class="muted">ไม่มีรายการ</p>'}${pager(result)}</div>`;
}
export function taskList(leads,cars,member){
  const day=today();
  const open=leads.filter(l=>!['won','lost'].includes(l.stage)).sort((a,b)=>(a.followup||'9999').localeCompare(b.followup||'9999'));
  function row(l){
    const c=cars.find(c=>c.stock_id===l.car);
    const dueNow=l.followup && l.followup<=day;
    const overdueDays=l.followup&&l.followup<day?Math.floor((Date.parse(day+'T00:00:00Z')-Date.parse(l.followup+'T00:00:00Z'))/86400000):0;
    const complete=dueNow ? `<form class="complete-follow" data-follow="${esc(l.id)}" data-revision="${Number(l.revision)}"><input type="hidden" name="result" value="ติดตามแล้ว"><input type="hidden" name="next" value=""><button class="quiet" aria-label="ติดตามแล้ว · ${esc(l.name)}">ติดตามแล้ว</button><span role="status"></span></form>` : '';
    const dueLabel=overdueDays?`${l.followup} · ค้าง ${overdueDays} วัน`:l.followup||'ยังไม่นัด';
    const contact=l.phone?`<a class="task-call" href="tel:${esc(String(l.phone).replace(/[^+\d]/g,''))}">โทร ${esc(l.phone)}</a>`:'';
    return `<div class="follow-row${overdueDays?' is-overdue':''}"><details class="task"><summary><b>${esc(l.name)}</b> · ${esc(c?c.brand+' '+c.model:'ยังไม่เลือกรถ')}<br><small>${esc(dueLabel)}${member?' · '+esc(member(l.assignee)):''}</small></summary><p>${esc([l.channel,l.note].filter(Boolean).join(' · '))}</p>${contact}<form data-follow="${esc(l.id)}" data-revision="${l.revision}"><label>ผลการติดตาม<textarea name="result" required maxlength="3000" placeholder="สรุปสิ่งที่คุยหรือผลการติดตาม"></textarea></label><label>นัดครั้งถัดไป (ถ้ามี)<input type="date" name="next" min="${day}"></label><button class="primary">บันทึกผลและนัดต่อ</button><span role="status"></span></form>${historyList(l)}</details>${complete}</div>`;
  }
  const overdue=open.filter(l=>l.followup && l.followup<day),due=open.filter(l=>l.followup===day),later=open.filter(l=>!l.followup || l.followup>day);
  groups={overdue,due,later};
  renderRow=row;
  const models=new Map(cars.map(c=>[c.stock_id,c.brand+' '+c.model]));
  searchText=l=>[l.name,models.get(l.car),member?.(l.assignee)].join(' ').toLocaleLowerCase();
  function preview(group,empty){
    const list=groups[group];
    return `<h3>${titles[group]} · ${list.length}</h3>${list.slice(0,3).map(row).join('')||`<small>${empty}</small>`}${list.length>3?`<button class="quiet task-more" data-all-tasks="${group}">ดู${titles[group]}ทั้งหมด (${list.length})</button>`:''}`;
  }
  return `<section class="panel tasks"><h2>${member?'งานติดตามของทีม':'งานของฉันวันนี้'}</h2>${preview('overdue','ไม่มีงานเกินนัด')}${preview('due','ไม่มีนัดวันนี้')}<details data-later><summary>${titles.later} · ${later.length}</summary><div data-task-list="later">${taskPage('later',1)}</div></details></section>`;
}
export function bindFollowups(container,refresh){
  function showAll(group,page=1,query=''){
    const dialog=document.createElement('dialog');
    dialog.className='all-tasks';
    dialog.setAttribute('aria-label',titles[group]);
    dialog.innerHTML=`<header class="heading"><h2>${titles[group]} · ${groups[group].length}</h2><button class="quiet" data-back>กลับ</button></header><input type="search" aria-label="ค้นหางานติดตาม" placeholder="ค้นหาชื่อลูกค้าหรือรุ่นรถ"><div data-task-list="${group}"></div>`;
    const list=dialog.querySelector('[data-task-list]'),input=dialog.querySelector('input');
    input.value=query;
    list.innerHTML=taskPage(group,page,query);
    input.oninput=()=>{list.innerHTML=taskPage(group,1,input.value);};
    dialog.querySelector('[data-back]').onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    container.append(dialog);
    dialog.showModal();
  }
  container.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(button?.dataset.allTasks){showAll(button.dataset.allTasks);return;}
    const list=button?.closest('[data-task-list]');
    if(list && button.dataset.step){
      const number=Number(list.firstElementChild.dataset.taskPage)+Number(button.dataset.step);
      list.innerHTML=taskPage(list.dataset.taskList,number,list.closest('dialog')?.querySelector('input[type=search]').value||'');
    }
  });
  container.addEventListener('submit',async event=>{
    const f=event.target;
    if(!f.matches('form[data-follow]'))return;
    event.preventDefault();const b=f.querySelector('button');b.disabled=true;
    try {
      const values=Object.fromEntries(new FormData(f));
      const r=await fetch('/api/followup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,id:f.dataset.follow,revision:Number(f.dataset.revision)})});
      if(!r.ok){f.querySelector('[role=status]').textContent=r.status===409?'ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชก่อนบันทึก':'บันทึกไม่สำเร็จ';return;}
      const dialog=f.closest('dialog.all-tasks');
      const group=f.closest('[data-task-list]')?.dataset.taskList;
      const number=Number(f.closest('[data-task-page]')?.dataset.taskPage||1);
      const query=dialog?.querySelector('input[type=search]').value;
      await refresh();
      if(!container.querySelector('[data-later]'))return;
      if(dialog)showAll(group,number,query);
      else if(group==='later'){
        const later=container.querySelector('[data-later]');
        later.open=true;
        later.querySelector('[data-task-list]').innerHTML=taskPage('later',number);
      }
    } catch {f.querySelector('[role=status]').textContent='กรุณาตรวจสอบการเชื่อมต่อ';}
    finally{b.disabled=false;}
  });
}
