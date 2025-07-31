/**
 * Dashboard Routes
 * Routes for dashboard statistics and analytics
 */
const express = require('express');
const router = express.Router();
const dashboard_controller = require('./dashboard.controller');
const { protect } = require('../../../middleware/auth');

// Admin middleware to check if user is an admin
const admin = (req, res, next) => {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Access denied: Admin privileges required'
    });
  }
  next();
};

// Protect all routes
router.use(protect);
router.use(admin);

// Dashboard routes
router.get('/stats', dashboard_controller.get_dashboard_stats);
router.get('/orders', dashboard_controller.get_order_stats);
router.get('/revenue', dashboard_controller.get_revenue_stats);

module.exports = router;
