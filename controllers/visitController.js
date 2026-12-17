const VisitBooking = require("../models/VisitBooking");

// GET /api/visits/all
exports.getAllVisits = async (req, res, next) => {
  try {
    const visits = await VisitBooking.find({
      status: { $in: ["PAID_SCHEDULED", "VISITED"] },
    })
      .populate(
        "propertyId",
        "title area exactAddress gpsLocation googleMapsUrl monthlyRent ownerName ownerPhone status"
      )
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, visits });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/visits/:id/intimation
exports.updateIntimationStatus = async (req, res, next) => {
  try {
    const { ownerIntimated, tenantConfirmed } = req.body;
    const update = {};
    if (typeof ownerIntimated === "boolean") update.ownerIntimated = ownerIntimated;
    if (typeof tenantConfirmed === "boolean") update.tenantConfirmed = tenantConfirmed;

    const visit = await VisitBooking.findByIdAndUpdate(req.params.id, update, {
      new: true,
    }).populate(
      "propertyId",
      "title area exactAddress gpsLocation googleMapsUrl monthlyRent ownerName ownerPhone status"
    );

    if (!visit) {
      return res.status(404).json({ success: false, message: "Visit booking not found." });
    }

    res.json({ success: true, visit });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/visits/:id/status
exports.updateVisitStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!["PENDING_PAYMENT", "PAID_SCHEDULED", "VISITED"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid visit status." });
    }

    const visit = await VisitBooking.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).populate(
      "propertyId",
      "title area exactAddress gpsLocation googleMapsUrl monthlyRent ownerName ownerPhone status"
    );

    if (!visit) {
      return res.status(404).json({ success: false, message: "Visit booking not found." });
    }

    res.json({ success: true, visit });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/admin/visits/:id
exports.deleteVisit = async (req, res, next) => {
  try {
    const deleted = await VisitBooking.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Visit booking not found." });
    }

    res.json({ success: true, message: "Visit record deleted." });
  } catch (err) {
    next(err);
  }
};
