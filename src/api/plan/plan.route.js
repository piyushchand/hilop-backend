/**
 * Plan routes
 * Handles API routes for plan-related operations
 */
const express = require('express');
const router = express.Router();
const { check } = require('express-validator');

// Import controller module
const plan_controller = require('./plan.controller');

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

// Get all plans - accessible to everyone
router.get('/', plan_controller.get_all_plans);

// Get plan by ID - accessible to everyone
router.get('/:id', plan_controller.get_plan_by_id);

// Create new plan - admin only
router.post('/', protect, admin,
  [
    check('name', 'Plan name is required').not().isEmpty(),
    check('months', 'Duration in months is required').isNumeric().toInt(),
    check('discount', 'Discount must be a number').optional().isNumeric().toFloat(),
    check('discount_type', 'Discount type must be percentage or fixed').optional().isIn(['percentage', 'fixed'])
  ],
  plan_controller.create_plan
);

// Update plan - admin only
router.put('/:id', protect, admin,
  [
    check('name', 'Plan name is required').optional().not().isEmpty(),
    check('months', 'Duration in months must be a number').optional().isNumeric().toInt(),
    check('discount', 'Discount must be a number').optional().isNumeric().toFloat(),
    check('discount_type', 'Discount type must be percentage or fixed').optional().isIn(['percentage', 'fixed']),
    check('is_active', 'Status must be boolean').optional().isBoolean().toBoolean()
  ],
  plan_controller.update_plan
);

// Delete plan - admin only
router.delete('/:id', protect, admin, plan_controller.delete_plan);

module.exports = router;
