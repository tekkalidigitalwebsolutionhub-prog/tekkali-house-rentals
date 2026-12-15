const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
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
