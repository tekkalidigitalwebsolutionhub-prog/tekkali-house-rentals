'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const money=v=>'₹'+Number(v||0).toLocaleString('en-IN');
const fmt=v=>v?new Date(v).toLocaleDateString('en-IN'):'—';
const token=key=>localStorage.getItem(key)||'';
const msg=(s,error=false)=>{const x=$('message');if(x){x.textContent=s;x.className='notice'+(error?' error':'');x.hidden=!s;}};
const api=async(path,method='GET',body,auth={})=>{
 const h={'Accept':'application/json',...auth};if(body!==undefined)h['Content-Type']='application/json';
 const r=await fetch(path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 const d=await r.json().catch(()=>({message:'Invalid server response'}));if(!r.ok||d.success===false)throw Error(d.message||'Request failed ('+r.status+')');return d;
};
const run=fn=>async(e)=>{e?.preventDefault();let button=e?.submitter||e?.currentTarget;try{if(button?.tagName==='BUTTON')button.disabled=true;msg('');await fn(e)}catch(error){msg(error.message,true);window.scrollTo({top:0,behavior:'smooth'})}finally{if(button?.tagName==='BUTTON')button.disabled=false}};
const button=(label,fn,cls='')=>{let b=el('button',label,cls);b.type='button';b.onclick=run(fn);return b;};
const link=(label,url,cls='btn secondary')=>{let a=el('a',label,cls);a.href=url;return a;};
const record=(container,title,detail,status)=>{const a=el('article',undefined,'record');a.append(el('h3',title),el('p',detail));if(status){const badge=el('span',status,'tag');badge.dataset.state=String(status).split(' ')[0];a.append(badge)}const actions=el('div',undefined,'actions');actions.style.marginTop='9px';a.append(actions);container.append(a);return actions};
const formData=f=>Object.fromEntries(new FormData(f));
function selectOptions(id,rows,label){let s=$(id);s.replaceChildren(new Option('Select…',''),...rows.map(r=>new Option(label(r),r._id)))}
function metric(parent,label,value){const box=el('div',undefined,'metric');box.append(el('small',label),el('strong',value));if(window.TDHIcon){const ic=el('span',undefined,'metric-icon');ic.append(TDHIcon(/fee|rent paid|rent confirmed|bill|earning/i.test(label)?'wallet':/employee/i.test(label)?'team':/task|request/i.test(label)?'file':/propert|rental/i.test(label)?'building':'chart'));box.append(ic)}parent.append(box)}
function table(parent,cols,rows){const wrap=el('div',undefined,'table-wrap'),t=el('table'),head=el('tr');cols.forEach(c=>head.append(el('th',c)));t.append(head);rows.forEach(row=>{const tr=el('tr');row.forEach(v=>{const td=el('td');if(v instanceof Node)td.append(v);else td.textContent=String(v??'—');tr.append(td)});t.append(tr)});wrap.append(t);parent.append(wrap)}
function tabs(names,initial){const root=$('tabs');root.replaceChildren();for(const [id,label] of names){const b=button(label,()=>show(id));b.dataset.panel=id;if(window.TDHIcon)b.prepend(TDHIcon(({tenancies:'file',billing:'wallet',requests:'tools',properties:'building',matching:'search',analytics:'chart',staff:'team',tasks:'calendar',services:'tools',rentals:'home',requirements:'search',accounts:'user',audit:'shield'})[id]||'grid'));root.append(b)}function show(id){document.querySelectorAll('[data-view]').forEach(p=>p.hidden=p.dataset.view!==id);root.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.panel===id))}show(initial||names[0][0]);return show}
function openPrint(title,rows,footer){const win=window.open('','_blank');if(!win)throw Error('Please allow popups to print');const d=win.document;d.title=title;const style=d.createElement('style');style.textContent='body{font:16px Arial;margin:45px;color:#172f25}h1{font-size:27px}p{line-height:1.5;white-space:pre-wrap}';d.head.append(style);const h=d.createElement('h1');h.textContent=title;d.body.append(h);for(const row of rows){const p=d.createElement('p');p.textContent=row;d.body.append(p)}const p=d.createElement('p');p.textContent=footer;d.body.append(p);win.print();win.opener=null}
