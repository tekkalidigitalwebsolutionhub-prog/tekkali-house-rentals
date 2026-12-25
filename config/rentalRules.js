const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const validMonth=v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v||'');
const validMoney=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=10000000&&Math.abs(Math.round(Number(v)*100)-Number(v)*100)<1e-6;
const amount=v=>Math.round(Number(v)*100)/100;
const invoiceTotal=(...values)=>Math.round(values.reduce((sum,v)=>sum+Math.round(Number(v)*100),0))/100;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const safeText=(v,max=250)=>String(v??'').trim().slice(0,max);
const escapeRegex=v=>String(v).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function getCoords(p){if(!p.publishLocation)return null;const a=String(p.gpsLocation||'').split(',').map(x=>Number(x.trim()));return a.length===2&&a.every(Number.isFinite)&&Math.abs(a[0])<=90&&Math.abs(a[1])<=180&&!(a[0]===0&&a[1]===0)?a:null}
function distanceKm(a,b){const rad=x=>x*Math.PI/180;const dlat=rad(b[0]-a[0]),dlon=rad(b[1]-a[1]);const v=Math.sin(dlat/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(dlon/2)**2;return 6371*2*Math.asin(Math.min(1,Math.sqrt(v)))}
function matches(r,p){return (!r.city||String(p.city||'Tekkali').toLowerCase()===r.city.toLowerCase())&&(!r.area||String(p.area||'').toLowerCase().includes(r.area.toLowerCase()))&&(!r.category||r.category==='ALL'||r.category===p.category)&&(Number(p.monthlyRent)<=Number(r.maxRent))&&(r.bedrooms==null||r.bedrooms===p.bedrooms)}
module.exports={validDate,validMonth,validMoney,amount,invoiceTotal,today,safeText,escapeRegex,getCoords,distanceKm,matches};
