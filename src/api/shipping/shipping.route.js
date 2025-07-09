/**
 * Shipping Routes
 * Routes for shipping label generation and pickup requests
 */
const express = require('express');
const router = express.Router();
const shipping_controller = require('./shipping.controller');
const { create_pickup_validation } = require('./shipping.validator');
const { protect, authorize } = require('../../../middleware/auth');

// Admin routes (protected and require admin role)
router.get('/label/:order_id', protect, authorize('admin'), shipping_controller.generate_shipping_label);
router.post('/pickup', protect, authorize('admin'), create_pickup_validation, shipping_controller.create_pickup_request);

module.exports = router;
