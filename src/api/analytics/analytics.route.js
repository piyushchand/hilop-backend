/**
 * Analytics Routes
 * Defines API endpoints for analytics operations
 */
const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../../../middleware/auth');
const {
  getUserAnalytics,
  getUserOrders,
  getUserTreatmentPlans,
  getUserCallBookings,
  getUserWeightLossTracking,
  getUserDietLogs,
  getUserDosageTracking,
  getUserCoinHistory
} = require('./analytics.controller');

// All routes require authentication and admin access
router.use(protect);
router.use(authorize('admin'));

// Get comprehensive user analytics
router.get('/user/:userId', getUserAnalytics);

// Get specific analytics data with pagination
router.get('/user/:userId/orders', getUserOrders);
router.get('/user/:userId/treatment-plans', getUserTreatmentPlans);
router.get('/user/:userId/call-bookings', getUserCallBookings);
router.get('/user/:userId/weight-loss', getUserWeightLossTracking);
router.get('/user/:userId/diet-logs', getUserDietLogs);
router.get('/user/:userId/dosage-tracking', getUserDosageTracking);
router.get('/user/:userId/coin-history', getUserCoinHistory);

module.exports = router;
