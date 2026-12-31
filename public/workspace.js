// Presentation helpers shared by the three authenticated workspaces.
const paths={
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0 M16 16l5 5',
  dashboard:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M9 17h6',
  crm:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21a7 7 0 0 1 14 0M17 5a3 3 0 0 1 0 6m1 4q4 1 4 6',
  inventory:'M4 11l2-6h12l2 6 2 2v6h-3v-2H5v2H2v-6l2-2ZM4 11h16M6 14h2m8 0h2',
  pipeline:'M4 4h16v4H4zM4 10h10v4H4zM4 16h6v4H4z',
  more:'M3 5h18M3 12h18M3 19h18',
  aging:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2',
  trash:'M3 6h18m-12 0V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  store:'M4 11v10h16V11M2 9l2-6h16l2 6a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 9ZM10 21v-6h4v6',
  add:'M12 5v14M5 12h14',
  restore:'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 8v5l3 1',
  eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  hidden:'M3 3l18 18M9 5q7-2 13 7l-3 4M5 7l-3 5q7 10 15 6M10 10q-2 5 4 4',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 7 0 0 1 16 0',
};
export const icon=name=>`<svg class="work-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;

// Jump links target sections already rendered by the current user's role.
export function shortcuts(items){
  const dock=document.createElement('div');
  dock.className='work-dock';
  dock.setAttribute('role','navigation');
  dock.setAttribute('aria-label','ทางลัด');
  dock.innerHTML=items.map(([name,label])=>`<button type="button" data-shortcut="${name}">${icon(name)}<span>${label}</span></button>`).join('');
  document.body.append(dock);
  const buttons=[...dock.querySelectorAll('button')];
  const mark=index=>buttons.forEach((btn,i)=>{
    btn.classList.toggle('current',i===index);
    if(i===index)btn.setAttribute('aria-current','location');
    else btn.removeAttribute('aria-current');
  });
  const admin=!!document.querySelector('#nav');
  function sync(){
    if(admin){
      const page=location.hash.slice(1)||'dashboard';
      const i=items.findIndex(([name])=>name===page);
      mark(i<0||document.body.classList.contains('mobile-menu-open')?items.length-1:i);
    }else{
      const reached=Math.min(window.innerHeight*.38,220);
      let current=0;
      items.forEach(([, ,selector],i)=>{
        if(selector && document.querySelector(selector)?.getBoundingClientRect().top<=reached)current=i;
      });
      if(window.scrollY>0 && window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2){
        current=items.findLastIndex(([, ,selector])=>selector);
      }
      mark(current);
    }
  }
  buttons.forEach((btn,i)=>btn.onclick=()=>{
    const [name,,selector]=items[i];
    if(admin){
      if(name==='more')document.querySelector('#menuToggle').click();
      else document.querySelector(`#nav [data-page="${name}"]`)?.click();
      window.scrollTo(0,0);
    }else if(selector){
      document.querySelector(selector)?.scrollIntoView({block:'start'});
    }else document.querySelector('#newLead')?.click();
    sync();
  });
  if(admin){
    window.addEventListener('hashchange',sync);
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
  }else window.addEventListener('scroll',sync,{passive:true});
  sync();
}
