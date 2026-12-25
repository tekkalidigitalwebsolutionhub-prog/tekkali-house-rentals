const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
  city:{type:String,trim:true,default:'Tekkali',maxlength:80},
  panoramaUrl:{type:String,default:''},
  featuredUntil:Date,
  fieldVerifiedAt:Date,
  category: { type: String, enum: ['HOUSE','ROOM','SHOP','OFFICE','PG','OTHER'], default: 'OTHER' },
  bedrooms: { type: Number, min: 0, max: 20 },
  preferredTenants: { type: String, enum: ['ANY','FAMILY','BACHELORS'], default: 'ANY' },
  amenities: [{type:String}],
  currentBillOption: {type:String,default:''},
  waterBillOption: {type:String,default:''},
  deposit: {type:Number,min:0},
  description: {type:String,default:''},
  publishLocation: {type:Boolean,default:false},
  advanceReview: {type:String,enum:['NONE','PENDING','VERIFIED','REJECTED'],default:'NONE'},
  title: { type: String, required: true, trim: true },
  area: { type: String, required: true, trim: true },
  exactAddress: { type: String, required: true, trim: true },
  gpsLocation: { type: String, default: '' },
  googleMapsUrl: { type: String, default: '' },
  monthlyRent: { type: Number, required: true, min: 500 },
  ownerListingFee: { type: Number, required: true },
  ownerName: { type: String, required: true, trim: true },
  ownerPhone: { type: String, required: true, trim: true },
  ownerUpi: { type: String, default: '' },
  availabilityWindow: {
    type: String,
    enum: ['IMMEDIATE', 'WITHIN_1_MONTH'],
    default: 'IMMEDIATE'
  },
  availableFromDate: { type: String, default: '' },
  legalTermsAccepted: { type: Boolean, required: true, default: false },
  ownerPriorIntimationConfirmed: { type: Boolean, default: false },
  photos: [{ type: String }],
  videoUrl: { type: String, default: '' },
  ownerPaid: { type: Boolean, default: false },
  razorpayOrderId: { type: String },
  razorpayPaymentId: { type: String },
  status: {
    type: String,
    enum: [
      'PENDING_PAYMENT',
      'PENDING_APPROVAL',
      'AVAILABLE',
      'LOCKED_RENTED',
      'REOPEN_PENDING',
      'REJECTED'
    ],
    default: 'PENDING_PAYMENT'
  },
  lockedByTenantName: { type: String, default: '' },
  lockedByTenantPhone: { type: String, default: '' },
  dealLockFee: { type: Number, default: 0 },
  dealPaymentId: { type: String, default: '' },
  directAdvanceAmount: { type: Number, default: 0 },
  directAdvanceUtr: { type: String, default: '' },
  advanceCompleted: { type: Boolean, default: false },
  vacateReason: { type: String, default: '' },
  reopenFee: { type: Number, default: 0 },
  reopenPaymentId: { type: String, default: '' },
  reopenRequestedAt: { type: Date }
}, { timestamps: true });

propertySchema.index({ status: 1, area: 1, monthlyRent: 1, createdAt: -1 });

module.exports = mongoose.model('Property', propertySchema);
