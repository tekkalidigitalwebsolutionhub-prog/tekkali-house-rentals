const User = require('../models/User');
const {readToken}=require('../config/security');
module.exports=async(req,res,next)=>{
  try {
    const token=readToken(String(req.headers.authorization||'').replace(/^Bearer /i,''));
    if (!token || token.kind!=='user') return res.status(401).json({success:false,message:'Please sign in again.'});
    req.user=await User.findById(token.id).select('name phone role phoneVerified').lean();
    if(!req.user) return res.status(401).json({success:false,message:'Account not found.'});
    next();
  } catch(e){next(e);}
};
