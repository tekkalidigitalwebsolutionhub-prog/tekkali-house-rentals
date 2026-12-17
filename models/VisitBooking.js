const mongoose = require("mongoose");

const visitBookingSchema = new mongoose.Schema(
  {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      required: true,
    },
    house: { type: String, required: true },
    tenantName: { type: String, required: true },
    tenantPhone: { type: String, required: true },
    ownerName: { type: String, default: "" },
    ownerPhone: { type: String, default: "" },
    area: { type: String, default: "" },
    mapLink: { type: String, default: "" },
    visitDate: { type: String, required: true },
    visitTime: { type: String, default: "" },
    fee: { type: Number, default: 250 },
    paymentId: { type: String, default: "" },
    orderId: { type: String, default: "" },
    status: { type: String, default: "PAID" },
    ownerIntimated: { type: Boolean, default: false },
    tenantConfirmed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.VisitBooking || mongoose.model("VisitBooking", visitBookingSchema);
