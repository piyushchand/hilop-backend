/**
 * Reminder Controller
 * Handles medication reminder operations
 */
const Reminder = require('./reminder.model');
const Product = require('../product/product.model');
const Order = require('../order/order.model');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * Get all reminders for the current user
 */
exports.get_user_reminders = async_handler(async (req, res) => {
  const user_id = req.user._id;
  
  const reminders = await Reminder.find({ 
    user: user_id,
    is_active: true 
  })
  .populate('product', 'name images')
  .sort({ createdAt: -1 });
  
  res.status(200).json({
    status: 'success',
    results: reminders.length,
    data: {
      reminders
    }
  });
});

/**
 * Get a specific reminder by ID
 */
exports.get_reminder = async_handler(async (req, res, next) => {
  const reminder_id = req.params.id;
  const user_id = req.user._id;
  
  const reminder = await Reminder.findOne({ 
    _id: reminder_id,
    user: user_id
  }).populate('product', 'name images');
  
  if (!reminder) {
    return next(new ErrorResponse('Reminder not found', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      reminder
    }
  });
});

/**
 * Update reminder time settings
 */
exports.update_reminder = async_handler(async (req, res, next) => {
  const reminder_id = req.params.id;
  const user_id = req.user._id;
  const { morning_reminder, afternoon_reminder, night_reminder } = req.body;
  
  // Find the reminder and verify ownership
  const reminder = await Reminder.findOne({ 
    _id: reminder_id,
    user: user_id
  });
  
  if (!reminder) {
    return next(new ErrorResponse('Reminder not found', 404));
  }
  
  // Update reminder times if provided
  if (morning_reminder) {
    reminder.morning_reminder = morning_reminder;
  }
  
  if (afternoon_reminder) {
    reminder.afternoon_reminder = afternoon_reminder;
  }
  
  if (night_reminder) {
    reminder.night_reminder = night_reminder;
  }
  
  await reminder.save();
  
  res.status(200).json({
    status: 'success',
    data: {
      reminder
    }
  });
});

/**
 * Toggle reminder active status
 */
exports.toggle_reminder = async_handler(async (req, res, next) => {
  const reminder_id = req.params.id;
  const user_id = req.user._id;
  const { is_active } = req.body;
  
  if (typeof is_active !== 'boolean') {
    return next(new ErrorResponse('is_active must be a boolean value', 400));
  }
  
  const reminder = await Reminder.findOneAndUpdate(
    { _id: reminder_id, user: user_id },
    { is_active },
    { new: true, runValidators: true }
  );
  
  if (!reminder) {
    return next(new ErrorResponse('Reminder not found', 404));
  }
  
  res.status(200).json({
    status: 'success',
    data: {
      reminder
    }
  });
});

/**
 * Delete a reminder
 */
exports.delete_reminder = async_handler(async (req, res, next) => {
  const reminder_id = req.params.id;
  const user_id = req.user._id;
  
  const reminder = await Reminder.findOneAndDelete({ 
    _id: reminder_id,
    user: user_id
  });
  
  if (!reminder) {
    return next(new ErrorResponse('Reminder not found', 404));
  }
  
  res.status(204).json({
    status: 'success',
    data: null
  });
});

/**
 * Create a reminder manually (temporary API)
 * @route   POST /api/v1/reminders/create-manual
 * @access  Private
 */
exports.create_manual_reminder = async_handler(async (req, res, next) => {
  const { 
    product_id, 
    order_id 
  } = req.body;
  
  const user_id = req.user._id;
  
  // Validate required fields
  if (!product_id) {
    return next(new ErrorResponse('Product ID and product name are required', 400));
  }
  
  if (!order_id) {
    return next(new ErrorResponse('Order ID is required', 400));
  }
  
  try {
    // Create reminder object
    const reminder_data = {
      user: user_id,
      product: product_id,
      order: order_id,
      product_name: 'Product Name',
      start_date: new Date()
    };
    
    // Add reminder times based on provided settings
    reminder_data.morning_reminder = {
      time: '08:00',
      enabled: true
    };
    
    
    reminder_data.afternoon_reminder = {
      time: '12:00',
      enabled: true
    }
    
    reminder_data.night_reminder = {
      time: '20:00',
      enabled: true
    }
    
    // Create the reminder
    const reminder = await Reminder.create(reminder_data);
    
    res.status(201).json({
      status: 'success',
      data: {
        reminder
      }
    });
  } catch (error) {
    return next(new ErrorResponse(`Error creating reminder: ${error.message}`, 500));
  }
});
