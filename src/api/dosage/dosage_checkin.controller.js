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
  
  // Check if tracking already exists
  const existing_tracking = await DosageCheckin.findOne({
    user: req.user.id,
    product: product_id,
    order: order_id
  });
  
  if (existing_tracking) {
    return res.status(400).json({
      success: false,
      message: 'Dosage tracking already initialized for this product and order'
    });
  }
  
  // Create initial check-ins for today and tomorrow
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const check_ins = [];
  
  // Add check-ins for today and tomorrow based on product settings
  [today, tomorrow].forEach(date => {
    if (product.take_in_morning) {
      check_ins.push({
        date: new Date(date),
        time_of_day: 'morning',
        checked_in: false
      });
    }
    
    if (product.take_in_afternoon) {
      check_ins.push({
        date: new Date(date),
        time_of_day: 'afternoon',
        checked_in: false
      });
    }
    
    if (product.take_in_night) {
      check_ins.push({
        date: new Date(date),
        time_of_day: 'night',
        checked_in: false
      });
    }
  });
  
  // Create new dosage tracking
  const dosage_tracking = new DosageCheckin({
    user: req.user.id,
    product: product_id,
    order: order_id,
    start_date: today,
    check_ins: check_ins
  });
  
  await dosage_tracking.save();
  
  res.status(201).json({
    success: true,
    message: 'Dosage tracking initialized successfully',
    data: dosage_tracking
  });
});

/**
 * @desc    Get user's active dosage tracking records
 * @route   GET /api/v1/dosage
 * @access  Private
 */
exports.get_dosage_tracking = async_handler(async (req, res) => {
  const dosage_tracking = await DosageCheckin.find({
    user: req.user.id,
    is_active: true
  }).populate({
    path: 'product',
    select: 'name images enable_dosage_reminders take_in_morning take_in_afternoon take_in_night default_morning_time default_afternoon_time default_night_time'
  });
  
  res.status(200).json({
    success: true,
    count: dosage_tracking.length,
    data: dosage_tracking
  });
});

/**
 * @desc    Get a specific dosage tracking record
 * @route   GET /api/v1/dosage/:id
 * @access  Private
 */
exports.get_dosage_tracking_by_id = async_handler(async (req, res) => {
  const dosage_tracking = await DosageCheckin.findOne({
    _id: req.params.id,
    user: req.user.id
  }).populate({
    path: 'product',
    select: 'name images enable_dosage_reminders take_in_morning take_in_afternoon take_in_night default_morning_time default_afternoon_time default_night_time'
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Dosage tracking record not found'
    });
  }
  
  res.status(200).json({
    success: true,
    data: dosage_tracking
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
  
  const { date, time_of_day } = req.body;
  
  // Parse the date
  const check_in_date = new Date(date);
  check_in_date.setHours(0, 0, 0, 0);
  
  // Get current date
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // Get tomorrow's date
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  // Ensure the check-in date is either today or tomorrow
  if (check_in_date.getTime() !== today.getTime() && check_in_date.getTime() !== tomorrow.getTime()) {
    return res.status(400).json({
      success: false,
      message: 'You can only check-in dosages for today or tomorrow'
    });
  }
  
  // Find the dosage tracking record
  const dosage_tracking = await DosageCheckin.findOne({
    _id: req.params.id,
    user: req.user.id,
    is_active: true
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Dosage tracking record not found or inactive'
    });
  }
  
  // Find the specific check-in to update
  const check_in_index = dosage_tracking.check_ins.findIndex(
    ci => ci.date.getTime() === check_in_date.getTime() && ci.time_of_day === time_of_day
  );
  
  if (check_in_index === -1) {
    // Check-in doesn't exist yet, create it
    const product = await Product.findById(dosage_tracking.product);
    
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
            checked_in: false
          });
        }
        
        if (product.take_in_afternoon) {
          dosage_tracking.check_ins.push({
            date: new Date(current_date),
            time_of_day: 'afternoon',
            checked_in: false
          });
        }
        
        if (product.take_in_night) {
          dosage_tracking.check_ins.push({
            date: new Date(current_date),
            time_of_day: 'night',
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
      checked_in: true,
      check_in_time: new Date()
    });
  } else {
    // Update existing check-in
    dosage_tracking.check_ins[check_in_index].checked_in = true;
    dosage_tracking.check_ins[check_in_index].check_in_time = new Date();
  }
  
  await dosage_tracking.save();
  
  // Add 10 Hilop coins to the user for checking in
  const user = await User.findById(req.user.id);
  user.hilop_coins = (user.hilop_coins || 0) + 10;
  await user.save();
  
  res.status(200).json({
    success: true,
    message: 'Dosage checked-in successfully',
    data: {
      dosage_tracking,
      hilop_coins: user.hilop_coins,
      coins_earned: 10
    }
  });
});

/**
 * @desc    Add a new day's check-ins
 * @route   POST /api/v1/dosage/:id/add-day
 * @access  Private
 */
exports.add_day_check_ins = async_handler(async (req, res) => {
  // Find the dosage tracking record
  const dosage_tracking = await DosageCheckin.findOne({
    _id: req.params.id,
    user: req.user.id,
    is_active: true
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Dosage tracking record not found or inactive'
    });
  }
  
  // Get the product to determine which times of day to add
  const product = await Product.findById(dosage_tracking.product);
  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }
  
  // Find the latest date in the check-ins
  let latest_date = new Date(0);
  
  dosage_tracking.check_ins.forEach(check_in => {
    if (check_in.date > latest_date) {
      latest_date = new Date(check_in.date);
    }
  });
  
  // Create the next day
  const next_day = new Date(latest_date);
  next_day.setDate(next_day.getDate() + 1);
  next_day.setHours(0, 0, 0, 0);
  
  // Add check-ins for the next day based on product settings
  if (product.take_in_morning) {
    dosage_tracking.check_ins.push({
      date: new Date(next_day),
      time_of_day: 'morning',
      checked_in: false
    });
  }
  
  if (product.take_in_afternoon) {
    dosage_tracking.check_ins.push({
      date: new Date(next_day),
      time_of_day: 'afternoon',
      checked_in: false
    });
  }
  
  if (product.take_in_night) {
    dosage_tracking.check_ins.push({
      date: new Date(next_day),
      time_of_day: 'night',
      checked_in: false
    });
  }
  
  await dosage_tracking.save();
  
  res.status(200).json({
    success: true,
    message: 'Added check-ins for the next day',
    data: dosage_tracking
  });
});

/**
 * @desc    Deactivate dosage tracking
 * @route   PUT /api/v1/dosage/:id/deactivate
 * @access  Private
 */
exports.deactivate_dosage_tracking = async_handler(async (req, res) => {
  const dosage_tracking = await DosageCheckin.findOne({
    _id: req.params.id,
    user: req.user.id
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Dosage tracking record not found'
    });
  }
  
  dosage_tracking.is_active = false;
  dosage_tracking.end_date = new Date();
  
  await dosage_tracking.save();
  
  res.status(200).json({
    success: true,
    message: 'Dosage tracking deactivated',
    data: dosage_tracking
  });
});

/**
 * @desc    Get calendar data with check-in status
 * @route   GET /api/v1/dosage/calendar
 * @access  Private
 */
exports.get_calendar_data = async_handler(async (req, res) => {
  // Get date range params with defaults if not provided
  const { start_date, end_date, product_id } = req.query;
  
  const start = start_date ? new Date(start_date) : new Date();
  // Default to 14 days if no end date provided
  const end = end_date ? new Date(end_date) : new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);
  
  // Reset hours to ensure proper date comparison
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  
  // Query conditions
  const query = {
    user: req.user.id,
    is_active: true
  };
  
  // Add product filter if provided
  if (product_id) {
    query.product = product_id;
  }
  
  // Get active dosage tracking records
  const user = await User.findById(req.user.id).select('hilop_coins');
  const tracking_records = await DosageCheckin.find(query)
    .populate({
      path: 'product',
      select: 'name images enable_dosage_reminders take_in_morning take_in_afternoon take_in_night'
    });
  
  // Initialize result structure
  const calendar_data = {
    days: [],
    products: [],
    hilop_coins: user ? user.hilop_coins : 0,
    total_coins: 2000 // Example total possible coins to earn
  };
  
  // Process each day in the range
  const current_date = new Date(start);
  while (current_date <= end) {
    const day = {
      date: new Date(current_date),
      day_of_week: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][current_date.getDay()],
      check_ins: [],
      all_checked: true // Will set to false if any not checked
    };
    
    // Check each tracking record for this day
    for (const tracking of tracking_records) {
      // Only include products with dosage reminders enabled
      if (!tracking.product.enable_dosage_reminders) continue;
      
      // Find check-ins for this day
      const date_check_ins = tracking.check_ins.filter(ci => 
        ci.date.getTime() >= current_date.getTime() && 
        ci.date.getTime() < current_date.getTime() + 24 * 60 * 60 * 1000
      );
      
      // Check if all doses for this day are checked in
      const all_checked_for_product = date_check_ins.length > 0 && 
        date_check_ins.every(ci => ci.checked_in);
      
      // Add check-in data
      if (date_check_ins.length > 0) {
        day.check_ins.push({
          product_id: tracking.product._id,
          product_name: tracking.product.name,
          all_checked: all_checked_for_product,
          details: date_check_ins
        });
        
        // If any product's doses aren't all checked, the day isn't complete
        if (!all_checked_for_product) {
          day.all_checked = false;
        }
      }
    }
    
    calendar_data.days.push(day);
    
    // Move to next day
    current_date.setDate(current_date.getDate() + 1);
  }
  
  // Add product information
  calendar_data.products = tracking_records.map(tracking => ({
    id: tracking.product._id,
    name: tracking.product.name,
    image: tracking.product.images && tracking.product.images.length > 0 ? 
      tracking.product.images[0] : null,
    tracking_id: tracking._id,
    morning: tracking.product.take_in_morning,
    afternoon: tracking.product.take_in_afternoon,
    night: tracking.product.take_in_night,
    reminder_settings: tracking.reminder_settings
  }));
  
  res.status(200).json({
    success: true,
    data: calendar_data
  });
});

/**
 * @desc    Update reminder settings
 * @route   PUT /api/v1/dosage/:id/reminder-settings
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
  
  // Find the dosage tracking record
  const dosage_tracking = await DosageCheckin.findOne({
    _id: req.params.id,
    user: req.user.id,
    is_active: true
  });
  
  if (!dosage_tracking) {
    return res.status(404).json({
      success: false,
      message: 'Dosage tracking record not found or inactive'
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
    data: dosage_tracking
  });
});
