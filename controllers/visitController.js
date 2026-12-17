const VisitBooking = require("../models/VisitBooking");
const Property = require("../models/Property");

// POST /api/visits/save
exports.savePaidVisit = async (req, res) => {
  try {
    const {
      propertyId,
      tenantName,
      tenantPhone,
      visitDate,
      visitTime,
      paymentId,
      orderId,
      fee,
    } = req.body;

    if (!propertyId || !tenantName || !tenantPhone || !visitDate) {
      return res.status(400).json({ message: "Missing required visit details" });
    }

    const prop = await Property.findById(propertyId);
    const houseLabel = prop
      ? `${prop.houseType || prop.title || "House"} (${prop.area || "Tekkali"})`
      : req.body.house || "Property";

    const visit = await VisitBooking.create({
      propertyId,
      house: houseLabel,
      tenantName,
      tenantPhone,
      ownerName: prop ? prop.ownerName || "" : req.body.ownerName || "",
      ownerPhone: prop ? prop.ownerPhone || prop.phone || "" : req.body.ownerPhone || "",
      area: prop ? prop.area || "" : req.body.area || "",
      mapLink: prop ? prop.mapLink || prop.googleMapLink || "" : req.body.mapLink || "",
      visitDate,
      visitTime: visitTime || "",
      fee: Number(fee) || 250,
      paymentId: paymentId || "",
      orderId: orderId || "",
      status: "PAID",
    });

    res.status(201).json({ success: true, visit });
  } catch (err) {
    console.error("savePaidVisit error:", err);
    res.status(500).json({ message: "Server error saving visit" });
  }
};

// GET /api/visits/all
exports.getAllVisits = async (req, res) => {
  try {
    const visits = await VisitBooking.find().sort({ createdAt: -1 });
    res.json(visits);
  } catch (err) {
    console.error("getAllVisits error:", err);
    res.status(500).json({ message: "Failed to load visits" });
  }
};

// PATCH /api/visits/:id/intimation
exports.updateIntimationStatus = async (req, res) => {
  try {
    const { ownerIntimated, tenantConfirmed } = req.body;
    const update = {};
    if (typeof ownerIntimated === "boolean") update.ownerIntimated = ownerIntimated;
    if (typeof tenantConfirmed === "boolean") update.tenantConfirmed = tenantConfirmed;

    const visit = await VisitBooking.findByIdAndUpdate(req.params.id, update, {
      new: true,
    });
    if (!visit) return res.status(404).json({ message: "Visit booking not found" });

    res.json({ success: true, visit });
  } catch (err) {
    console.error("updateIntimationStatus error:", err);
    res.status(500).json({ message: "Failed to update status" });
  }
};
