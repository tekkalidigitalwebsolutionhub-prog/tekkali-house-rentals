const mongoose = require('mongoose');

const visitBookingSchema = new mongoose.Schema(
  {
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    tenantName: { type: String, required: true, trim: true },
    tenantPhone: { type: String, required: true, trim: true },
    visitDate: { type: String, required: true },
    visitFee: { type: Number, default: 250 },
    razorpayOrderId: { type: String, required: true },
    razorpayPaymentId: { type: String, default: '' },
    status: {
      type: String,
      enum: ['PENDING_PAYMENT', 'PAID_SCHEDULED', 'VISITED'],
      default: 'PENDING_PAYMENT'
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('VisitBooking', visitBookingSchema);
