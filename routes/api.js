const express = require('express');
const router = express.Router();
const upload = require('../middlewares/upload');
const adminAuth = require('../middlewares/adminAuth');
const userAuth = require('../middlewares/userAuth');
const rateLimit = require('../middlewares/rateLimit');
const authLimit=rateLimit(15);
const orderLimit=rateLimit(12);
const ctrl = require('../controllers/propertyController');
const visitCtrl = require('../controllers/visitController');

// Health check for keep-alive monitors
router.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

// Registration & Login
router.post('/auth/register', authLimit, ctrl.registerUser);
router.post('/auth/login', authLimit, ctrl.loginUser);

// Owner listing + 10% fee
router.post(
  '/properties/order', orderLimit,
  upload.fields([
    { name: 'photos', maxCount: 8 },
    { name: 'video', maxCount: 1 },
    { name: 'panorama', maxCount: 1 }
  ]),
  ctrl.createPropertyOrder
);
router.post('/properties/verify', ctrl.verifyPropertyPayment);

// Public houses
router.get('/properties', ctrl.getProperties);

// Tenant ₹250 site visit
router.post('/visits/order', orderLimit, ctrl.createVisitOrder);
router.post('/visits/verify', ctrl.verifyVisitPayment);
router.get('/visits/all', adminAuth, visitCtrl.getAllVisits);
router.patch('/visits/:id/intimation', adminAuth, visitCtrl.updateIntimationStatus);
router.patch('/visits/:id/status', adminAuth, visitCtrl.updateVisitStatus);
router.delete('/admin/visits/:id', adminAuth, visitCtrl.deleteVisit);

// Tenant 10% deal lock + direct advance/UTR
router.post('/deals/order', orderLimit, ctrl.createDealLockOrder);
router.post('/deals/verify', ctrl.verifyDealLockPayment);
router.post('/deals/direct-advance', ctrl.recordDirectAdvance);

// Owner vacate re-open request
router.post('/properties/:id/reopen-request', userAuth, ctrl.requestReopen);

// Admin routes
router.get('/account',userAuth,ctrl.account);
router.patch('/admin/accounts/verify',authLimit,adminAuth,ctrl.verifyAccount);
router.patch('/admin/properties/:id/advance-review',authLimit,adminAuth,ctrl.reviewAdvance);
router.use('/admin',authLimit);
router.get('/admin/dashboard', adminAuth, ctrl.getAdminDashboard);
router.patch('/admin/properties/:id/approve', adminAuth, ctrl.approveProperty);
router.delete('/admin/properties/:id', adminAuth, ctrl.deleteProperty);
router.delete('/properties/:id', adminAuth, ctrl.deleteProperty);

module.exports = router;
