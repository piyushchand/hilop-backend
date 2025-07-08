/**
 * Eligibility Controller
 * Handles eligibility-related operations for different features
 */
const Order = require('../order/order.model');
const Prescription = require('../prescription/prescription.model');
const User = require('../user/user.model');
const CoinRange = require('../coin/coin_range.model');
const DosageCheckin = require('../dosage/dosage_checkin.model');
const TreatmentPlan = require('../treatment_plan/treatment_plan.model');
const { get_company_data } = require('../../../utils/companyService');
const coin_service = require('../coin/coin_service');
const async_handler = require('../../../middleware/async');

/**
 * Check user's eligibility for various features
 * @route GET /api/v1/eligibility
 * @access Private
 */
const check_eligibility = async_handler(async (req, res) => {
  const user_id = req.user.id;
  
  // Find orders that have been delivered to the user
  const delivered_orders = await Order.find({
    user: user_id,
    status: 'delivered',
    'payment.status': 'completed'
  }).populate({
    path: 'items.product',
    select: 'supports_weight_loss_tracking enable_diet_reminders name duration_days'
  });
  
  // Check if any of the delivered orders contain weight loss or diet tracking products
  let weight_loss_eligible = false;
  let diet_tracking_eligible = false;
  let next_kit = false;
  let has_active_dosages = false;
  
  // Get the threshold days from company data
  const company_data = await get_company_data();
  const threshold_days = company_data.product?.auto_add_threshold_days || 15;
  const today = new Date();
  
  // Track products by their IDs to handle multiple quantities across orders
  const product_expiry_map = new Map(); // Map to track product expiration dates
  
  for (const order of delivered_orders) {
    for (const item of order.items) {
      // Skip if product reference is null or undefined
      if (!item.product) continue;
      
      // Check if this product supports progress tracking
      if (item.product.supports_weight_loss_tracking) {
        weight_loss_eligible = true;
      }
      
      // Check if this product supports diet tracking
      if (item.product.enable_diet_reminders) {
        diet_tracking_eligible = true;
      }
      
      // Check if product is about to expire (within threshold days), accounting for quantity
      if (item.product.duration_days) {
        const product_id = item.product._id.toString();
        const purchase_date = order.createdAt;
        const quantity = item.quantity || 1; // Default to 1 if quantity is not available
        
        // Calculate total duration based on quantity (e.g., 2 products with 30 days = 60 days)
        const total_duration = item.product.duration_days * quantity;
        
        // Calculate expiry date based on total duration
        const expiry_date = new Date(purchase_date);
        expiry_date.setDate(expiry_date.getDate() + total_duration);
        
        // Check if we already have an expiry date for this product from another order
        if (product_expiry_map.has(product_id)) {
          const existing_expiry = product_expiry_map.get(product_id);
          // Only update if this expiry date is later than what we already have
          if (expiry_date > existing_expiry) {
            product_expiry_map.set(product_id, expiry_date);
          }
        } else {
          product_expiry_map.set(product_id, expiry_date);
        }
      }
    }
  }

  // Now check all product expiry dates against the threshold
  for (const [product_id, expiry_date] of product_expiry_map.entries()) {
    const days_until_expiry = Math.ceil((expiry_date - today) / (24 * 60 * 60 * 1000));
    
    if (days_until_expiry > 0 && days_until_expiry <= threshold_days) {
      next_kit = true;
      break; // We only need one product to be near expiry
    }
  }

  // Check if user has active prescriptions
  const active_prescriptions = await Prescription.find({
    user: user_id,
  }).count();

  const has_prescription = active_prescriptions > 0;
  
  today.setHours(0, 0, 0, 0);
  
  const dosage_tracking = await DosageCheckin.findOne({
    user: user_id,
    is_active: true
  }).populate('products.product');
  
  // Check if there are any dosages for today that can be checked in
  has_active_dosages = !!(dosage_tracking && dosage_tracking.check_ins && 
    dosage_tracking.check_ins.some(check_in => {
      const check_in_date = new Date(check_in.date);
      check_in_date.setHours(0, 0, 0, 0);
      return check_in_date.getTime() === today.getTime();
    }));
    
  // Check if any delivered order has a product from dosage_tracking.products array
  if (has_active_dosages && dosage_tracking && dosage_tracking.products && dosage_tracking.products.length > 0) {
    const orders = await Order.find({
      user: user_id,
      status: 'delivered'
    })
    
    // Get product IDs from dosage_tracking.products
    const dosage_product_ids = dosage_tracking.products.map(p => p.product._id.toString());
    
    // Check if any delivered order has a product from dosage_tracking.products
    const has_matching_product = orders.some(order => 
      order.items.some(item => 
        item.product && dosage_product_ids.includes(item.product.toString())
      )
    );
    
    // Update has_active_dosages based on matching products
    has_active_dosages = has_active_dosages && has_matching_product;
  }

  // Check for active treatment plans (not completed)
  const active_treatment_plan = await TreatmentPlan.findOne({
    user_id: user_id,
  });

  const has_active_plan = !!active_treatment_plan;
  
  res.status(200).json({
    success: true,
    weight_loss_eligible: weight_loss_eligible,
    diet_tracking_eligible: diet_tracking_eligible,
    has_prescription: has_prescription,
    next_kit: next_kit,
    has_active_dosages: has_active_dosages,
    has_active_plan: has_active_plan
  });
});

/**
 * Check user's Hilop coin status and discount eligibility
 * @route GET /api/v1/eligibility/coins
 * @access Private
 */
const check_coin_eligibility = async_handler(async (req, res) => {
  const user_id = req.user.id;
  
  // Get the user's current coin balance
  const user = await User.findById(user_id).select('hilop_coins');
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
      data: null
    });
  }
  
  const hilop_coins = user.hilop_coins || 0;
  
  // Get company configuration for max coins
  const company_data = await get_company_data();
  const max_balance = company_data.coins?.max_balance || 1000;
  
  // Find any applicable discount range based on the user's coin balance
  const coin_range = await CoinRange.findOne({
    min_coins: { $lte: hilop_coins },
    max_coins: { $gte: hilop_coins },
    is_active: true
  });
  
  // Calculate how many more coins needed for next tier, if applicable
  let next_tier = null;
  let coins_needed_for_next_tier = null;
  
  if (hilop_coins < max_balance) {
    // Look for the next higher tier
    const next_coin_range = await CoinRange.findOne({
      min_coins: { $gt: hilop_coins },
      is_active: true
    }).sort({ min_coins: 1 });
    
    if (next_coin_range) {
      next_tier = {
        min_coins: next_coin_range.min_coins,
        max_coins: next_coin_range.max_coins,
        discount_percentage: next_coin_range.discount_percentage
      };
      coins_needed_for_next_tier = next_coin_range.min_coins - hilop_coins;
    }
  }
  
  // Get all active coin ranges for reference
  const all_active_ranges = await CoinRange.find({ is_active: true })
    .sort({ min_coins: 1 })
    .select('min_coins max_coins discount_percentage');
  
  // Prepare response object
  const eligibility_data = {
    current_balance: hilop_coins,
    max_balance: max_balance,
    is_eligible_for_discount: !!coin_range,
    current_tier: coin_range ? {
      min_coins: coin_range.min_coins,
      max_coins: coin_range.max_coins,
      discount_percentage: coin_range.discount_percentage
    } : null,
    next_tier: next_tier,
    coins_needed_for_next_tier: coins_needed_for_next_tier,
    all_active_ranges: all_active_ranges
  };
  
  res.status(200).json({
    success: true,
    message: 'Coin eligibility fetched successfully',
    data: eligibility_data
  });
});

/**
 * Check if user has dosages available for tracking and get coin reward information
 * @route GET /api/v1/eligibility/dosage
 * @access Private
 */
const check_dosage_eligibility = async_handler(async (req, res) => {
  const user_id = req.user.id;
  const today = new Date();
  today.setHours(0, 0, 0, 0); // Set to beginning of day
  
  // Get company configuration for coin settings
  const company_data = await get_company_data();
  const daily_reward = company_data.coins?.daily_check_in_reward || 5;
  
  // Check if user has any active dosage tracking
  const dosage_tracking = await DosageCheckin.findOne({
    user: user_id
  });
  
  // Check if there are any dosages for today that can be checked in
  const has_dosages = !!(dosage_tracking && dosage_tracking.check_ins && 
    dosage_tracking.check_ins.some(check_in => {
      const check_in_date = new Date(check_in.date);
      check_in_date.setHours(0, 0, 0, 0);
      return check_in_date.getTime() === today.getTime() && !check_in.checked_in;
    }));
  
  res.status(200).json({
    success: true,
    message: 'Dosage eligibility checked successfully',
    data: {
      has_dosages,
      coin_reward: daily_reward
    }
  });
});

module.exports = {
  check_eligibility,
  check_coin_eligibility,
  check_dosage_eligibility
};
