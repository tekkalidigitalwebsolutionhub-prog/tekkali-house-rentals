module.exports = function rateLimit(max, windowMs=60000) {
  const bucket=new Map();
  const timer=setInterval(()=>{ const now=Date.now(); for(const [k,v] of bucket) if(v.reset<=now) bucket.delete(k); },windowMs);
  timer.unref();
  return (req,res,next)=>{
    const id=req.ip||'unknown', now=Date.now();
    let item=bucket.get(id);
    if(!item||item.reset<=now){item={count:0,reset:now+windowMs};bucket.set(id,item);}
    if(++item.count>max) return res.status(429).json({success:false,message:'Too many attempts. Please try again later.'});
    next();
  };
};
