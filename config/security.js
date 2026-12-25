const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const safeEqual = (a,b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x,y);
};
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = (await scrypt(password,salt,64)).toString('hex');
  return 'scrypt$'+salt+'$'+hash;
}
async function checkPassword(password, stored) {
  if (!stored.startsWith('scrypt$')) return safeEqual(password,stored);
  const [,salt,hash] = stored.split('$');
  return safeEqual((await scrypt(password,salt,64)).toString('hex'),hash);
}
function secret() {
  const key = process.env.AUTH_SECRET || process.env.RAZORPAY_KEY_SECRET;
  if (!key) throw new Error('AUTH_SECRET or RAZORPAY_KEY_SECRET must be configured');
  return key;
}
function signToken(payload, seconds=86400) {
  const raw = Buffer.from(JSON.stringify({...payload,exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url');
  return raw+'.'+crypto.createHmac('sha256',secret()).update(raw).digest('base64url');
}
function readToken(token) {
  try {
    const [raw,sig,extra] = String(token||'').split('.');
    if (extra || !raw || !sig || !safeEqual(sig,crypto.createHmac('sha256',secret()).update(raw).digest('base64url'))) return null;
    const data=JSON.parse(Buffer.from(raw,'base64url').toString());
    return data.exp > Date.now()/1000 ? data : null;
  } catch { return null; }
}
function publicMap(p) {
  if (!p.publishLocation) return '';
  const gps=String(p.gpsLocation||'').trim().split(',').map(Number);
  if (gps.length===2 && gps.every(Number.isFinite) && Math.abs(gps[0])<=90 && Math.abs(gps[1])<=180) {
    return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(gps.join(','));
  }
  try {
    const u=new URL(p.googleMapsUrl);
    if (u.protocol==='https:' && ['www.google.com','maps.google.com','maps.app.goo.gl','goo.gl'].includes(u.hostname) && (u.hostname==='maps.app.goo.gl'||u.hostname==='maps.google.com'||u.pathname.startsWith('/maps'))) return u.href;
  } catch {}
  return '';
}
module.exports={safeEqual,hashPassword,checkPassword,signToken,readToken,publicMap};
