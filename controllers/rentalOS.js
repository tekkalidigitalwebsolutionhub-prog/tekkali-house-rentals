const crypto=require('node:crypto');
const {Tenancy,Invoice,Ticket,Requirement,Employee,Task,PhoneChallenge,Audit}=require('../models/RentalOS');
const Property=require('../models/Property'),User=require('../models/User'),Transaction=require('../models/Transaction');
const {hashPassword,checkPassword,signToken,readToken,safeEqual}=require('../config/security');
const {validDate,validMonth,validMoney,amount,invoiceTotal,today,safeText:t,matches}=require('../config/rentalRules');
const ok=(res,data={})=>res.json({success:true,...data});
const bad=(res,message,status=400)=>res.status(status).json({success:false,message});
const objectId=v=>/^[0-9a-f]{24}$/i.test(String(v||''));
const same=(a,b)=>String(a)===String(b);
const audit=(actor,action,target,detail='')=>Audit.create({actor,action,target:String(target),detail}).catch(e=>console.error('Audit write failed'));
const scope=u=>u.role==='OWNER'?{ownerId:u._id}:{tenantId:u._id};
const verify=(req,res,next)=>req.user.phoneVerified?next():bad(res,'Verify mobile ownership first.',403);
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(e=>e.code===11000?bad(res,'A matching record already exists.',409):next(e));
const ticketTypes=['MAINTENANCE','VACATE','COMPLAINT','VERIFICATION','PHOTOGRAPHY','AGREEMENT','PROPERTY_MANAGEMENT','ADVERTISING'];
const categories=['ALL','HOUSE','ROOM','SHOP','OFFICE','PG','OTHER'];
async function dashboard(req,res){
 const u=req.user;
 if(!u.phoneVerified)return ok(res,{user:u,verified:false,otpEnabled:!!process.env.OTP_WEBHOOK_URL});
 const properties=u.role==='OWNER'?await Property.find({ownerPhone:u.phone}).select('title city area status monthlyRent lockedByTenantName featuredUntil panoramaUrl ownerName category bedrooms amenities deposit description availabilityWindow preferredTenants currentBillOption waterBillOption').limit(200).lean():[];
 const tenancies=await Tenancy.find(scope(u)).sort({createdAt:-1}).limit(200).lean();
 const invoices=await Invoice.find(scope(u)).sort({month:-1}).limit(500).lean();
 const tickets=await Ticket.find({$or:[{userId:u._id},scope(u)]}).sort({createdAt:-1}).limit(200).lean();
 const requirements=await Requirement.find({userId:u._id}).sort({createdAt:-1}).limit(30).lean();
 const candidate=await Property.find({status:'AVAILABLE'}).select('title city area category monthlyRent bedrooms photos createdAt').sort({createdAt:-1}).limit(400).lean();
 for(const p of candidate){if(!p.category||p.category==='OTHER'){const title=String(p.title||'').toLowerCase();p.category=/shop|commercial|company/.test(title)?'SHOP':/office/.test(title)?'OFFICE':/hostel|\bpg\b/.test(title)?'PG':/bhk|house|portion|flat/.test(title)?'HOUSE':/room/.test(title)?'ROOM':'OTHER';}}
 const recommendations=requirements.filter(r=>r.active).map(r=>({requirementId:r._id,alerts:r.alerts,properties:candidate.filter(p=>matches(r,p)).slice(0,20)}));
 ok(res,{user:u,verified:true,properties,tenancies,invoices,tickets,requirements,recommendations,otpEnabled:!!process.env.OTP_WEBHOOK_URL});
}
async function propose(req,res){
 const u=req.user,b=req.body;
 if(u.role!=='OWNER'||!objectId(b.propertyId)||!validDate(b.startDate)||!validDate(b.endDate)||b.endDate<=b.startDate||!validMoney(b.rent)||Number(b.rent)<500||!validMoney(b.deposit)||!Number.isInteger(Number(b.dueDay))||+b.dueDay<1||+b.dueDay>28)return bad(res,'Valid property, dates, amounts and due day 1–28 required.');
 const p=await Property.findOne({_id:b.propertyId,ownerPhone:u.phone,status:'LOCKED_RENTED'});
 if(!p||!p.lockedByTenantPhone)return bad(res,'Only your locked property can start a tenancy.',403);
 const tenant=await User.findOne({phone:p.lockedByTenantPhone,role:'TENANT',phoneVerified:true});
 if(!tenant)return bad(res,'Locked tenant must register and verify phone first.');
 const upiId=t(b.upiId,100);if(upiId&&!/^[a-zA-Z0-9._-]{2,80}@[a-zA-Z0-9.-]{2,30}$/.test(upiId))return bad(res,'Invalid UPI ID.');
 const row=await Tenancy.create({upiId,propertyId:p._id,ownerId:u._id,tenantId:tenant._id,propertyTitle:p.title,address:p.exactAddress,ownerName:u.name,tenantName:tenant.name,rent:amount(b.rent),deposit:amount(b.deposit),startDate:b.startDate,endDate:b.endDate,dueDay:+b.dueDay,terms:t(b.terms,4000)});
 await audit(u._id,'TENANCY_PROPOSED',row._id);ok(res,{tenancy:row});
}
async function respond(req,res){
 if(req.user.role!=='TENANT'||!['ACCEPT','DECLINE'].includes(req.body.decision))return bad(res,'Tenant response required.');
 if(req.body.decision==='ACCEPT'&&req.body.consent!==true)return bad(res,'Explicit agreement acceptance required.');
 const row=await Tenancy.findOneAndUpdate({_id:req.params.id,tenantId:req.user._id,status:'PROPOSED'},{$set:req.body.decision==='ACCEPT'?{status:'ACTIVE',acceptedAt:new Date()}:{status:'DECLINED',open:false}},{new:true});
 if(!row)return bad(res,'Pending proposal not found.',404);await audit(req.user._id,'TENANCY_RESPONSE',row._id,row.status);ok(res,{tenancy:row});
}
async function vacate(req,res){
 if(req.user.role!=='OWNER')return bad(res,'Owner only.',403);
 const row=await Tenancy.findOneAndUpdate({_id:req.params.id,ownerId:req.user._id,status:'ACTIVE'},{$set:{status:'VACATED',open:false,vacatedAt:new Date()}},{new:true});
 if(!row)return bad(res,'Active tenancy not found.',404);await audit(req.user._id,'TENANCY_VACATED',row._id);ok(res,{tenancy:row});
}
async function issue(req,res){
 const b=req.body;if(req.user.role!=='OWNER'||!objectId(b.tenancyId)||!validMonth(b.month))return bad(res,'Valid monthly period and tenancy needed.');
 const row=await Tenancy.findOne({_id:b.tenancyId,ownerId:req.user._id,status:'ACTIVE'});
 if(!row)return bad(res,'Active tenancy not found.',404);
 if(b.month<row.startDate.slice(0,7)||b.month>row.endDate.slice(0,7))return bad(res,'Month outside tenancy period.');
 const values=[b.electricity??0,b.water??0,b.other??0];if(!values.every(validMoney))return bad(res,'Bill values must be valid nonnegative amounts.');
 const [electricity,water,other]=values.map(amount);
 const invoice=await Invoice.create({tenancyId:row._id,ownerId:row.ownerId,tenantId:row.tenantId,month:b.month,dueDate:b.month+'-'+String(row.dueDay).padStart(2,'0'),rent:row.rent,electricity,water,other,total:invoiceTotal(row.rent,electricity,water,other),notes:t(b.notes,500)});
 await audit(req.user._id,'INVOICE_CREATED',invoice._id);ok(res,{invoice});
}
async function submitRent(req,res){
 if(req.user.role!=='TENANT'||!['UPI','BANK','CASH','OTHER'].includes(req.body.method)||!t(req.body.reference,100))return bad(res,'Payment method and reference required.');
 const row=await Invoice.findOneAndUpdate({_id:req.params.id,tenantId:req.user._id,status:'DUE'},{$set:{status:'SUBMITTED',reference:t(req.body.reference,100),method:req.body.method,submittedAt:new Date()}},{new:true});
 if(!row)return bad(res,'Outstanding invoice not found.',404);ok(res,{invoice:row});
}
async function reviewRent(req,res){
 if(req.user.role!=='OWNER'||typeof req.body.confirmed!=='boolean')return bad(res,'Owner review required.');
 const row=await Invoice.findOneAndUpdate({_id:req.params.id,ownerId:req.user._id,status:'SUBMITTED'},{$set:req.body.confirmed?{status:'PAID',paidAt:new Date()}:{status:'DUE',reference:'',method:''}},{new:true});
 if(!row)return bad(res,'Submitted invoice not found.',404);await audit(req.user._id,'RENT_REVIEW',row._id,row.status);ok(res,{invoice:row});
}
async function createTicket(req,res){
 const b=req.body,u=req.user;if(!ticketTypes.includes(b.type)||!t(b.title)||!t(b.details,1500))return bad(res,'Select type and provide details.');
 let linked={};if(b.tenancyId){if(!objectId(b.tenancyId))return bad(res,'Invalid tenancy');const row=await Tenancy.findOne({_id:b.tenancyId,...scope(u)});if(!row)return bad(res,'Tenancy not found.',403);linked={tenancyId:row._id,ownerId:row.ownerId,tenantId:row.tenantId}}
 const ticket=await Ticket.create({userId:u._id,...linked,type:b.type,title:t(b.title),details:t(b.details,1500)});ok(res,{ticket});
}
async function ownerTicket(req,res){
 if(req.user.role!=='OWNER'||!['IN_PROGRESS','RESOLVED'].includes(req.body.status))return bad(res,'Invalid review');
 const ticket=await Ticket.findOneAndUpdate({_id:req.params.id,ownerId:req.user._id},{$set:{status:req.body.status,resolution:t(req.body.resolution,1000)}},{new:true});if(!ticket)return bad(res,'Not found',404);ok(res,{ticket});
}
async function addRequirement(req,res){
 const b=req.body;if(req.user.role!=='TENANT'||!validMoney(b.maxRent)||+b.maxRent<500||!categories.includes(b.category)||!t(b.city,80))return bad(res,'Select city, category, and budget.');
 if(await Requirement.countDocuments({userId:req.user._id,active:true})>=20)return bad(res,'Maximum 20 active searches.');
 const bedrooms=b.bedrooms===''||b.bedrooms==null?undefined:Number(b.bedrooms);
 if(bedrooms!==undefined&&(!Number.isInteger(bedrooms)||bedrooms<0||bedrooms>20))return bad(res,'Invalid bedrooms.');
 const requirement=await Requirement.create({userId:req.user._id,city:t(b.city,80),area:t(b.area,100),category:b.category,maxRent:amount(b.maxRent),bedrooms,notes:t(b.notes,600),alerts:b.alerts===true});ok(res,{requirement});
}
async function closeRequirement(req,res){
 const row=await Requirement.findOneAndUpdate({_id:req.params.id,userId:req.user._id},{$set:{active:false}},{new:true});if(!row)return bad(res,'Not found',404);ok(res,{requirement:row});
}
const otpDigest=(id,code)=>crypto.createHmac('sha256',process.env.AUTH_SECRET||process.env.RAZORPAY_KEY_SECRET||'').update(String(id)+':'+code).digest('hex');
async function sendOtp(req,res){
 const endpoint=process.env.OTP_WEBHOOK_URL;
 if(!endpoint)return bad(res,'SMS provider not configured. Contact support for manual verification.',503);
 let url;try{url=new URL(endpoint);if(url.protocol!=='https:')throw Error()}catch{return bad(res,'SMS provider configuration invalid.',503)}
 if(!process.env.OTP_WEBHOOK_TOKEN||!(process.env.AUTH_SECRET||process.env.RAZORPAY_KEY_SECRET))return bad(res,'SMS provider configuration incomplete.',503);
 const prior=await PhoneChallenge.findOne({userId:req.user._id});if(prior&&Date.now()-new Date(prior.updatedAt)<60000)return bad(res,'Wait before requesting another code.',429);
 const code=String(crypto.randomInt(100000,1000000));
 await PhoneChallenge.findOneAndUpdate({userId:req.user._id},{$set:{digest:otpDigest(req.user._id,code),expiresAt:new Date(Date.now()+300000),attempts:0}},{upsert:true});
 try{
 const rr=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+process.env.OTP_WEBHOOK_TOKEN},body:JSON.stringify({recipient:'+91'+req.user.phone,code,expiresIn:300}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!rr.ok)throw Error();ok(res,{message:'Code sent to registered mobile.'});
 }catch{await PhoneChallenge.deleteOne({userId:req.user._id});bad(res,'SMS delivery unavailable. Try later.',503)}
}
async function verifyOtp(req,res){
 const code=String(req.body.code||'');if(!/^\d{6}$/.test(code))return bad(res,'Enter six digits.');
 const challenge=await PhoneChallenge.findOneAndUpdate({userId:req.user._id,expiresAt:{$gt:new Date()},attempts:{$lt:5}},{$inc:{attempts:1}},{new:true});
 if(!challenge||!safeEqual(challenge.digest,otpDigest(req.user._id,code)))return bad(res,'Invalid or expired code.',401);
 const used=await PhoneChallenge.deleteOne({_id:challenge._id,digest:challenge.digest});if(!used.deletedCount)return bad(res,'Code already used.',409);
 await User.updateOne({_id:req.user._id},{$set:{phoneVerified:true}});await audit(req.user._id,'PHONE_VERIFIED',req.user._id);ok(res);
}
async function adminOverview(req,res){
 const [employees,tasks,tickets,requirements,tenancies,invoices,audits,properties,transactions,users]=await Promise.all([
 Employee.find().select('-passwordHash').sort({createdAt:-1}).limit(500).lean(),Task.find().sort({createdAt:-1}).limit(500).lean(),Ticket.find().sort({createdAt:-1}).limit(500).lean(),Requirement.find().sort({createdAt:-1}).limit(500).lean(),Tenancy.find().sort({createdAt:-1}).limit(500).lean(),Invoice.find().sort({createdAt:-1}).limit(1000).lean(),Audit.find().sort({createdAt:-1}).limit(200).lean(),Property.find().select('title city area status featuredUntil fieldVerifiedAt monthlyRent').limit(1000).lean(),Transaction.aggregate([{$match:{status:'PAID'}},{$group:{_id:{month:{$dateToString:{format:'%Y-%m',date:'$createdAt',timezone:'Asia/Kolkata'}},type:'$type'},total:{$sum:'$amount'},count:{$sum:1}}},{$sort:{'_id.month':-1}}]),User.find().select('name phone role phoneVerified createdAt').sort({createdAt:-1}).limit(500).lean()]);
 const daily=await Transaction.aggregate([{$match:{status:'PAID',createdAt:{$gte:new Date(Date.now()-31*86400000)}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$createdAt',timezone:'Asia/Kolkata'}},total:{$sum:'$amount'},count:{$sum:1}}},{$sort:{_id:-1}}]);
 ok(res,{employees,tasks,tickets,requirements,tenancies,invoices,audits,properties,transactions,daily,users});
}
async function addEmployee(req,res){
 const b=req.body,login=t(b.login,60).toLowerCase();if(!t(b.name)||!/^[a-z0-9._-]{3,60}$/.test(login)||typeof b.password!=='string'||b.password.length<12||b.password.length>128)return bad(res,'Name, unique login and 12+ character password required.');
 const emp=await Employee.create({name:t(b.name),login,passwordHash:await hashPassword(b.password),city:t(b.city,80),area:t(b.area,100)});await audit('ADMIN','EMPLOYEE_CREATED',emp._id);ok(res,{id:emp._id});
}
async function toggleEmployee(req,res){
 if(typeof req.body.active!=='boolean')return bad(res,'Invalid status');const emp=await Employee.findByIdAndUpdate(req.params.id,{$set:{active:req.body.active},$inc:{tokenVersion:1}},{new:true});if(!emp)return bad(res,'Not found',404);await audit('ADMIN','EMPLOYEE_STATUS',emp._id,String(emp.active));ok(res);
}
async function assignTask(req,res){
 const b=req.body;if(!objectId(b.employeeId)||!t(b.title)||!t(b.instructions,1500)||!validDate(b.dueDate))return bad(res,'Employee, title, instructions, due date required.');
 const emp=await Employee.findOne({_id:b.employeeId,active:true});if(!emp)return bad(res,'Active employee not found.');
 let propertyId;if(b.propertyId){if(!objectId(b.propertyId)||!await Property.exists({_id:b.propertyId}))return bad(res,'Property not found.');propertyId=b.propertyId}
 const task=await Task.create({employeeId:emp._id,propertyId,title:t(b.title),city:t(b.city,80)||emp.city,area:t(b.area,100)||emp.area,instructions:t(b.instructions,1500),dueDate:b.dueDate});await audit('ADMIN','TASK_ASSIGNED',task._id);ok(res,{task});
}
async function reviewTask(req,res){
 const b=req.body;if(!['APPROVED','RETURNED'].includes(b.status))return bad(res,'Invalid review');
 const task=await Task.findOneAndUpdate({_id:req.params.id,status:'SUBMITTED'},{$set:{status:b.status,review:t(b.review,1000)}},{new:true});if(!task)return bad(res,'Submitted task not found.',404);
 if(b.status==='APPROVED'&&b.markVerified===true&&task.propertyId)await Property.updateOne({_id:task.propertyId},{$set:{fieldVerifiedAt:new Date()}});
 await audit('ADMIN','TASK_REVIEW',task._id,b.status);ok(res,{task});
}
async function adminTicket(req,res){
 if(!['OPEN','IN_PROGRESS','RESOLVED'].includes(req.body.status))return bad(res,'Invalid status');const ticket=await Ticket.findByIdAndUpdate(req.params.id,{$set:{status:req.body.status,resolution:t(req.body.resolution,1000)}},{new:true});if(!ticket)return bad(res,'Not found',404);await audit('ADMIN','TICKET_REVIEW',ticket._id);ok(res,{ticket});
}
async function featureProperty(req,res){
 const days=Number(req.body.days);if(!Number.isInteger(days)||days<0||days>90)return bad(res,'Use 0–90 days.');
 const p=await Property.findOneAndUpdate({_id:req.params.id,status:'AVAILABLE'},{$set:{featuredUntil:days?new Date(Date.now()+days*86400000):null}},{new:true});if(!p)return bad(res,'Available property not found',404);await audit('ADMIN','FEATURED_PROPERTY',p._id,String(days));ok(res);
}
async function employeeLogin(req,res){
 const b=req.body;if(typeof b.password!=='string'||b.password.length>128)return bad(res,'Invalid credentials.',401);
 const emp=await Employee.findOne({login:t(b.login,60).toLowerCase(),active:true}).select('+passwordHash');
 if(!emp||!await checkPassword(b.password,emp.passwordHash))return bad(res,'Invalid credentials.',401);
 ok(res,{token:signToken({kind:'employee',id:String(emp._id),version:emp.tokenVersion},28800),name:emp.name});
}
async function employeeAuth(req,res,next){
 try{const token=readToken(String(req.headers.authorization||'').replace(/^Bearer /i,''));if(!token||token.kind!=='employee')return bad(res,'Staff sign-in required.',401);
 const emp=await Employee.findOne({_id:token.id,active:true,tokenVersion:token.version});if(!emp)return bad(res,'Session revoked.',401);req.employee=emp;next();}catch(e){next(e)}
}
async function changeEmployeePassword(req,res){
 const b=req.body;if(typeof b.currentPassword!=='string'||typeof b.newPassword!=='string'||b.currentPassword.length>128||b.newPassword.length<12||b.newPassword.length>128)return bad(res,'New password must be 12–128 characters.');
 const employee=await Employee.findById(req.employee._id).select('+passwordHash');
 if(!employee||!await checkPassword(b.currentPassword,employee.passwordHash))return bad(res,'Current password incorrect.',401);
 employee.passwordHash=await hashPassword(b.newPassword);employee.tokenVersion++;await employee.save();await audit(employee._id,'STAFF_PASSWORD_CHANGED',employee._id);ok(res);
}
async function editListing(req,res){
 if(req.user.role!=='OWNER')return bad(res,'Owner only.',403);
 const b=req.body;
 if(!t(b.title)||!t(b.city,80)||!t(b.area,100)||!validMoney(b.monthlyRent)||+b.monthlyRent<500||!categories.includes(b.category)||b.category==='ALL'||!['IMMEDIATE','WITHIN_1_MONTH'].includes(b.availabilityWindow)||!validMoney(b.deposit))return bad(res,'Complete the required listing details.');
 const bedrooms=b.bedrooms===''||b.bedrooms==null?undefined:Number(b.bedrooms);
 if(bedrooms!==undefined&&(!Number.isInteger(bedrooms)||bedrooms<0||bedrooms>20))return bad(res,'Invalid bedrooms.');
 const row=await Property.findOneAndUpdate({_id:req.params.id,ownerPhone:req.user.phone,status:'AVAILABLE',ownerPaid:true},{$set:{title:t(b.title),city:t(b.city,80),area:t(b.area,100),category:b.category,monthlyRent:amount(b.monthlyRent),deposit:amount(b.deposit),description:t(b.description,1000),availabilityWindow:b.availabilityWindow,preferredTenants:['ANY','FAMILY','BACHELORS'].includes(b.preferredTenants)?b.preferredTenants:'ANY',amenities:(Array.isArray(b.amenities)?b.amenities:[]).filter(v=>['24x7 Water','Two-Wheeler Parking','Car Parking','Separate Entrance'].includes(v)),currentBillOption:t(b.currentBillOption,150),waterBillOption:t(b.waterBillOption,150),status:'PENDING_APPROVAL',fieldVerifiedAt:null,...(bedrooms===undefined?{}:{bedrooms})},...(bedrooms===undefined?{$unset:{bedrooms:1}}:{})},{new:true});
 if(!row)return bad(res,'Only your paid, currently available listing can be edited.',409);
 await audit(req.user._id,'LISTING_EDIT_REQUESTED',row._id);ok(res,{message:'Listing changes sent for admin approval.'});
}
async function employeeTasks(req,res){
 const tasks=await Task.find({employeeId:req.employee._id}).populate('propertyId','title city area exactAddress gpsLocation googleMapsUrl').sort({createdAt:-1}).limit(200).lean();ok(res,{name:req.employee.name,tasks});
}
async function submitTask(req,res){
 const b=req.body;if(!['IN_PROGRESS','SUBMITTED'].includes(b.status)||b.status==='SUBMITTED'&&!t(b.report,2000))return bad(res,'Report required for submission.');
 const evidence=(Array.isArray(b.evidence)?b.evidence:[]).slice(0,8).filter(x=>{try{return new URL(x).protocol==='https:'}catch{return false}}).map(x=>t(x,500));
 const task=await Task.findOneAndUpdate({_id:req.params.id,employeeId:req.employee._id,status:{$in:['ASSIGNED','IN_PROGRESS','RETURNED']}},{$set:{status:b.status,report:t(b.report,2000),evidence,...(b.status==='SUBMITTED'?{submittedAt:new Date()}:{})}},{new:true});if(!task)return bad(res,'Assigned task not found.',404);await audit(req.employee._id,'FIELD_TASK_UPDATED',task._id,task.status);ok(res,{task});
}
module.exports={wrap,verify,employeeAuth,dashboard,propose,respond,vacate,issue,submitRent,reviewRent,createTicket,ownerTicket,addRequirement,closeRequirement,sendOtp,verifyOtp,adminOverview,addEmployee,toggleEmployee,assignTask,reviewTask,adminTicket,featureProperty,employeeLogin,employeeTasks,submitTask,changeEmployeePassword,editListing};
