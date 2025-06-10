const express = require('express');
const { protect, authorize } = require('../../../middleware/auth');
const treatment_plan_controller = require('./treatment_plan.controller');

const router = express.Router();

// User routes
router.get('/user', protect, treatment_plan_controller.get_user_treatment_plans);
router.get('/dashboard', protect, treatment_plan_controller.get_dashboard_stats);
router.get('/:id', protect, treatment_plan_controller.get_treatment_plan);
router.put('/:id/update-progress', protect, treatment_plan_controller.update_purchased_count);

// Admin routes
router.get('/admin', protect, authorize('admin'), treatment_plan_controller.get_all_treatment_plans);

module.exports = router;
