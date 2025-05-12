/**
 * Coupon Routes
 * Routes for coupon management and validation
 */
const express = require('express');
const router = express.Router();
const coupon_controller = require('./coupon.controller');
const { 
  create_coupon_validation, 
  update_coupon_validation, 
  coupon_code_validation 
} = require('./coupon.validator');
const { protect, authorize } = require('../../../middleware/auth');

// Change the order of routes - put specific routes BEFORE parameterized routes
// User routes (protected but don't require admin role)
router.post('/validate', protect, coupon_code_validation, coupon_controller.validate_coupon);
router.post('/apply', protect, coupon_code_validation, coupon_controller.apply_coupon);
router.delete('/remove', protect, coupon_controller.remove_coupon);
router.get('/active', protect, coupon_controller.get_active_coupons);

// Admin routes with ID parameter (these should come AFTER the specific routes)
router.route('/:id')
  .get(protect, authorize('admin'), coupon_controller.get_coupon)
  .put(protect, authorize('admin'), update_coupon_validation, coupon_controller.update_coupon)
  .delete(protect, authorize('admin'), coupon_controller.delete_coupon);

// Keep the root routes at the end
router.route('/')
  .post(protect, authorize('admin'), create_coupon_validation, coupon_controller.create_coupon)
  .get(protect, authorize('admin'), coupon_controller.get_coupons);

module.exports = router;
