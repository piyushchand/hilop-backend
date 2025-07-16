/**
 * Reminder Service
 * Handles medication reminder creation and processing
 */
const Reminder = require('./reminder.model');
const Product = require('../product/product.model');

/**
 * Create medication reminders for eligible products in an order
 * @param {Object} order - The order object
 * @param {String} user_id - The user ID
 * @returns {Promise<Array>} - Array of created reminders
 */
exports.create_reminders_from_order = async (order, user_id) => {
  try {
    const created_reminders = [];
    
    // Process each item in the order
    for (const item of order.items) {
      // Get full product details
      const product = await Product.findById(item.product);
      
      // Skip if product not found or not eligible for reminders
      if (!product || (!product.take_in_morning && !product.take_in_afternoon && !product.take_in_night)) {
        continue;
      }
      
      // Create reminder object
      const reminder_data = {
        user: user_id,
        product: product._id,
        order: order._id,
        product_name: item.name,
        start_date: new Date()
      };
      
      // Add reminder times based on product settings
      if (product.take_in_morning) {
        reminder_data.morning_reminder = {
          time: product.default_morning_time,
          enabled: true
        };
      }
      
      if (product.take_in_afternoon) {
        reminder_data.afternoon_reminder = {
          time: product.default_afternoon_time,
          enabled: true
        };
      }
      
      if (product.take_in_night) {
        reminder_data.night_reminder = {
          time: product.default_night_time,
          enabled: true
        };
      }
      
      // Create the reminder
      const reminder = await Reminder.create(reminder_data);
      created_reminders.push(reminder);
    }
    
    return created_reminders;
  } catch (error) {
    console.error('Error creating reminders:', error);
    throw error;
  }
};

/**
 * Get reminders that need notifications to be sent
 * @returns {Promise<Array>} - Array of reminders that need notifications
 */
exports.get_pending_reminders = async () => {
  // Get current time in IST (UTC+5:30)
  const now = new Date();
  const ist_offset = 5.5 * 60 * 60 * 1000; // 5 hours and 30 minutes in milliseconds
  const ist_now = new Date(now.getTime() + ist_offset);
  
  // Get current date in IST (YYYY-MM-DD)
  const today = new Date(ist_now);
  today.setUTCHours(0, 0, 0, 0);
  
  // Only check the current minute (more precise to avoid duplicates)
  const current_hour = ist_now.getUTCHours();
  const current_minute = ist_now.getUTCMinutes();
  const current_time = `${current_hour.toString().padStart(2, '0')}:${current_minute.toString().padStart(2, '0')}`;
  
  console.log(`Checking reminders for time: ${current_time}`);
  
  // Get all active reminders
  const reminders = await Reminder.find({ is_active: true })
    .populate('product', 'name images')
    .populate('user', 'name email');
  
  const pending_reminders = [];
  
  // Check each reminder to see if it's time to send a notification
  for (const reminder of reminders) {
    // Check morning reminder
    if (reminder.morning_reminder && 
        reminder.morning_reminder.enabled && 
        reminder.morning_reminder.time === current_time) {
      
      // Check if notification was already sent today
      let should_send = true;
      if (reminder.morning_reminder.last_notification_sent) {
        const last_sent = new Date(reminder.morning_reminder.last_notification_sent);
        // Convert to IST for comparison
        const last_sent_ist = new Date(last_sent.getTime() + ist_offset);
        // Check if last sent was today
        should_send = last_sent_ist.toDateString() !== today.toDateString();
      }
      
      if (should_send) {
        console.log(`Adding morning reminder ${reminder._id} for notification at ${current_time}`);
        pending_reminders.push({
          reminder,
          time_of_day: 'morning',
          reminder_time: reminder.morning_reminder
        });
      } else {
        console.log(`Skipping morning reminder ${reminder._id} as notification was already sent today at ${reminder.morning_reminder.last_notification_sent}`);
      }
    }
    
    // Check afternoon reminder
    if (reminder.afternoon_reminder && 
        reminder.afternoon_reminder.enabled && 
        reminder.afternoon_reminder.time === current_time) {
      
      // Check if notification was already sent today
      let should_send = true;
      if (reminder.afternoon_reminder.last_notification_sent) {
        const last_sent = new Date(reminder.afternoon_reminder.last_notification_sent);
        // Convert to IST for comparison
        const last_sent_ist = new Date(last_sent.getTime() + ist_offset);
        // Check if last sent was today
        should_send = last_sent_ist.toDateString() !== today.toDateString();
      }
      
      if (should_send) {
        console.log(`Adding afternoon reminder ${reminder._id} for notification at ${current_time}`);
        pending_reminders.push({
          reminder,
          time_of_day: 'afternoon',
          reminder_time: reminder.afternoon_reminder
        });
      } else {
        console.log(`Skipping afternoon reminder ${reminder._id} as notification was already sent today at ${reminder.afternoon_reminder.last_notification_sent}`);
      }
    }
    
    // Check night reminder
    if (reminder.night_reminder && 
        reminder.night_reminder.enabled && 
        reminder.night_reminder.time === current_time) {
      
      // Check if notification was already sent today
      let should_send = true;
      if (reminder.night_reminder.last_notification_sent) {
        const last_sent = new Date(reminder.night_reminder.last_notification_sent);
        // Convert to IST for comparison
        const last_sent_ist = new Date(last_sent.getTime() + ist_offset);
        // Check if last sent was today
        should_send = last_sent_ist.toDateString() !== today.toDateString();
      }
      
      if (should_send) {
        console.log(`Adding night reminder ${reminder._id} for notification at ${current_time}`);
        pending_reminders.push({
          reminder,
          time_of_day: 'night',
          reminder_time: reminder.night_reminder
        });
      } else {
        console.log(`Skipping night reminder ${reminder._id} as notification was already sent today at ${reminder.night_reminder.last_notification_sent}`);
      }
    }
  }
  
  return pending_reminders;
};
