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
  
  // Create an array of times to check (current time and previous 4 minutes)
  // This ensures we don't miss reminders between cron job runs
  const times_to_check = [];
  
  // Add current time in IST
  const current_hour = ist_now.getUTCHours();
  const current_minute = ist_now.getUTCMinutes();
  const current_time = `${current_hour.toString().padStart(2, '0')}:${current_minute.toString().padStart(2, '0')}`;
  times_to_check.push(current_time);
  
  // Add previous 4 minutes in IST
  for (let i = 1; i <= 4; i++) {
    const previous_time = new Date(ist_now.getTime() - i * 60000); // Subtract i minutes in milliseconds
    const prev_hour = previous_time.getUTCHours();
    const prev_minute = previous_time.getUTCMinutes();
    const time_string = `${prev_hour.toString().padStart(2, '0')}:${prev_minute.toString().padStart(2, '0')}`;
    times_to_check.push(time_string);
  }
  
  console.log(`Checking reminders for times: ${times_to_check.join(', ')}`);
  
  // Get all active reminders
  const reminders = await Reminder.find({ is_active: true })
    .populate('product', 'name images')
    .populate('user', 'name email');
  
  const pending_reminders = [];
  const five_minutes_ago = new Date(now.getTime() - 5 * 60 * 1000); // 5 minutes ago
  
  // Check each reminder to see if it's time to send a notification
  for (const reminder of reminders) {
    // Check morning reminder
    if (reminder.morning_reminder && 
        reminder.morning_reminder.enabled && 
        times_to_check.includes(reminder.morning_reminder.time)) {
      
      // Check if notification was already sent in the last 5 minutes
      const should_send = !reminder.morning_reminder.last_notification_sent || 
                          new Date(reminder.morning_reminder.last_notification_sent) < five_minutes_ago;
      
      if (should_send) {
        pending_reminders.push({
          reminder,
          time_of_day: 'morning',
          reminder_time: reminder.morning_reminder
        });
      } else {
        console.log(`Skipping morning reminder ${reminder._id} as notification was already sent at ${reminder.morning_reminder.last_notification_sent}`);
      }
    }
    
    // Check afternoon reminder
    if (reminder.afternoon_reminder && 
        reminder.afternoon_reminder.enabled && 
        times_to_check.includes(reminder.afternoon_reminder.time)) {
      
      // Check if notification was already sent in the last 5 minutes
      const should_send = !reminder.afternoon_reminder.last_notification_sent || 
                          new Date(reminder.afternoon_reminder.last_notification_sent) < five_minutes_ago;
      
      if (should_send) {
        pending_reminders.push({
          reminder,
          time_of_day: 'afternoon',
          reminder_time: reminder.afternoon_reminder
        });
      } else {
        console.log(`Skipping afternoon reminder ${reminder._id} as notification was already sent at ${reminder.afternoon_reminder.last_notification_sent}`);
      }
    }
    
    // Check night reminder
    if (reminder.night_reminder && 
        reminder.night_reminder.enabled && 
        times_to_check.includes(reminder.night_reminder.time)) {
      
      // Check if notification was already sent in the last 5 minutes
      const should_send = !reminder.night_reminder.last_notification_sent || 
                          new Date(reminder.night_reminder.last_notification_sent) < five_minutes_ago;
      
      if (should_send) {
        pending_reminders.push({
          reminder,
          time_of_day: 'night',
          reminder_time: reminder.night_reminder
        });
      } else {
        console.log(`Skipping night reminder ${reminder._id} as notification was already sent at ${reminder.night_reminder.last_notification_sent}`);
      }
    }
  }
  
  return pending_reminders;
};
