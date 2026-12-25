const {safeEqual}=require('../config/security');
function requireAdmin(req, res, next) {
  const expectedPasscode = String(process.env.ADMIN_PASSCODE || '').trim();
  const token = String(req.headers['x-admin-passcode'] || '').trim();

  if (!expectedPasscode || !token || !safeEqual(token,expectedPasscode)) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized admin passcode'
    });
  }

  next();
}

module.exports = requireAdmin;
