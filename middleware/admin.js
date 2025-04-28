/**
 * Admin Middleware
 * Verifies that the authenticated user has admin privileges
 */

const admin = (req, res, next) => {
  // Check if user exists and is an admin
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      error: 'Access denied. Admin privileges required.'
    });
  }
  next();
};

module.exports = admin;
