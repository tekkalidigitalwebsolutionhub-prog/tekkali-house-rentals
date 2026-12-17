const crypto = require('crypto');
const razorpay = require('../config/razorpay');
const cloudinary = require('../config/cloudinary');
const Property = require('../models/Property');
const VisitBooking = require('../models/VisitBooking');
const Transaction = require('../models/Transaction');
const User = require('../models/User');

const VISIT_FEE = 250;
const DEFAULT_AREAS = [
  'Tekkali Main Road',
  'Indira Nagar',
  'Old Bus Stand',
  'Railway Station Road',
  'Tollusurupalli Junction'
];

function uploadBufferToCloudinary(buffer, folder, resourceType = 'image') {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: resourceType },
      (err, result) => {
        if (err) return reject(err);
        resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}

function verifyRazorpaySignature(orderId, paymentId, signature) {
  if (!orderId || !paymentId || !signature || !process.env.RAZORPAY_KEY_SECRET) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

exports.registerUser = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const phone = String(req.body.phone || '').trim();
    const role = String(req.body.role || '').trim().toUpperCase();
    const password = String(req.body.password || '').trim();
    const legalTermsAccepted = req.body.legalTermsAccepted === true || req.body.legalTermsAccepted === 'true';

    if (!name || !/^[0-9]{10}$/.test(phone) || !['OWNER', 'TENANT'].includes(role) || password.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Name, valid 10-digit phone, role (OWNER or TENANT), and password (min 4 chars) are required.'
      });
    }

    if (!legalTermsAccepted) {
      return res.status(400).json({
        success: false,
        message: 'You must accept the Legal Terms & Conditions before registering.'
      });
    }

    const exists = await User.findOne({ phone }).lean();
    if (exists) {
      return res.status(400).json({
        success: false,
        message: 'This phone number is already registered. Please login.'
      });
    }

    const user = await User.create({ name, phone, role, password });
    res.json({
      success: true,
      message: 'Registration successful! Now login with your phone number and password.',
      user: { _id: user._id, name: user.name, phone: user.phone, role: user.role }
    });
  } catch (err) {
    next(err);
  }
};

exports.loginUser = async (req, res, next) => {
  try {
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '').trim();

    if (!phone || !password) {
      return res.status(400).json({ success: false, message: 'Phone number and password are required.' });
    }

    const user = await User.findOne({ phone }).lean();
    if (!user || user.password !== password) {
      return res.status(401).json({ success: false, message: 'Invalid phone number or password.' });
    }

    if (user.role === 'OWNER') {
      const properties = await Property.find({ ownerPhone: phone }).sort({ createdAt: -1 }).lean();
      return res.json({
        success: true,
        role: 'OWNER',
        user: { name: user.name, phone: user.phone, role: user.role },
        properties
      });
    }

    const visits = await VisitBooking.find({ tenantPhone: phone })
      .populate('propertyId', 'title area monthlyRent status')
      .sort({ createdAt: -1 })
      .lean();

    const lockedDeals = await Property.find({ lockedByTenantPhone: phone })
      .select('title area exactAddress gpsLocation googleMapsUrl monthlyRent ownerName ownerPhone status dealLockFee directAdvanceAmount directAdvanceUtr advanceCompleted')
      .sort({ updatedAt: -1 })
      .lean();

    res.json({
      success: true,
      role: 'TENANT',
      user: { name: user.name, phone: user.phone, role: user.role },
      visits,
      lockedDeals
    });
  } catch (err) {
    next(err);
  }
};

exports.createPropertyOrder = async (req, res, next) => {
  try {
    const {
      title,
      area,
      exactAddress,
      gpsLocation,
      googleMapsUrl,
      monthlyRent,
      ownerName,
      ownerPhone,
      ownerUpi,
      availabilityWindow,
      availableFromDate,
      legalTermsAccepted
    } = req.body;

    const rentNum = Number(monthlyRent);
    const termsOk = legalTermsAccepted === true || legalTermsAccepted === 'true';

    if (!title || !area || !exactAddress || !rentNum || rentNum < 500 || !ownerName || !ownerPhone) {
      return res.status(400).json({
        success: false,
        message: 'Title, area, exact location, valid rent (min ₹500), owner name, and phone are required.'
      });
    }

    if (!termsOk) {
      return res.status(400).json({
        success: false,
        message: 'Please tick the Legal Terms & Conditions agreement box before proceeding.'
      });
    }

    const photoFiles = (req.files && req.files.photos) || [];
    const videoFiles = (req.files && req.files.video) || [];

    const photoUrls = [];
    for (const file of photoFiles) {
      const url = await uploadBufferToCloudinary(file.buffer, 'tekkali-rentals/photos', 'image');
      photoUrls.push(url);
    }

    let videoUrl = '';
    if (videoFiles[0]) {
      videoUrl = await uploadBufferToCloudinary(videoFiles[0].buffer, 'tekkali-rentals/videos', 'video');
    }

    const ownerListingFee = Math.round(rentNum * 0.1);

    const order = await razorpay.orders.create({
      amount: ownerListingFee * 100,
      currency: 'INR',
      receipt: `list_${Date.now()}`
    });

    const cleanArea = String(area).trim();
    const availWindow = availabilityWindow === 'WITHIN_1_MONTH' ? 'WITHIN_1_MONTH' : 'IMMEDIATE';

    const property = await Property.create({
      title: String(title).trim(),
      area: cleanArea,
      exactAddress: String(exactAddress).trim(),
      gpsLocation: String(gpsLocation || '').trim(),
      googleMapsUrl: String(googleMapsUrl || '').trim(),
      monthlyRent: rentNum,
      ownerListingFee,
      ownerName: String(ownerName).trim(),
      ownerPhone: String(ownerPhone).trim(),
      ownerUpi: String(ownerUpi || '').trim(),
      availabilityWindow: availWindow,
      availableFromDate: String(availableFromDate || '').trim(),
      legalTermsAccepted: true,
      photos: photoUrls,
      videoUrl,
      razorpayOrderId: order.id,
      status: 'PENDING_PAYMENT'
    });

    res.json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      ownerListingFee,
      propertyId: property._id
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyPropertyPayment = async (req, res, next) => {
  try {
    const { propertyId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ success: false, message: 'Invalid payment signature.' });
    }

    const property = await Property.findById(propertyId);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found.' });

    property.ownerPaid = true;
    property.razorpayPaymentId = razorpay_payment_id;
    property.status = 'PENDING_APPROVAL';
    await property.save();

    await Transaction.create({
      type: 'OWNER_LISTING_FEE',
      amount: property.ownerListingFee,
      propertyId: property._id,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      status: 'PAID'
    });

    res.json({
      success: true,
      message: 'Listing fee verified! Admin will inspect your photos/video & location and publish LIVE.'
    });
  } catch (err) {
    next(err);
  }
};

exports.getProperties = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
    const area = String(req.query.area || 'ALL').trim();
    const statusFilter = String(req.query.statusFilter || 'ALL').trim();
    const search = String(req.query.search || '').trim();

    const filter = {
      status: { $in: ['AVAILABLE', 'LOCKED_RENTED', 'REOPEN_PENDING'] }
    };

    if (area && area !== 'ALL') {
      filter.area = area;
    }

    if (statusFilter === 'AVAILABLE_NOW') {
      filter.status = 'AVAILABLE';
      filter.availabilityWindow = 'IMMEDIATE';
    } else if (statusFilter === 'BOOKED') {
      filter.status = { $in: ['LOCKED_RENTED', 'REOPEN_PENDING'] };
    } else if (statusFilter === 'WITHIN_1_MONTH') {
      filter.availabilityWindow = 'WITHIN_1_MONTH';
    }

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { area: regex }];
    }

    const dbAreas = await Property.distinct('area', {
      status: { $in: ['AVAILABLE', 'LOCKED_RENTED', 'REOPEN_PENDING'] }
    });
    const areas = Array.from(new Set([...DEFAULT_AREAS, ...(dbAreas || []).filter(Boolean)]));

    const total = await Property.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const properties = await Property.find(filter)
      .select('-ownerPhone -ownerUpi -exactAddress -gpsLocation -googleMapsUrl -lockedByTenantPhone')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    res.json({
      success: true,
      properties,
      areas,
      page,
      totalPages,
      total
    });
  } catch (err) {
    next(err);
  }
};

exports.createVisitOrder = async (req, res, next) => {
  try {
    const { propertyId, tenantName, tenantPhone, visitDate, visitTime, legalTermsAccepted } = req.body;
    const termsOk = legalTermsAccepted === true || legalTermsAccepted === 'true';

    if (!propertyId || !tenantName || !tenantPhone || !visitDate) {
      return res.status(400).json({ success: false, message: 'Name, phone, and visit date are required.' });
    }
    if (!termsOk) {
      return res.status(400).json({ success: false, message: 'Please accept the Legal Terms & Conditions first.' });
    }

    const property = await Property.findById(propertyId);
    if (!property || property.status !== 'AVAILABLE') {
      return res.status(400).json({ success: false, message: 'House is not available for visit right now.' });
    }

    const order = await razorpay.orders.create({
      amount: VISIT_FEE * 100,
      currency: 'INR',
      receipt: `visit_${Date.now()}`
    });

    const booking = await VisitBooking.create({
      propertyId: property._id,
      tenantName: String(tenantName).trim(),
      tenantPhone: String(tenantPhone).trim(),
      visitDate: String(visitDate).trim(),
      visitTime: String(visitTime || '').trim(),
      visitFee: VISIT_FEE,
      razorpayOrderId: order.id,
      status: 'PENDING_PAYMENT'
    });

    res.json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: VISIT_FEE,
      bookingId: booking._id
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyVisitPayment = async (req, res, next) => {
  try {
    const { bookingId, visitTime, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ success: false, message: 'Payment verification failed.' });
    }

    const booking = await VisitBooking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Visit booking not found.' });

    if (visitTime && !booking.visitTime) {
      booking.visitTime = String(visitTime).trim();
    }
    booking.status = 'PAID_SCHEDULED';
    booking.razorpayPaymentId = razorpay_payment_id;
    await booking.save();

    await Transaction.create({
      type: 'VISIT_FEE',
      amount: Number(booking.visitFee || VISIT_FEE),
      propertyId: booking.propertyId,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      status: 'PAID'
    });

    res.json({
      success: true,
      message: '₹250 site visit confirmed! Our Tekkali field executive will coordinate your visit.'
    });
  } catch (err) {
    next(err);
  }
};

exports.createDealLockOrder = async (req, res, next) => {
  try {
    const { propertyId, ownerPriorIntimationConfirmed, legalTermsAccepted } = req.body;
    const intimationOk = ownerPriorIntimationConfirmed === true || ownerPriorIntimationConfirmed === 'true';
    const termsOk = legalTermsAccepted === true || legalTermsAccepted === 'true';

    if (!intimationOk || !termsOk) {
      return res.status(400).json({
        success: false,
        message: 'Prior intimation from the owner and acceptance of Legal Terms & Conditions are mandatory before locking the deal.'
      });
    }

    const property = await Property.findById(propertyId);
    if (!property || property.status !== 'AVAILABLE') {
      return res.status(400).json({ success: false, message: 'This house is already booked or unavailable.' });
    }

    property.ownerPriorIntimationConfirmed = true;
    await property.save();

    const dealFee = Math.round(property.monthlyRent * 0.1);
    const order = await razorpay.orders.create({
      amount: dealFee * 100,
      currency: 'INR',
      receipt: `lock_${Date.now()}`
    });

    res.json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      dealFee
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyDealLockPayment = async (req, res, next) => {
  try {
    const { propertyId, tenantName, tenantPhone, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ success: false, message: 'Invalid deal lock payment signature.' });
    }

    const property = await Property.findById(propertyId);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found.' });

    const dealFee = Math.round(property.monthlyRent * 0.1);
    property.status = 'LOCKED_RENTED';
    property.lockedByTenantName = String(tenantName || '').trim();
    property.lockedByTenantPhone = String(tenantPhone || '').trim();
    property.dealLockFee = dealFee;
    property.dealPaymentId = razorpay_payment_id;
    property.ownerPriorIntimationConfirmed = true;
    await property.save();

    await Transaction.create({
      type: 'DEAL_LOCK_FEE',
      amount: dealFee,
      propertyId: property._id,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      status: 'PAID'
    });

    res.json({
      success: true,
      message: 'Deal locked with prior owner intimation recorded! House is now marked BOOKED / RENTED.',
      ownerDetails: {
        ownerName: property.ownerName,
        ownerPhone: property.ownerPhone,
        exactAddress: property.exactAddress,
        gpsLocation: property.gpsLocation,
        googleMapsUrl: property.googleMapsUrl
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.recordDirectAdvance = async (req, res, next) => {
  try {
    const { propertyId, advanceAmount, utrNumber } = req.body;
    const amt = Number(advanceAmount);
    const cleanUtr = String(utrNumber || '').trim();

    if (!propertyId || !amt || amt <= 0 || !cleanUtr) {
      return res.status(400).json({
        success: false,
        message: 'Valid advance amount and UTR reference ID are required.'
      });
    }

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found.' });
    }

    property.directAdvanceAmount = amt;
    property.directAdvanceUtr = cleanUtr;
    property.advanceCompleted = true;
    await property.save();

    res.json({
      success: true,
      message: `Saved! Direct Advance ₹${amt.toLocaleString('en-IN')} with UTR "${cleanUtr}" is recorded.`,
      directAdvance: {
        propertyId: property._id,
        advanceAmount: property.directAdvanceAmount,
        utrNumber: property.directAdvanceUtr,
        advanceCompleted: property.advanceCompleted
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.requestReopen = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { vacateReason, reopenFee } = req.body;

    if (!vacateReason || !String(vacateReason).trim()) {
      return res.status(400).json({ success: false, message: 'Please provide the vacate reason.' });
    }

    const property = await Property.findById(id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found.' });

    property.vacateReason = String(vacateReason).trim();
    property.reopenFee = Number(reopenFee || 250);
    property.reopenRequestedAt = new Date();
    property.status = 'REOPEN_PENDING';
    property.advanceCompleted = false;
    property.directAdvanceAmount = 0;
    property.directAdvanceUtr = '';
    property.ownerPriorIntimationConfirmed = false;
    await property.save();

    res.json({
      success: true,
      message: 'Re-open request submitted with vacate reason. Once admin approves, the home will return to AVAILABLE.'
    });
  } catch (err) {
    next(err);
  }
};

exports.getAdminDashboard = async (req, res, next) => {
  try {
    const properties = await Property.find().sort({ createdAt: -1 }).lean();
    const visits = await VisitBooking.find({ status: { $in: ['PAID_SCHEDULED', 'VISITED', 'PAID'] } })
      .populate('propertyId', 'title area exactAddress gpsLocation googleMapsUrl monthlyRent ownerName ownerPhone status')
      .sort({ createdAt: -1 })
      .lean();
    const transactions = await Transaction.find({ status: 'PAID' }).lean();

    let ownerEarnings = 0;
    let dealEarnings = 0;
    let visitEarnings = 0;

    for (const t of transactions) {
      if (t.type === 'OWNER_LISTING_FEE') ownerEarnings += Number(t.amount || 0);
      else if (t.type === 'DEAL_LOCK_FEE') dealEarnings += Number(t.amount || 0);
      else if (t.type === 'VISIT_FEE') visitEarnings += Number(t.amount || 0);
    }

    res.json({
      success: true,
      summary: {
        totalPlatformEarnings: ownerEarnings + dealEarnings + visitEarnings,
        ownerEarnings,
        dealEarnings,
        visitEarnings
      },
      visits,
      properties
    });
  } catch (err) {
    next(err);
  }
};

exports.approveProperty = async (req, res, next) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found.' });

    property.status = 'AVAILABLE';
    await property.save();

    res.json({ success: true, message: 'Property approved and is now LIVE (AVAILABLE).' });
  } catch (err) {
    next(err);
  }
};

exports.deleteProperty = async (req, res, next) => {
  try {
    const deleted = await Property.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Property not found.' });

    res.json({ success: true, message: 'Property deleted permanently.' });
  } catch (err) {
    next(err);
  }
};
