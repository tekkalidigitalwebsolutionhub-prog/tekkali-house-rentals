const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['OWNER_LISTING_FEE', 'VISIT_FEE', 'DEAL_LOCK_FEE'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  propertyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Property'
  },
  razorpayOrderId: {
    type: String,
    default: ''
  },
  razorpayPaymentId: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['PENDING', 'PAID', 'FAILED'],
    default: 'PAID'
  }
}, { timestamps: true });

module.exports = mongoose.model('Transaction', transactionSchema);
