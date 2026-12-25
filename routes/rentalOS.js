const express=require('express'),r=express.Router();
const ctl=require('../controllers/rentalOS'),user=require('../middlewares/userAuth'),admin=require('../middlewares/adminAuth'),rate=require('../middlewares/rateLimit');
const w=ctl.wrap;
r.use((req,res,next)=>{res.set('Cache-Control','no-store');next()});
r.get('/dashboard',user,w(ctl.dashboard));
r.post('/otp/send',rate(5,600000),user,w(ctl.sendOtp));
r.post('/otp/verify',rate(15,600000),user,w(ctl.verifyOtp));
for(const [method,path,handler] of [
 ['post','/tenancies',ctl.propose],['patch','/tenancies/:id/respond',ctl.respond],['patch','/tenancies/:id/vacate',ctl.vacate],
 ['post','/invoices',ctl.issue],['patch','/invoices/:id/submit',ctl.submitRent],['patch','/invoices/:id/review',ctl.reviewRent],
 ['patch','/properties/:id',ctl.editListing],['post','/tickets',ctl.createTicket],['patch','/tickets/:id/owner-review',ctl.ownerTicket],['post','/requirements',ctl.addRequirement],['patch','/requirements/:id/close',ctl.closeRequirement]
])r[method](path,user,ctl.verify,w(handler));
r.use('/admin',rate(60),admin);
for(const [method,path,handler] of [
 ['get','/admin/overview',ctl.adminOverview],['post','/admin/employees',ctl.addEmployee],['patch','/admin/employees/:id',ctl.toggleEmployee],['post','/admin/tasks',ctl.assignTask],['patch','/admin/tasks/:id',ctl.reviewTask],['patch','/admin/tickets/:id',ctl.adminTicket],['patch','/admin/featured/:id',ctl.featureProperty]
])r[method](path,w(handler));
r.post('/staff/login',rate(12),w(ctl.employeeLogin));
r.patch('/staff/password',rate(10),ctl.employeeAuth,w(ctl.changeEmployeePassword));
r.get('/staff/tasks',ctl.employeeAuth,w(ctl.employeeTasks));
r.patch('/staff/tasks/:id',ctl.employeeAuth,w(ctl.submitTask));
module.exports=r;
