const mongoose = require("mongoose");

const visitBookingSchema = new mongoose.Schema(
  {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      required: true,
    },
    tenantName: { type: String, required: true, trim: true },
    tenantPhone: { type: String, required: true, trim: true },
    visitDate: { type: String, required: true, trim: true },
    visitTime: { type: String, default: "", trim: true },
    visitFee: { type: Number, default: 250 },
    razorpayOrderId: { type: String, default: "" },
    razorpayPaymentId: { type: String, default: "" },
    status: {
      type: String,
      enum: ["PENDING_PAYMENT", "PAID_SCHEDULED", "VISITED", "CANCELLED"],
      default: "PENDING_PAYMENT",
    },
    ownerIntimated: { type: Boolean, default: false },
    tenantConfirmed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

visitBookingSchema.index({ propertyId: 1, createdAt: -1 });
visitBookingSchema.index({ tenantPhone: 1, createdAt: -1 });

module.exports =
  mongoose.models.VisitBooking || mongoose.model("VisitBooking", visitBookingSchema);
