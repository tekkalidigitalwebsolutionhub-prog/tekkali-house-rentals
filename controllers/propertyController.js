const crypto = require('crypto');
const razorpay = require('../config/razorpay');
const cloudinary = require('../config/cloudinary');
const Property = require('../models/Property');
const VisitBooking = require('../models/VisitBooking');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const {Tenancy}=require('../models/RentalOS');
const {hashPassword,checkPassword,signToken,readToken,publicMap}=require('../config/security');
const {getCoords}=require('../config/rentalRules');
const publicFields='city panoramaUrl featuredUntil fieldVerifiedAt title area monthlyRent availabilityWindow availableFromDate photos videoUrl status category bedrooms preferredTenants amenities currentBillOption waterBillOption deposit description publishLocation gpsLocation googleMapsUrl createdAt';
const categories=['HOUSE','ROOM','SHOP','OFFICE','PG','OTHER'];
const text=(v,n=150)=>String(v||'').trim().slice(0,n);
const goodPhone=v=>/^\d{10}$/.test(String(v||''));
const parseIntBound=(v,d,min,max)=>{const x=Number(v);return Number.isInteger(x)&&x>=min&&x<=max?x:d;};
const validTerms=v=>v===true||v==='true';
const legacyCategory=p=>{const t=String(p.title||'').toLowerCase();return /shop|commercial|company/.test(t)?'SHOP':/office/.test(t)?'OFFICE':/hostel|\bpg\b/.test(t)?'PG':/bhk|house|portion|flat/.test(t)?'HOUSE':/room/.test(t)?'ROOM':'OTHER';};
async function captured(orderId,paymentId,amount){
  const p=await razorpay.payments.fetch(paymentId);
  return p.order_id===orderId && p.status==='captured' && p.currency==='INR' && Number(p.amount)===Math.round(Number(amount)*100);
}
async function recordPayment(type,orderId,paymentId,propertyId,amount,status='PAID'){
  const old=await Transaction.findOne({type,razorpayPaymentId:paymentId}).lean();
  if(old && !old.ledgerKey) return old;
  return Transaction.findOneAndUpdate({ledgerKey:orderId},{$set:{type,razorpayOrderId:orderId,razorpayPaymentId:paymentId,propertyId,amount,status}},{upsert:true,new:true,setDefaultsOnInsert:true});
}
function publicProperty(p){
  const {gpsLocation,googleMapsUrl,publishLocation,...safe}=p;
  return {...safe,category:p.category&&p.category!=='OTHER'?p.category:legacyCategory(p),city:p.city||'Tekkali',coordinates:getCoords(p),publicMapUrl:publicMap(p)};
}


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

    if (!name || !/^[0-9]{10}$/.test(phone) || !['OWNER', 'TENANT'].includes(role) || password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Name, valid 10-digit phone, role (OWNER or TENANT), and password (8–128 chars) are required.'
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

    const user = await User.create({ name, phone, role, password: await hashPassword(password) });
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

    if (!goodPhone(phone) || !password || password.length>128) {
      return res.status(400).json({ success: false, message: 'Phone number and password are required.' });
    }

    const user = await User.findOne({ phone });
    if (!user || password.length>128 || !(await checkPassword(password,user.password))) {
      return res.status(401).json({ success: false, message: 'Invalid phone number or password.' });
    }
    if(!user.password.startsWith('scrypt$')){
      user.password=await hashPassword(password);
      await user.save();
    }
    res.json({success:true,user:{name:user.name,phone:user.phone,role:user.role,phoneVerified:user.phoneVerified},
      token:signToken({kind:'user',id:String(user._id)})});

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

    if (!title || !area || !exactAddress || !rentNum || rentNum < 500 || !ownerName || !goodPhone(ownerPhone) || !Number.isFinite(rentNum) || rentNum > 10000000) {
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

    const pano=(req.files?.panorama||[])[0];
    const panoramaUrl=pano?await uploadBufferToCloudinary(pano.buffer,'tekkali-rentals/panoramas','image'):'';
    const ownerListingFee = Math.round(rentNum * 0.1);

    const order = await razorpay.orders.create({
      amount: ownerListingFee * 100,
      currency: 'INR',
      receipt: `list_${Date.now()}`
    });

    const cleanArea = String(area).trim();
    const availWindow = availabilityWindow === 'WITHIN_1_MONTH' ? 'WITHIN_1_MONTH' : 'IMMEDIATE';

    const property = await Property.create({
      city:text(req.body.city,80)||'Tekkali',
      panoramaUrl:panoramaUrl,
      category: categories.includes(req.body.category)?req.body.category:'OTHER',
      bedrooms: req.body.bedrooms===''||req.body.bedrooms==null?undefined:parseIntBound(req.body.bedrooms,undefined,0,20),
      preferredTenants:['ANY','FAMILY','BACHELORS'].includes(req.body.preferredTenants)?req.body.preferredTenants:'ANY',
      amenities: String(req.body.amenities||'').split('|').filter(v=>['24x7 Water','Two-Wheeler Parking','Car Parking','Separate Entrance'].includes(v)),
      currentBillOption:text(req.body.currentBillOption),
      waterBillOption:text(req.body.waterBillOption),
      deposit:req.body.deposit===''||req.body.deposit==null?undefined:Math.max(0,Number(req.body.deposit)||0),
      description:text(req.body.description,1000),
      publishLocation:validTerms(req.body.publishLocation),
      title: text(title),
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

    if(property.razorpayOrderId!==razorpay_order_id) return res.status(400).json({success:false,message:'Order does not match listing.'});
    if(!await captured(razorpay_order_id,razorpay_payment_id,property.ownerListingFee)) return res.status(409).json({success:false,message:'Payment is not captured or amount is incorrect. Contact support if debited.'});
    if(property.status==='REJECTED'&&!property.ownerPaid){
      await recordPayment('OWNER_LISTING_FEE',razorpay_order_id,razorpay_payment_id,property._id,property.ownerListingFee,'REVIEW_REQUIRED');
      return res.status(409).json({success:false,message:'Listing was archived. Captured payment requires admin reconciliation.'});
    }
    if(!property.ownerPaid){
      await Property.updateOne({_id:property._id,status:'PENDING_PAYMENT',ownerPaid:false},{$set:{ownerPaid:true,razorpayPaymentId:razorpay_payment_id,status:'PENDING_APPROVAL'}});
    }
    await recordPayment('OWNER_LISTING_FEE',razorpay_order_id,razorpay_payment_id,property._id,property.ownerListingFee);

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
    const page = parseIntBound(req.query.page,1,1,10000);
    const limit = parseIntBound(req.query.limit,12,1,50);
    const area = String(req.query.area || 'ALL').trim();
    const statusFilter = String(req.query.statusFilter || 'ALL').trim();
    const search = text(req.query.search,120);

    const filter = {
      status: { $in: ['AVAILABLE', 'LOCKED_RENTED', 'REOPEN_PENDING'] }
    };

    const city=text(req.query.city,80);
    if(city&&city!=='ALL'){
      if(city==='Tekkali')filter.$and=[{$or:[{city:'Tekkali'},{city:{$exists:false}}]}];
      else filter.city=city;
    }
    if(req.query.id&&/^[0-9a-f]{24}$/i.test(String(req.query.id)))filter._id=req.query.id;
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

    const maxRent=Number(req.query.maxRent);
    if(Number.isFinite(maxRent)&&maxRent>0) filter.monthlyRent={$lte:maxRent};
    const minRent=Number(req.query.minRent);
    if(Number.isFinite(minRent)&&minRent>0) filter.monthlyRent={...(filter.monthlyRent||{}),$gte:minRent};
    const type=text(req.query.category);
    if(categories.includes(type)){
      const legacyRegex={HOUSE:/bhk|house|portion|flat/i,SHOP:/shop|commercial|company/i,OFFICE:/office/i,PG:/hostel|\bpg\b/i,ROOM:/room/i};
      const catOr=[{category:type}];
      if(legacyRegex[type]) catOr.push({$and:[{$or:[{category:{$exists:false}},{category:'OTHER'}]},{title:legacyRegex[type]}]});
      filter.$and=[...(filter.$and||[]),{$or:catOr}];
    }
    if(['ANY','FAMILY','BACHELORS'].includes(req.query.preferredTenants)&&req.query.preferredTenants!=='ANY') filter.preferredTenants={$in:[req.query.preferredTenants,'ANY']};
    if(req.query.sort==='FEATURED')filter.featuredUntil={$gt:new Date()};
    const sort=req.query.sort==='FEATURED'?{featuredUntil:-1,createdAt:-1}:req.query.sort==='RENT_LOW'?{monthlyRent:1,createdAt:-1}:req.query.sort==='RENT_HIGH'?{monthlyRent:-1,createdAt:-1}:{createdAt:-1};
    const dbAreas = await Property.distinct('area', {
      status: { $in: ['AVAILABLE', 'LOCKED_RENTED', 'REOPEN_PENDING'] }
    });
    const areas = Array.from(new Set([...DEFAULT_AREAS, ...(dbAreas || []).filter(Boolean)]));

    const total = await Property.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const properties = await Property.find(filter)
      .select(publicFields)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    res.json({
      success: true,
      properties:properties.map(publicProperty),
      areas,
      cities:Array.from(new Set(["Tekkali",...(await Property.distinct("city",{status:{$in:["AVAILABLE","LOCKED_RENTED","REOPEN_PENDING"]}})).filter(Boolean)])),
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

    if (!propertyId || !tenantName || !goodPhone(tenantPhone) || !visitDate || !visitTime || !/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || visitDate < new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})) {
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

    if(booking.razorpayOrderId!==razorpay_order_id) return res.status(400).json({success:false,message:'Order does not match booking.'});
    if(!await captured(razorpay_order_id,razorpay_payment_id,booking.visitFee||VISIT_FEE)) return res.status(409).json({success:false,message:'Payment is not captured. Contact support if debited.'});
    if(booking.status==='CANCELLED'){
      if(!await Transaction.exists({razorpayPaymentId:razorpay_payment_id,status:'PAID'}))await recordPayment('VISIT_FEE',razorpay_order_id,razorpay_payment_id,booking.propertyId,booking.visitFee||VISIT_FEE,'REVIEW_REQUIRED');
      return res.status(409).json({success:false,message:'Visit was cancelled. Contact support for payment reconciliation.'});
    }
    await VisitBooking.updateOne({_id:booking._id,status:'PENDING_PAYMENT'},{$set:{status:'PAID_SCHEDULED',razorpayPaymentId:razorpay_payment_id}});
    await recordPayment('VISIT_FEE',razorpay_order_id,razorpay_payment_id,booking.propertyId,booking.visitFee||VISIT_FEE);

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
    const { propertyId, tenantName, tenantPhone, ownerPriorIntimationConfirmed, legalTermsAccepted } = req.body;
    if(!text(tenantName)||!goodPhone(tenantPhone)) return res.status(400).json({success:false,message:'Valid tenant name and phone required.'});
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

    const dealFee = Math.round(property.monthlyRent * 0.1);
    const order = await razorpay.orders.create({
      amount: dealFee * 100,
      currency: 'INR',
      receipt: `lock_${Date.now()}`
    });

    await Transaction.create({ledgerKey:order.id,type:'DEAL_LOCK_FEE',propertyId:property._id,amount:dealFee,razorpayOrderId:order.id,status:'PENDING',tenantName:text(tenantName),tenantPhone:String(tenantPhone)});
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

    const order=await Transaction.findOne({ledgerKey:razorpay_order_id,type:'DEAL_LOCK_FEE',propertyId:property._id});
    if(!order||order.tenantPhone!==String(tenantPhone)||order.tenantName!==text(tenantName)) return res.status(400).json({success:false,message:'Order does not match this tenant and property. Contact support for older pending orders.'});
    if(!await captured(razorpay_order_id,razorpay_payment_id,order.amount)) return res.status(409).json({success:false,message:'Payment is not captured. Contact support if debited.'});
    if(order.status==='REVIEW_REQUIRED') return res.status(409).json({success:false,message:'Payment already awaiting admin review.'});
    if(order.status==='PAID' && property.dealPaymentId!==razorpay_payment_id) return res.status(409).json({success:false,message:'This order has already been completed.'});
    const locked=order.status==='PAID'?property:await Property.findOneAndUpdate({_id:property._id,status:'AVAILABLE'},{$set:{status:'LOCKED_RENTED',lockedByTenantName:order.tenantName,lockedByTenantPhone:order.tenantPhone,dealLockFee:order.amount,dealPaymentId:razorpay_payment_id,ownerPriorIntimationConfirmed:true}},{new:true});
    if(!locked){
      const current=await Property.findById(property._id);
      if(!current||current.dealPaymentId!==razorpay_payment_id){
        await Transaction.updateOne({_id:order._id},{$set:{razorpayPaymentId:razorpay_payment_id,status:'REVIEW_REQUIRED'}});
        return res.status(409).json({success:false,message:'Another tenant locked this property. Payment recorded for admin review; contact support for reconciliation/refund.'});
      }
    }
    await Transaction.updateOne({_id:order._id},{$set:{razorpayPaymentId:razorpay_payment_id,status:'PAID'}});
    const advanceToken=signToken({kind:'advance',id:String(property._id),payment:razorpay_payment_id},86400*30);

    res.json({
      success: true,
      message: 'Deal locked with prior owner intimation recorded! House is now marked BOOKED / RENTED.',
      advanceToken,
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

    if (!propertyId || !Number.isFinite(amt) || amt <= 0 || amt>10000000 || !/^[a-zA-Z0-9-]{4,80}$/.test(cleanUtr)) {
      return res.status(400).json({
        success: false,
        message: 'Valid advance amount and UTR reference ID are required.'
      });
    }

    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found.' });
    }

    const token=readToken(req.body.advanceToken);
    if(!token||token.kind!=='advance'||token.id!==String(property._id)||token.payment!==property.dealPaymentId||property.status!=='LOCKED_RENTED') return res.status(403).json({success:false,message:'Only the confirmed deal holder may submit an advance reference.'});
    if(property.advanceReview==='VERIFIED') return res.status(409).json({success:false,message:'Already verified. Contact support for changes.'});
    const updated=await Property.findOneAndUpdate({_id:property._id,dealPaymentId:token.payment,status:'LOCKED_RENTED',advanceReview:{$ne:'VERIFIED'}},{$set:{directAdvanceAmount:amt,directAdvanceUtr:cleanUtr,advanceCompleted:false,advanceReview:'PENDING'}},{new:true});
    if(!updated)return res.status(409).json({success:false,message:'Property changed or advance verified. Contact support.'});

    res.json({
      success: true,
      message: `Saved! Direct Advance ₹${amt.toLocaleString('en-IN')} with UTR "${cleanUtr}" is recorded for admin review (not verified).`,
      directAdvance: {
        propertyId: property._id,
        advanceAmount: updated.directAdvanceAmount,
        utrNumber: updated.directAdvanceUtr,
        advanceCompleted: updated.advanceCompleted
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

    if(!req.user.phoneVerified||req.user.role!=='OWNER'||req.user.phone!==property.ownerPhone||property.status!=='LOCKED_RENTED') return res.status(403).json({success:false,message:'Verified property owner only.'});
    if(await Tenancy.exists({propertyId:property._id,open:true}))return res.status(409).json({success:false,message:'Close or decline the active tenancy record before requesting re-open.'});
    property.vacateReason = text(vacateReason,500);
    property.reopenFee = 250;
    property.reopenRequestedAt = new Date();
    property.status = 'REOPEN_PENDING';
    // Preserve prior deal records until approved by admin.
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
      properties,
      paymentReview:await Transaction.find({status:'REVIEW_REQUIRED'}).lean()
    });
  } catch (err) {
    next(err);
  }
};

exports.approveProperty = async (req, res, next) => {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ success: false, message: 'Property not found.' });

    if(!['PENDING_APPROVAL','REOPEN_PENDING'].includes(property.status)||!property.ownerPaid) return res.status(409).json({success:false,message:'Only paid pending listings or reopen requests may be approved.'});
    if(property.status==='REOPEN_PENDING'){
      if(await Tenancy.exists({propertyId:property._id,open:true}))return res.status(409).json({success:false,message:'Close tenancy record before reopening.'});
      property.lockedByTenantName='';property.lockedByTenantPhone='';property.dealPaymentId='';property.directAdvanceUtr='';property.directAdvanceAmount=0;property.advanceCompleted=false;property.advanceReview='NONE';property.ownerPriorIntimationConfirmed=false;
    }
    property.status = 'AVAILABLE';
    await property.save();

    res.json({ success: true, message: 'Property approved and is now LIVE (AVAILABLE).' });
  } catch (err) {
    next(err);
  }
};

exports.deleteProperty = async (req, res, next) => {
  try {
    const row=await Property.findById(req.params.id);
    if(!row)return res.status(404).json({success:false,message:'Property not found.'});
    if(['LOCKED_RENTED','REOPEN_PENDING'].includes(row.status)||await Tenancy.exists({propertyId:row._id,open:true}))return res.status(409).json({success:false,message:'Close the rental and resolve its records before archiving.'});
    await Property.updateOne({_id:row._id,status:row.status},{$set:{status:'REJECTED'}});
    res.json({success:true,message:'Property archived; historical records retained.'});
  } catch (err) {
    next(err);
  }
};

exports.account=async(req,res,next)=>{
  try {
    const u=req.user;
    const result={success:true,user:u,properties:[],visits:[],lockedDeals:[]};
    if(u.phoneVerified){
      if(u.role==='OWNER') result.properties=await Property.find({ownerPhone:u.phone}).select('title area monthlyRent status photos availabilityWindow availableFromDate createdAt').sort({createdAt:-1}).lean();
      else{
        result.visits=await VisitBooking.find({tenantPhone:u.phone}).select('propertyId visitDate visitTime status visitFee razorpayPaymentId').populate('propertyId','title area monthlyRent').sort({createdAt:-1}).lean();
        result.lockedDeals=await Property.find({lockedByTenantPhone:u.phone}).select('title area monthlyRent status dealLockFee dealPaymentId advanceReview directAdvanceAmount').lean();
      }
    }
    res.json(result);
  }catch(e){next(e);}
};
exports.verifyAccount=async(req,res,next)=>{
  try{
    const user=await User.findOneAndUpdate({phone:String(req.body.phone||'')},{$set:{phoneVerified:req.body.verified===true}},{new:true}).select('name phone role phoneVerified');
    if(!user)return res.status(404).json({success:false,message:'Account not found.'});
    res.json({success:true,user});
  }catch(e){next(e);}
};
exports.reviewAdvance=async(req,res,next)=>{
  try{
    const approved=req.body.approved===true;
    const p=await Property.findOneAndUpdate({_id:req.params.id,advanceReview:'PENDING'},{$set:{advanceReview:approved?'VERIFIED':'REJECTED',advanceCompleted:approved}},{new:true});
    if(!p)return res.status(409).json({success:false,message:'No pending advance.'});
    res.json({success:true,message:'Review saved.'});
  }catch(e){next(e);}
};
