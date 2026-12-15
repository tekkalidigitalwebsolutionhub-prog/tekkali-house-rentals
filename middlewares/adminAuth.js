function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-passcode'];
  if (!token || token !== process.env.ADMIN_PASSCODE) {
    return res.status(401).json({ success: false, message: 'Unauthorized admin passcode' });
  }
  next();
}

module.exports = requireAdmin;
