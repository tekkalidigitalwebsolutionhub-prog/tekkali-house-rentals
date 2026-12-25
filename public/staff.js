let staffToken=sessionStorage.getItem('tdh_staff')||'';
const call=(p,m,b)=>api('/api/rental/staff'+p,m,b,{'Authorization':'Bearer '+staffToken});
$('login').onsubmit=run(async e=>{const r=await call('/login','POST',formData(e.target));staffToken=r.token;sessionStorage.setItem('tdh_staff',staffToken);e.target.reset();await load()});
$('logout').onclick=()=>{sessionStorage.removeItem('tdh_staff');location.reload()};
$('passwordForm').onsubmit=run(async e=>{await call('/password','PATCH',formData(e.target));sessionStorage.removeItem('tdh_staff');e.target.reset();alert('Password changed. Sign in again.');location.reload()});
async function load(){if(!staffToken)return;const d=await call('/tasks');$('signin').hidden=true;$('work').hidden=false;$('name').textContent='Welcome, '+d.name;$('tasks').replaceChildren();
for(const x of d.tasks){const p=x.propertyId;const a=record($('tasks'),x.title,x.city+' · '+x.area+' · Due '+x.dueDate+' · '+x.instructions+(p?' · '+p.title+' · '+p.exactAddress:'')+(x.review?' · Admin: '+x.review:''),x.status);
if(p?.gpsLocation)a.append(link('Navigate','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.gpsLocation)));
if(['ASSIGNED','IN_PROGRESS','RETURNED'].includes(x.status)){if(x.status==='ASSIGNED')a.append(button('Start task',async()=>{await call('/tasks/'+x._id,'PATCH',{status:'IN_PROGRESS'});await load()}));
const f=el('form');f.style.width='100%';const l=el('label','Field observations');const note=el('textarea');note.required=true;note.maxLength=2000;note.value=x.report||'';const l2=el('label','Private approved evidence links (one HTTPS link per line)');const evidence=el('textarea');evidence.value=(x.evidence||[]).join('\n');const submit=el('button','Submit report');f.append(l,note,l2,evidence,submit);f.onsubmit=run(async e=>{await call('/tasks/'+x._id,'PATCH',{status:'SUBMITTED',report:note.value,evidence:evidence.value.split('\n').map(x=>x.trim()).filter(Boolean)});msg('Report submitted.');await load()});a.append(f)}}
if(!d.tasks.length)$('tasks').append(el('p','No assigned tasks yet.','muted'))}
load().catch(e=>msg(e.message,true));
