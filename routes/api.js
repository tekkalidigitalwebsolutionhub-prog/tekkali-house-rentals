const express = require('express');
const router = express.Router();
const upload = require('../middlewares/upload');
const adminAuth = require('../middlewares/adminAuth');
const ctrl = require('../controllers/propertyController');
const visitCtrl = require('../controllers/visitController');

// Health check for keep-alive monitors
router.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

// Registration & Login
router.post('/auth/register', ctrl.registerUser);
router.post('/auth/login', ctrl.loginUser);

// Owner listing + 10% fee
router.post(
  '/properties/order',
  upload.fields([
    { name: 'photos', maxCount: 8 },
    { name: 'video', maxCount: 1 }
  ]),
  ctrl.createPropertyOrder
);
router.post('/properties/verify', ctrl.verifyPropertyPayment);

// Public houses
router.get('/properties', ctrl.getProperties);

// Tenant ₹250 site visit
router.post('/visits/order', ctrl.createVisitOrder);
router.post('/visits/verify', ctrl.verifyVisitPayment);
router.get('/visits/all', adminAuth, visitCtrl.getAllVisits);
router.patch('/visits/:id/intimation', adminAuth, visitCtrl.updateIntimationStatus);
router.patch('/visits/:id/status', adminAuth, visitCtrl.updateVisitStatus);
router.delete('/admin/visits/:id', adminAuth, visitCtrl.deleteVisit);

// Tenant 10% deal lock + direct advance/UTR
router.post('/deals/order', ctrl.createDealLockOrder);
router.post('/deals/verify', ctrl.verifyDealLockPayment);
router.post('/deals/direct-advance', ctrl.recordDirectAdvance);

// Owner vacate re-open request
router.post('/properties/:id/reopen-request', ctrl.requestReopen);

// Admin routes
router.get('/admin/dashboard', adminAuth, ctrl.getAdminDashboard);
router.patch('/admin/properties/:id/approve', adminAuth, ctrl.approveProperty);
router.delete('/admin/properties/:id', adminAuth, ctrl.deleteProperty);
router.delete('/properties/:id', adminAuth, ctrl.deleteProperty);

module.exports = router;
