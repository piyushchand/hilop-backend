/**
 * Plan Controller
 * Handles plan operations like create, update, delete, and list all plans
 */
const { validationResult } = require('express-validator');
const Plan = require('./plan.model');
const async_handler = require('../../../middleware/async');

/**
 * @desc    Get all plans
 * @route   GET /api/v1/plans
 * @access  Public
 */
const get_all_plans = async_handler(async (req, res) => {
  // Get all active plans sorted by number of months
  const plans = await Plan.find({ is_active: true }).sort('months');
  
  res.status(200).json({
    success: true,
    data: plans
  });
});

/**
 * @desc    Get plan by ID
 * @route   GET /api/v1/plans/:id
 * @access  Public
 */
const get_plan_by_id = async_handler(async (req, res) => {
  const plan = await Plan.findById(req.params.id);
  
  if (!plan) {
    return res.status(404).json({
      success: false,
      message: 'Plan not found'
    });
  }
  
  res.status(200).json({
    success: true,
    data: plan
  });
});

/**
 * @desc    Create new plan
 * @route   POST /api/v1/plans
 * @access  Admin
 */
const create_plan = async_handler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Create plan
  const plan = await Plan.create(req.body);
  
  res.status(201).json({
    success: true,
    data: plan
  });
});

/**
 * @desc    Update plan
 * @route   PUT /api/v1/plans/:id
 * @access  Admin
 */
const update_plan = async_handler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Update plan
  const plan = await Plan.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );
  
  if (!plan) {
    return res.status(404).json({
      success: false,
      message: 'Plan not found'
    });
  }
  
  res.status(200).json({
    success: true,
    data: plan
  });
});

/**
 * @desc    Delete plan (set inactive)
 * @route   DELETE /api/v1/plans/:id
 * @access  Admin
 */
const delete_plan = async_handler(async (req, res) => {
  // Don't actually delete, just set inactive
  const plan = await Plan.findByIdAndUpdate(
    req.params.id,
    { is_active: false },
    { new: true }
  );
  
  if (!plan) {
    return res.status(404).json({
      success: false,
      message: 'Plan not found'
    });
  }
  
  res.status(200).json({
    success: true,
    data: {}
  });
});

// Export all controller functions
module.exports = {
  get_all_plans,
  get_plan_by_id,
  create_plan,
  update_plan,
  delete_plan
};
