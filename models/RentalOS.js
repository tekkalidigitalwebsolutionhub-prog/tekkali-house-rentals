const mongoose=require('mongoose');
const {Schema}=mongoose;
const id={type:Schema.Types.ObjectId,required:true};
const str=(max=250)=>({type:String,trim:true,maxlength:max,default:''});
const money={type:Number,min:0,max:10000000,default:0};
const create=(name,fields,indexes=[])=>{
 const schema=new Schema(fields,{timestamps:true});
 for(const [keys,opts] of indexes)schema.index(keys,opts);
 return mongoose.models[name]||mongoose.model(name,schema);
};
const Tenancy=create('RentalTenancy',{
 propertyId:{...id,ref:'Property'},ownerId:{...id,ref:'User'},tenantId:{...id,ref:'User'},
 propertyTitle:str(),address:str(500),ownerName:str(),tenantName:str(),
 rent:money,deposit:money,startDate:str(10),endDate:str(10),dueDay:{type:Number,min:1,max:28,default:5},
 terms:str(4000),upiId:str(100),status:{type:String,enum:['PROPOSED','ACTIVE','DECLINED','VACATED'],default:'PROPOSED'},
 open:{type:Boolean,default:true},acceptedAt:Date,vacatedAt:Date
},[[{propertyId:1},{unique:true,partialFilterExpression:{open:true}}],[{ownerId:1,tenantId:1},{}]]);
const Invoice=create('RentalInvoice',{
 tenancyId:{...id,ref:'RentalTenancy'},ownerId:{...id,ref:'User'},tenantId:{...id,ref:'User'},
 month:str(7),dueDate:str(10),rent:money,electricity:money,water:money,other:money,total:money,notes:str(500),
 status:{type:String,enum:['DUE','SUBMITTED','PAID'],default:'DUE'},reference:str(100),method:str(30),submittedAt:Date,paidAt:Date
},[[{tenancyId:1,month:1},{unique:true}],[{tenantId:1,status:1},{}],[{ownerId:1,status:1},{}]]);
const Ticket=create('RentalTicket',{
 userId:{...id,ref:'User'},tenancyId:{type:Schema.Types.ObjectId,ref:'RentalTenancy'},ownerId:Schema.Types.ObjectId,tenantId:Schema.Types.ObjectId,
 type:{type:String,enum:['MAINTENANCE','VACATE','COMPLAINT','VERIFICATION','PHOTOGRAPHY','AGREEMENT','PROPERTY_MANAGEMENT','ADVERTISING']},
 title:str(),details:str(1500),status:{type:String,enum:['OPEN','IN_PROGRESS','RESOLVED'],default:'OPEN'},resolution:str(1000)
},[[{userId:1,createdAt:-1},{}]]);
const Requirement=create('RentalRequirement',{
 userId:{...id,ref:'User'},city:str(80),area:str(100),category:str(20),maxRent:money,
 bedrooms:{type:Number,min:0,max:20},notes:str(600),active:{type:Boolean,default:true},alerts:{type:Boolean,default:true}
},[[{userId:1,createdAt:-1},{}]]);
const Employee=create('RentalEmployee',{name:str(),login:{type:String,required:true,unique:true,lowercase:true,trim:true},passwordHash:{type:String,required:true,select:false},city:str(80),area:str(100),active:{type:Boolean,default:true},tokenVersion:{type:Number,default:0}});
const Task=create('RentalFieldTask',{
 employeeId:{...id,ref:'RentalEmployee'},propertyId:{type:Schema.Types.ObjectId,ref:'Property'},
 title:str(),city:str(80),area:str(100),instructions:str(1500),dueDate:str(10),
 status:{type:String,enum:['ASSIGNED','IN_PROGRESS','SUBMITTED','APPROVED','RETURNED'],default:'ASSIGNED'},
 report:str(2000),evidence:[String],review:str(1000),submittedAt:Date
},[[{employeeId:1,status:1},{}]]);
const PhoneChallenge=create('RentalPhoneChallenge',{userId:{...id,unique:true},digest:str(200),expiresAt:Date,attempts:{type:Number,default:0}},[[{expiresAt:1},{expireAfterSeconds:0}]]);
const Audit=create('RentalAudit',{actor:str(150),action:str(120),target:str(100),detail:str(500)},[[{createdAt:-1},{}]]);
module.exports={Tenancy,Invoice,Ticket,Requirement,Employee,Task,PhoneChallenge,Audit};
