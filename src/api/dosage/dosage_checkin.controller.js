/**
 * Dosage Check-in Controller
 * Handles API operations for dosage check-ins
 */
const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const async_handler = require('../../../middleware/async');
const DosageCheckin = require('./dosage_checkin.model');
const Product = require('../product/product.model');
const Order = require('../order/order.model');
const User = require('../user/user.model');
const firebase = require('../../../config/firebase');
const { get_company_data } = require('../../../utils/companyService');
const coin_service = require('../coin/coin_service');

/**
 * @desc    Initialize dosage tracking for a product from an order
 * @route   POST /api/v1/dosage/initialize
 * @access  Private
 */
exports.initialize_dosage_tracking = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { order_id, product_id } = req.body;
  
  // Check if order exists and belongs to the user
  const order = await Order.findOne({
    _id: order_id,
    user: req.user.id,
    status: { $in: ['delivered', 'completed'] }
  });
  
  if (!order) {
    return res.status(404).json({
      success: false,
      message: 'Order not found or not eligible for dosage tracking'
    });
  }
  
  // Check if product exists in the order
  const order_item = order.items.find(item => 
    item.product.toString() === product_id
  );
  
  if (!order_item) {
    return res.status(404).json({
      success: false,
      message: 'Product not found in this order'
    });
  }
  
  // Check if product supports dosage reminders
  const product = await Product.findById(product_id);
  if (!product || !product.enable_dosage_reminders) {
    return res.status(400).json({
      success: false,
      message: 'Product does not support dosage reminders'
    });
  }
  
  // Find or create dosage tracking for this user
  let dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id
  });
  
  // Create today and tomorrow dates for check-ins
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  // Check if this product is already being tracked
  if (dosage_tracking) {
    // Check if this product-order combination already exists
    const existing_product = dosage_tracking.products.find(
      p => p.product.toString() === product_id && p.order.toString() === order_id
    );
    
    if (existing_product) {
      return res.status(400).json({
        success: false,
        message: 'Dosage tracking already initialized for this product and order'
      });
    }
    
    // Add new product to existing tracking
    dosage_tracking.products.push({
      product: product_id,
      order: order_id,
      start_date: today,
      is_active: true
    });
  } else {
    // Create new dosage tracking object for user
    dosage_tracking = new DosageCheckin({
      user: req.user.id,
      products: [{
        product: product_id,
        order: order_id,
        start_date: today,
        is_active: true
      }],
      check_ins: [],
      is_active: true
    });
  }
  
  // Add check-ins for today and tomorrow based on product settings
  [today, tomorrow].forEach(date => {
    if (product.take_in_morning) {
      dosage_tracking.check_ins.push({
        date: new Date(date),
        time_of_day: 'morning',
        product: product_id,
        checked_in: false
      });
    }
    
    if (product.take_in_afternoon) {
      dosage_tracking.check_ins.push({
        date: new Date(date),
        time_of_day: 'afternoon',
        product: product_id,
        checked_in: false
      });
    }
    
    if (product.take_in_night) {
      dosage_tracking.check_ins.push({
        date: new Date(date),
        time_of_day: 'night',
        product: product_id,
        checked_in: false
      });
    }
  });
  
  await dosage_tracking.save();
  
  res.status(201).json({
    success: true,
    message: 'Dosage tracking initialized successfully',
    data: dosage_tracking
  });
});

/**
 * @desc    Get user's active dosage tracking record with all products
 * @route   GET /api/v1/dosage
 * @access  Private
 */
exports.get_dosage_tracking = async_handler(async (req, res) => {
  const target_date_str = req.query.date;
  
  let target_date;
  
  if (target_date_str) {
    const [day, month, year] = target_date_str.split('-').map(Number);
    target_date = new Date(year, month - 1, day); // Month is 0-indexed in JavaScript Date
  } else {
    target_date = new Date();
  }
  
  target_date.setHours(0, 0, 0, 0);
  
  // Validate date is valid
  if (target_date_str && isNaN(target_date.getTime())) {
    return res.status(400).json({
      success: false,
      message: 'Invalid date. Please use DD-MM-YYYY format.'
    });
  }
  
  const dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    is_active: true
  }).populate({
    path: 'products.product',
    select: 'name images take_in_morning take_in_afternoon take_in_night enable_dosage_reminders'
  });
  
  // Get user to fetch hilop_coins
  const user = await User.findById(req.user.id);
  const hilop_coins = user ? user.hilop_coins : 0;
  const max_coin_limit = 2000; // Maximum limit from user model
  
  if (!dosage_tracking) {
    return res.status(200).json({
      success: true,
      data: {
        date: target_date.toISOString().split('T')[0],
        day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][target_date.getDay()],
        products: [],
        reminder_settings: null,
        hilop_coins,
        max_coin_limit
      }
    });
  }
  
  // Find target date's check-ins for each product
  const products_data = dosage_tracking.products
    .filter(p => p.is_active)
    .map(product_tracking => {
      const product = product_tracking.product;
      
      // Only include products with dosage reminders enabled
      if (!product.enable_dosage_reminders) return null;
      
      // Find check-ins for this date and product
      const date_check_ins = dosage_tracking.check_ins.filter(
        c => c.product.toString() === product._id.toString() && 
             c.date.getTime() === target_date.getTime()
      );
      
      // Skip products with no check-ins for this date
      if (date_check_ins.length === 0) return null;
      
      // Create a map of existing check-ins by time of day
      const check_in_map = {};
      date_check_ins.forEach(check_in => {
        check_in_map[check_in.time_of_day] = check_in;
      });
      
      // Always include all three time periods
      const times_of_day = ['morning', 'afternoon', 'night'];
      const now = new Date();
      
      // Get dates for comparison
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Calculate date 2 days ago
      const two_days_ago = new Date(today);
      two_days_ago.setDate(today.getDate() - 2);
      
      // Check if target date is today or in the past 2 days, but not in the future
      const is_eligible_date = target_date <= today && target_date >= two_days_ago;
      
      // Format dosage times with check-in status only for enabled time periods
      const dosages = times_of_day
        .filter(time_of_day => {
          // Only include time periods that are enabled for this product
          return time_of_day === 'morning' ? product.take_in_morning : 
                 time_of_day === 'afternoon' ? product.take_in_afternoon : 
                 time_of_day === 'night' ? product.take_in_night : 
                 false;
        })
        .map(time_of_day => {
          const check_in = check_in_map[time_of_day];
          
          if (check_in) {
            const can_check_in = !check_in.checked_in && is_eligible_date;
            
            return {
              time_of_day: time_of_day,
              checked_in: check_in.checked_in,
              checked_in_at: check_in.checked_in_at,
              can_check_in: can_check_in
            };
          } else {
            return {
              time_of_day: time_of_day,
              checked_in: false,
              checked_in_at: null,
              can_check_in: is_eligible_date
            };
          }
        });
      
      // Sort dosages by time of day (morning, afternoon, night)
      const time_order = { 'morning': 1, 'afternoon': 2, 'night': 3 };
      dosages.sort((a, b) => time_order[a.time_of_day] - time_order[b.time_of_day]);
      
      return {
        product_id: product._id,
        product_name: product.name,
        product_image: product.images && product.images.length > 0 ? product.images[0] : null,
        dosages,
        all_checked: date_check_ins.every(ci => ci.checked_in)
      };
    })
    .filter(Boolean); // Remove null entries
  
  res.status(200).json({
    success: true,
    data: {
      date: target_date.toISOString().split('T')[0],
      day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][target_date.getDay()],
      products: products_data,
      reminder_settings: dosage_tracking.reminder_settings,
      last_reminder_sent: dosage_tracking.last_reminder_sent,
      hilop_coins,
      max_coin_limit
    }
  });
});

/**
 * @desc    Get dosage tracking for a specific product
 * @route   GET /api/v1/dosage/product/:product_id
 * @access  Private
 */
exports.get_dosage_tracking_by_product = async_handler(async (req, res) => {
  const product_id = req.params.product_id;
  
  const dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    is_active: true,
    'products.product': product_id
  }).populate({
    path: 'products.product',
    select: 'name images take_in_morning take_in_afternoon take_in_night'
  });
  
  // Get user to fetch hilop_coins
  const user = await User.findById(req.user.id);
  const hilop_coins = user ? user.hilop_coins : 0;
  const max_coin_limit = 2000; // Maximum limit from user model
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'No active dosage tracking found for this product'
    });
  }
  
  const product_tracking = dosage_tracking.products.find(
    p => p.product._id.toString() === product_id && p.is_active
  );
  
  if (!product_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Product not found in active dosage tracking'
    });
  }
  
  const product_checkins = dosage_tracking.check_ins.filter(
    c => c.product.toString() === product_id
  );
  
  res.status(200).json({
    success: true,
    data: {
      _id: dosage_tracking._id,
      product: product_tracking.product,
      order: product_tracking.order,
      start_date: product_tracking.start_date,
      end_date: product_tracking.end_date,
      is_active: product_tracking.is_active,
      check_ins: product_checkins,
      reminder_settings: dosage_tracking.reminder_settings,
      last_reminder_sent: dosage_tracking.last_reminder_sent,
      hilop_coins,
      max_coin_limit
    }
  });
});

/**
 * @desc    Check-in a dosage
 * @route   POST /api/v1/dosage/:id/checkin
 * @access  Private
 */
exports.check_in_dosage = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { date, time_of_day, product_id, checked_in = true } = req.body;
  
  if (!product_id) {
    return res.status(400).json({
      success: false,
      message: 'Product ID is required'
    });
  }
  
  // Parse date from DD-MM-YYYY format
  const [day, month, year] = date.split('-').map(Number);
  const check_in_date = new Date(year, month - 1, day); // Month is 0-indexed in JavaScript Date
  check_in_date.setHours(0, 0, 0, 0);
  
  if (isNaN(check_in_date.getTime())) {
    return res.status(400).json({
      success: false,
      message: 'Invalid date format. Please use DD-MM-YYYY format.'
    });
  }
  
  // Find the dosage tracking record for the user
  const dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    is_active: true
  }).populate({
    path: 'products.product',
    select: 'name take_in_morning take_in_afternoon take_in_night enable_dosage_reminders'
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'No active dosage tracking found for this user'
    });
  }
  
  // Verify the product is in the user's tracking
  const product_tracking = dosage_tracking.products.find(
    p => p.product._id.toString() === product_id && p.is_active
  );
  
  if (!product_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Product not found in active dosage tracking'
    });
  }
  
  // Find the specific check-in to update
  const check_in_index = dosage_tracking.check_ins.findIndex(
    ci => ci.date.getTime() === check_in_date.getTime() && 
         ci.time_of_day === time_of_day && 
         ci.product.toString() === product_id
  );
  
  if (check_in_index === -1) {
    // Check-in doesn't exist yet, create it
    const product = await Product.findById(product_id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }
    
    // Verify the product has this time of day enabled
    const time_enabled = time_of_day === 'morning' ? product.take_in_morning :
                         time_of_day === 'afternoon' ? product.take_in_afternoon :
                         time_of_day === 'night' ? product.take_in_night : false;
    
    if (!time_enabled) {
      return res.status(400).json({
        success: false,
        message: `This product does not have ${time_of_day} dosage configured`
      });
    }
    
    // Check if we need to add more days to the tracking
    // Find the latest date in the check-ins
    let latest_date = new Date(0);
    dosage_tracking.check_ins.forEach(check_in => {
      if (check_in.date > latest_date) {
        latest_date = new Date(check_in.date);
      }
    });
    
    // If the check-in date is after the latest date, add all days in between
    if (check_in_date > latest_date) {
      console.log(`Adding days from ${latest_date.toISOString()} to ${check_in_date.toISOString()}`);
      
      // Add one day at a time until we reach the check-in date
      const current_date = new Date(latest_date);
      current_date.setDate(current_date.getDate() + 1);
      
      while (current_date < check_in_date) {
        // Add check-ins for this day based on product settings
        if (product.take_in_morning) {
          dosage_tracking.check_ins.push({
            date: new Date(current_date),
            time_of_day: 'morning',
            product: product_id, // Add product ID to fix validation error
            checked_in: false
          });
        }
        
        if (product.take_in_afternoon) {
          dosage_tracking.check_ins.push({
            date: new Date(current_date),
            time_of_day: 'afternoon',
            product: product_id, // Add product ID to fix validation error
            checked_in: false
          });
        }
        
        if (product.take_in_night) {
          dosage_tracking.check_ins.push({
            date: new Date(current_date),
            time_of_day: 'night',
            product: product_id, // Add product ID to fix validation error
            checked_in: false
          });
        }
        
        // Move to next day
        current_date.setDate(current_date.getDate() + 1);
      }
    }
    
    // Add the new check-in for the requested date
    dosage_tracking.check_ins.push({
      date: check_in_date,
      time_of_day,
      product: product_id, // Add the product ID
      checked_in: checked_in,
      checked_in_at: checked_in ? new Date() : null
    });
  } else {
    // Update existing check-in based on checked_in flag
    dosage_tracking.check_ins[check_in_index].checked_in = checked_in;
    
    // Update check-in time or set to null if unchecking
    if (checked_in) {
      dosage_tracking.check_ins[check_in_index].checked_in_at = new Date();
    } else {
      dosage_tracking.check_ins[check_in_index].checked_in_at = null;
    }
  }
  
  await dosage_tracking.save();
  
  // Get company configuration for coin settings
  const company_data = await get_company_data();
  const daily_reward = company_data.coins?.daily_check_in_reward || 5;
  let coin_result = {};
  let coins_change = 0;
  
  // Add or remove Hilop coins based on check-in status using the coin service
  if (checked_in) {
    // Add coins for checking in based on company configuration
    coins_change = daily_reward;
    coin_result = await coin_service.add_coins(req.user.id, daily_reward);
  } else {
    // Remove coins for undoing a check-in, but don't go below 0
    coins_change = -daily_reward;
    // Find user to deduct coins
    const user = await User.findById(req.user.id);
    if (user) {
      // Deduct coins but don't go below 0
      const new_balance = Math.max((user.hilop_coins || 0) + coins_change, 0);
      user.hilop_coins = new_balance;
      await user.save();
      coin_result = {
        success: true,
        current_balance: new_balance,
        coins_added: coins_change
      };
    }
  }
  
  res.status(200).json({
    success: true,
    message: checked_in ? 'Dosage checked-in successfully' : 'Dosage check-in undone successfully',
    data: {
      dosage_tracking,
      hilop_coins: coin_result.current_balance || 0,
      coins_change: coins_change
    }
  });
});

/**
 * @desc    Add a new day's check-ins for a specific product
 * @route   POST /api/v1/dosage/add-day
 * @access  Private
 */
exports.add_day_check_ins = async_handler(async (req, res) => {
  const { product_id } = req.body;
  
  if (!product_id) {
    return res.status(400).json({
      success: false,
      message: 'Product ID is required'
    });
  }
  
  // Find the dosage tracking record for the user
  const dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    is_active: true,
    'products.product': product_id,
    'products.is_active': true
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Active dosage tracking not found for this product'
    });
  }
  
  // Find the specific product tracking
  const product_tracking = dosage_tracking.products.find(
    p => p.product.toString() === product_id && p.is_active
  );
  
  if (!product_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Product not found in active dosage tracking'
    });
  }
  
  // Find the latest check-in date for this product
  let latest_date = new Date(0); // Start with epoch time
  
  dosage_tracking.check_ins.forEach(check_in => {
    if (check_in.product.toString() === product_id && check_in.date > latest_date) {
      latest_date = new Date(check_in.date);
    }
  });
  
  // Create the next day date
  const next_day = new Date(latest_date);
  next_day.setDate(next_day.getDate() + 1);
  next_day.setHours(0, 0, 0, 0);
  
  // Get product details
  const product = await Product.findById(product_id);
  
  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }
  
  // Add check-ins for the next day based on product settings
  if (product.take_in_morning) {
    dosage_tracking.check_ins.push({
      date: new Date(next_day),
      time_of_day: 'morning',
      product: product_id,
      checked_in: false
    });
  }
  
  if (product.take_in_afternoon) {
    dosage_tracking.check_ins.push({
      date: new Date(next_day),
      time_of_day: 'afternoon',
      product: product_id,
      checked_in: false
    });
  }
  
  if (product.take_in_night) {
    dosage_tracking.check_ins.push({
      date: new Date(next_day),
      time_of_day: 'night',
      product: product_id,
      checked_in: false
    });
  }
  
  await dosage_tracking.save();
  
  res.status(200).json({
    success: true,
    message: 'Added check-ins for the next day',
    data: dosage_tracking.check_ins.filter(c => c.product.toString() === product_id && c.date.getTime() === next_day.getTime())
  });
});

/**
 * @desc    Deactivate dosage tracking for a specific product
 * @route   PUT /api/v1/dosage/deactivate
 * @access  Private
 */
exports.deactivate_dosage_tracking = async_handler(async (req, res) => {
  const { product_id } = req.body;
  
  if (!product_id) {
    return res.status(400).json({
      success: false,
      message: 'Product ID is required'
    });
  }
  
  // Find the dosage tracking record for the user
  const dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    is_active: true,
    'products.product': product_id
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Dosage tracking not found for this product'
    });
  }
  
  // Find the specific product in the products array
  const product_index = dosage_tracking.products.findIndex(
    p => p.product.toString() === product_id && p.is_active
  );
  
  if (product_index === -1) {
    return res.status(404).json({
      success: false,
      message: 'Product not found in active dosage tracking'
    });
  }
  
  // Deactivate the specific product tracking
  dosage_tracking.products[product_index].is_active = false;
  dosage_tracking.products[product_index].end_date = new Date();
  
  // Check if any active products remain
  const has_active_products = dosage_tracking.products.some(p => p.is_active);
  
  // If no active products remain, deactivate the entire tracking object
  if (!has_active_products) {
    dosage_tracking.is_active = false;
  }
  
  await dosage_tracking.save();
  
  res.status(200).json({
    success: true,
    message: 'Dosage tracking deactivated for this product',
    data: {
      product_id,
      deactivated: true,
      all_tracking_deactivated: !has_active_products
    }
  });
});

/**
 * @desc    Get calendar data with check-in status (simplified response)
 * @route   GET /api/v1/dosage/calendar
 * @access  Private
 */
exports.get_calendar_data = async_handler(async (req, res) => {
  // Get date range params with defaults if not provided
  const { start_date, end_date, product_id } = req.query;
  
  const start = start_date ? new Date(start_date) : new Date();
  start.setHours(0, 0, 0, 0);
  
  // Default to 30 days from start if no end date
  let end;
  if (end_date) {
    end = new Date(end_date);
    end.setHours(23, 59, 59, 999);
  } else {
    end = new Date(start);
    end.setDate(end.getDate() + 30);
    end.setHours(23, 59, 59, 999);
  }
  
  // Find user's active tracking record
  let query = {
    user: req.user.id,
    is_active: true
  };
  
  // Get the single dosage tracking object for this user
  const dosage_tracking = await DosageCheckin.findOne(query).populate({
    path: 'products.product',
    select: 'name images enable_dosage_reminders take_in_morning take_in_afternoon take_in_night'
  });
  
  // Initialize simplified result structure
  const simplified_calendar = [];
  
  if (!dosage_tracking) {
    return res.status(200).json({
      success: true,
      data: simplified_calendar
    });
  }
  
  // Get active products
  const active_products = dosage_tracking.products.filter(p => p.is_active);
  
  // If a specific product is requested, filter for just that one
  const products_to_include = product_id 
    ? active_products.filter(p => p.product._id.toString() === product_id)
    : active_products;
  
  // Process each day in the range
  const current_date = new Date(start);
  while (current_date <= end) {
    // Initialize counters for this day
    let total_possible_check_ins = 0;
    let completed_check_ins = 0;
    
    // Check each product for this day
    for (const product_tracking of products_to_include) {
      const product = product_tracking.product;
      
      // Only include products with dosage reminders enabled
      if (!product.enable_dosage_reminders) continue;
      
      // Find check-ins for this day and product
      const date_check_ins = dosage_tracking.check_ins.filter(ci => 
        ci.product.toString() === product._id.toString() &&
        ci.date.getTime() >= current_date.getTime() && 
        ci.date.getTime() < current_date.getTime() + 24 * 60 * 60 * 1000
      );
      
      // Count total possible and completed check-ins
      if (date_check_ins.length > 0) {
        total_possible_check_ins += date_check_ins.length;
        completed_check_ins += date_check_ins.filter(ci => ci.checked_in).length;
      }
    }
    
    // Calculate percentage (avoid division by zero)
    const percentage = total_possible_check_ins > 0 
      ? Math.round((completed_check_ins / total_possible_check_ins) * 100) 
      : 0;
    
    // Add simplified day data
    simplified_calendar.push({
      date: new Date(current_date).toISOString().split('T')[0], // Format as YYYY-MM-DD
      day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][current_date.getDay()],
      percentage
    });
    
    // Move to next day
    current_date.setDate(current_date.getDate() + 1);
  }
  
  res.status(200).json({
    success: true,
    data: simplified_calendar
  });
});

/**
 * @desc    Process dosage reminders and send notifications
 * @route   Internal method - called by cron job
 * @access  Private
 */
exports.process_dosage_reminders = async () => {
  try {
    // console.log('Processing dosage reminders...');
    
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    // Get all active dosage tracking records
    const active_trackings = await DosageCheckin.find({
      is_active: true
    }).populate({
      path: 'products.product',
      select: 'name enable_dosage_reminders take_in_morning take_in_afternoon take_in_night default_morning_time default_afternoon_time default_night_time'
    }).populate({
      path: 'user',
      select: 'fcm_token'
    });
    
    // console.log(`Found ${active_trackings.length} active dosage tracking records`);
    
    let reminders_sent = 0;
    
    for (const tracking of active_trackings) {
      // Skip if reminders are not enabled for this tracking
      if (!tracking.reminder_settings || !tracking.reminder_settings.enabled) {
        continue;
      }
      
      // Skip if user doesn't have FCM token
      if (!tracking.user || !tracking.user.fcm_token) {
        continue;
      }
      
      // Process each active product in the tracking
      for (const productTracking of tracking.products.filter(p => p.is_active)) {
        const product = productTracking.product;
        
        // Skip if product doesn't have dosage reminders enabled
        if (!product || !product.enable_dosage_reminders) {
          continue;
        }
        
        // Check each time of day
        const times_to_check = [
          { time_of_day: 'morning', enabled: product.take_in_morning, default_time: product.default_morning_time },
          { time_of_day: 'afternoon', enabled: product.take_in_afternoon, default_time: product.default_afternoon_time },
          { time_of_day: 'night', enabled: product.take_in_night, default_time: product.default_night_time }
        ];
        
        for (const { time_of_day, enabled, default_time } of times_to_check) {
          if (!enabled) continue;
          
          // Get custom time from reminder settings if available
          let time_to_use = default_time;
          if (tracking.reminder_settings) {
            if (time_of_day === 'morning' && tracking.reminder_settings.morning_time) {
              time_to_use = tracking.reminder_settings.morning_time;
            } else if (time_of_day === 'afternoon' && tracking.reminder_settings.afternoon_time) {
              time_to_use = tracking.reminder_settings.afternoon_time;
            } else if (time_of_day === 'night' && tracking.reminder_settings.night_time) {
              time_to_use = tracking.reminder_settings.night_time;
            }
          }
          
          // Parse the time
          const [hours, minutes] = time_to_use.split(':').map(Number);
          
          // Create the reminder time for today
          const reminder_time = new Date(today);
          reminder_time.setHours(hours, minutes, 0, 0);
          
          // Only process if the reminder time has passed and it's not too late (within 3 hours)
          const time_diff_ms = now.getTime() - reminder_time.getTime();
          const three_hours_ms = 3 * 60 * 60 * 1000;
          
          if (time_diff_ms < 0 || time_diff_ms > three_hours_ms) {
            continue;
          }
          
          // Check if there's a check-in for this time
          const check_in = tracking.check_ins.find(ci => 
            ci.date.getTime() === today.getTime() && 
            ci.time_of_day === time_of_day &&
            ci.product.toString() === product._id.toString() // Make sure we're checking the right product
          );
          
          // Skip if already checked in
          if (check_in && check_in.checked_in) {
            continue;
          }
          
          // Check if we've already sent a reminder recently (within last 3 hours)
          if (tracking.last_reminder_sent && 
              (now.getTime() - tracking.last_reminder_sent.getTime() < three_hours_ms)) {
            continue;
          }
          
          // Send reminder notification
          const product_name = product.name.en || 'your medication';
          const message = {
            notification: {
              title: 'Medication Reminder',
              body: `It's time to take ${product_name}!`
            },
            data: {
              type: 'dosage_reminder',
              tracking_id: tracking._id.toString(),
              product_id: product._id.toString(),
              time_of_day: time_of_day
            }
          };
          
          try {
            console.log(`Sending reminder for product ${product._id} to user ${tracking.user._id}`);
            
            await firebase.send_notification(
              tracking.user.fcm_token,
              message.notification,
              message.data
            );
            
            console.log('Reminder sent successfully!');
            
            // Update last reminder sent time
            tracking.last_reminder_sent = now;
            await tracking.save();
            
            reminders_sent++;
          } catch (error) {
            console.error(`Error sending dosage reminder: ${error.message}`);
          }
        }
      }
    }
    
    // console.log(`Sent ${reminders_sent} dosage reminders`);
    return reminders_sent;
  } catch (error) {
    console.error('Error processing dosage reminders:', error);
    throw error;
  }
};

/**
 * @desc    Get pending dosages for a user
 * @route   GET /api/v1/dosage/pending
 * @access  Private
 */
exports.get_pending_dosages = async_handler(async (req, res) => {
  try {
    const user_id = req.user.id;
    console.log(`Getting pending dosages for user ${user_id}`);
    
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    // Get user to include Hilop coins in response
    const user = await User.findById(user_id).select('hilop_coins');
    const hilop_coins = user ? user.hilop_coins || 0 : 0;
    
    // Get the user's dosage tracking record
    const tracking = await DosageCheckin.findOne({
      user: user_id,
      is_active: true
    }).populate({
      path: 'products.product',
      select: 'name images enable_dosage_reminders take_in_morning take_in_afternoon take_in_night default_morning_time default_afternoon_time default_night_time'
    });
    
    const pending_dosages = [];
    const upcoming_dosages = [];
    const completed_dosages = [];
    
    if (!tracking) {
      // No active tracking found for user
      return res.status(200).json({
        success: true,
        data: {
          pending: [],
          upcoming: [],
          completed: [],
          hilop_coins: hilop_coins,
          coins_per_checkin: 10
        }
      });
    }
    
    // Process each active product in the tracking
    for (const productTracking of tracking.products.filter(p => p.is_active)) {
      const product = productTracking.product;
      
      // Skip if product doesn't have dosage reminders enabled
      if (!product || !product.enable_dosage_reminders) {
        continue;
      }
      
      // Check each time of day
      const times_to_check = [
        { time_of_day: 'morning', enabled: product.take_in_morning, default_time: product.default_morning_time },
        { time_of_day: 'afternoon', enabled: product.take_in_afternoon, default_time: product.default_afternoon_time },
        { time_of_day: 'night', enabled: product.take_in_night, default_time: product.default_night_time }
      ];
      
      for (const { time_of_day, enabled, default_time } of times_to_check) {
        if (!enabled) continue;
        
        // Get custom time from reminder settings if available
        let time_to_use = default_time;
        if (tracking.reminder_settings) {
          if (time_of_day === 'morning' && tracking.reminder_settings.morning_time) {
            time_to_use = tracking.reminder_settings.morning_time;
          } else if (time_of_day === 'afternoon' && tracking.reminder_settings.afternoon_time) {
            time_to_use = tracking.reminder_settings.afternoon_time;
          } else if (time_of_day === 'night' && tracking.reminder_settings.night_time) {
            time_to_use = tracking.reminder_settings.night_time;
          }
        }
        
        // Parse the time
        const [hours, minutes] = time_to_use.split(':').map(Number);
        
        // Create the reminder time for today
        const reminder_time = new Date(today);
        reminder_time.setHours(hours, minutes, 0, 0);
        
        // Find check-in for this time and product
        const check_in = tracking.check_ins.find(ci => 
          ci.date.getTime() === today.getTime() && 
          ci.time_of_day === time_of_day &&
          ci.product.toString() === product._id.toString()
        );
        
        const dosage_info = {
          tracking_id: tracking._id,
          product_id: product._id,
          product_name: product.name,
          product_image: product.images && product.images.length > 0 ? product.images[0] : null,
          time_of_day,
          scheduled_time: reminder_time,
          checked_in: check_in ? check_in.checked_in : false,
          checked_in_at: check_in ? check_in.checked_in_at : null
        };
        
        if (check_in && check_in.checked_in) {
          // Already checked in
          completed_dosages.push(dosage_info);
        } else if (now.getTime() >= reminder_time.getTime()) {
          // Time has passed, pending
          pending_dosages.push(dosage_info);
        } else {
          // Upcoming
          upcoming_dosages.push(dosage_info);
        }
      }
    }
    
    // Sort by scheduled time
    pending_dosages.sort((a, b) => a.scheduled_time - b.scheduled_time);
    upcoming_dosages.sort((a, b) => a.scheduled_time - b.scheduled_time);
    completed_dosages.sort((a, b) => (a.checked_in_at && b.checked_in_at) ? (a.checked_in_at - b.checked_in_at) : 0);
    
    res.status(200).json({
      success: true,
      data: {
        pending: pending_dosages,
        upcoming: upcoming_dosages,
        completed: completed_dosages,
        hilop_coins: hilop_coins,
        coins_per_checkin: 10 // The number of coins earned per check-in
      }
    });
  } catch (error) {
    console.error('Error getting pending dosages:', error);
    res.status(500).json({
      success: false,
      message: 'Error getting pending dosages',
      error: error.message
    });
  }
});

/**
 * @desc    Update reminder settings
 * @route   PUT /api/v1/dosage/reminder-settings
 * @access  Private
 */
exports.update_reminder_settings = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }
  
  // Find the dosage tracking record for the user
  const dosage_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    is_active: true
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'No active dosage tracking found'
    });
  }
  
  // Update reminder settings
  const { enabled, morning_time, afternoon_time, night_time } = req.body;
  
  // Initialize reminder_settings if it doesn't exist
  if (!dosage_tracking.reminder_settings) {
    dosage_tracking.reminder_settings = {
      enabled: false,
      morning_time: '09:00',
      afternoon_time: '14:00',
      night_time: '21:00'
    };
  }
  
  // Update the settings with provided values
  if (enabled !== undefined) {
    dosage_tracking.reminder_settings.enabled = enabled;
  }
  
  if (morning_time) {
    dosage_tracking.reminder_settings.morning_time = morning_time;
  }
  
  if (afternoon_time) {
    dosage_tracking.reminder_settings.afternoon_time = afternoon_time;
  }
  
  if (night_time) {
    dosage_tracking.reminder_settings.night_time = night_time;
  }
  
  await dosage_tracking.save();
  
  res.status(200).json({
    success: true,
    message: 'Reminder settings updated successfully',
    data: dosage_tracking.reminder_settings
  });
});
