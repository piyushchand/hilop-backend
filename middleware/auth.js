/**
 * Authentication Middleware
 * Protects routes that require authentication
 */
const jwt = require('jsonwebtoken');
const async_handler = require('./async');
const User = require('../src/api/user/user.model');
const config = require('../config/config');

/**
 * Middleware to protect routes that require authentication
 * Verifies JWT token and attaches user to request object
 */
const protect = async_handler(async (req, res, next) => {
  let token;

  // Check if authorization header exists and starts with Bearer
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    // Extract token from Bearer token
    token = req.headers.authorization.split(' ')[1];
  }

  // Check if token exists
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, config.jwt_secret);

    // Attach user to request object
    req.user = await User.findById(decoded.id);

    // Check if user exists
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if user is verified
    if (!req.user.is_verified) {
      return res.status(401).json({
        success: false,
        message: 'Please verify your account first'
      });
    }

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route'
    });
  }
});

/**
 * Middleware for role-based access control
 * @param {String} role - Role required to access the route
 * @returns {Function} Middleware function
 */
const authorize = (role) => {
  return (req, res, next) => {
    // Check if user exists and has the required role
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route'
      });
    }

    // Check if user has admin role when admin is required
    if (role === 'admin' && !req.user.is_admin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this route. Admin privileges required.'
      });
    }

    next();
  };
};

module.exports = {
  protect,
  authorize
};
