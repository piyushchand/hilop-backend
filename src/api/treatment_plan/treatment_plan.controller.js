const mongoose = require('mongoose');
const asyncHandler = require('../../../middleware/async');
const TreatmentPlan = require('./treatment_plan.model');



/**
 * @desc    Get all treatment plans for current user
 * @route   GET /api/v1/treatment-plans
 * @access  Private
 */
exports.get_user_treatment_plans = asyncHandler(async (req, res) => {
  const user_id = req.user.id;

  const treatment_plans = await TreatmentPlan.find({ user_id })
    .populate('product_id', 'name description price image_urls')
    .populate('test_result_id', 'test_id')
    .sort('-created_at');

  res.status(200).json({
    success: true,
    count: treatment_plans.length,
    data: treatment_plans
  });
});

/**
 * @desc    Get a single treatment plan by ID
 * @route   GET /api/v1/treatment-plans/:id
 * @access  Private
 */
exports.get_treatment_plan = asyncHandler(async (req, res) => {
  const user_id = req.user.id;
  const treatment_plan_id = req.params.id;

  // Validate ObjectId format
  if (!mongoose.Types.ObjectId.isValid(treatment_plan_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid treatment plan ID format'
    });
  }

  const treatment_plan = await TreatmentPlan.findOne({
    _id: treatment_plan_id,
    user_id
  }).populate('product_id', 'name description price image_urls');

  if (!treatment_plan) {
    return res.status(404).json({
      success: false,
      message: 'Treatment plan not found'
    });
  }

  res.status(200).json({
    success: true,
    data: treatment_plan
  });
});

/**
 * @desc    Update treatment plan purchased count (typically called after checkout)
 * @route   PUT /api/v1/treatment-plans/:id/update-purchased
 * @access  Private
 */
exports.update_purchased_count = asyncHandler(async (req, res) => {
  const user_id = req.user.id;
  const treatment_plan_id = req.params.id;
  const { increment_by = 1 } = req.body;

  // Validate ObjectId format
  if (!mongoose.Types.ObjectId.isValid(treatment_plan_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid treatment plan ID format'
    });
  }

  // Find and update the treatment plan
  const treatment_plan = await TreatmentPlan.findOne({
    _id: treatment_plan_id,
    user_id
  });

  if (!treatment_plan) {
    return res.status(404).json({
      success: false,
      message: 'Treatment plan not found'
    });
  }

  // Update the purchased count
  treatment_plan.purchased_count += parseInt(increment_by, 10);
  
  // Check if the treatment plan is now complete
  if (treatment_plan.purchased_count >= treatment_plan.total_count) {
    treatment_plan.is_completed = true;
  }

  await treatment_plan.save();

  res.status(200).json({
    success: true,
    message: 'Treatment plan updated successfully',
    data: treatment_plan
  });
});

/**
 * @desc    Get all treatment plans (admin only)
 * @route   GET /api/v1/treatment-plans/admin
 * @access  Admin
 */
exports.get_all_treatment_plans = asyncHandler(async (req, res) => {
  const treatment_plans = await TreatmentPlan.find()
    .populate('user_id', 'name email')
    .populate('product_id', 'name')
    .populate('test_result_id', 'test_id')
    .sort('-created_at');

  res.status(200).json({
    success: true,
    count: treatment_plans.length,
    data: treatment_plans
  });
});

/**
 * @desc    Get treatment plan dashboard stats for a user
 * @route   GET /api/v1/treatment-plans/dashboard
 * @access  Private
 */
exports.get_dashboard_stats = asyncHandler(async (req, res) => {
  const user_id = req.user.id;

  // Get all active treatment plans for the user
  const treatment_plans = await TreatmentPlan.find({ user_id })
    .populate('product_id', 'name image_urls price');
  
  // Calculate statistics
  const completed_plans = treatment_plans.filter(plan => plan.is_completed).length;
  const active_plans = treatment_plans.filter(plan => !plan.is_completed).length;
  
  // Calculate overall progress percentage
  let total_products_recommended = 0;
  let total_products_purchased = 0;
  
  treatment_plans.forEach(plan => {
    total_products_recommended += plan.total_count;
    total_products_purchased += Math.min(plan.purchased_count, plan.total_count); // Cap at total_count
  });
  
  const overall_progress = total_products_recommended > 0 
    ? Math.round((total_products_purchased / total_products_recommended) * 100)
    : 0;
  
  // Get in-progress plans with details
  const in_progress_plans = treatment_plans
    .filter(plan => !plan.is_completed)
    .map(plan => {
      const progress_percentage = Math.round((plan.purchased_count / plan.total_count) * 100);
      return {
        _id: plan._id,
        product_name: plan.product_id.name,
        image_url: plan.image_url || (plan.product_id.image_urls && plan.product_id.image_urls.length > 0 ? plan.product_id.image_urls[0] : null),
        dosage_schedule: plan.dosage_schedule,
        progress: `${plan.purchased_count}/${plan.total_count}`,
        progress_percentage: progress_percentage,
        remaining: plan.total_count - plan.purchased_count
      };
    });
  
  res.status(200).json({
    success: true,
    data: {
      total_plans: treatment_plans.length,
      completed_plans,
      active_plans,
      overall_progress,
      in_progress_plans
    }
  });
});
