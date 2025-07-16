/**
 * Notification Service
 * Handles sending medication reminder notifications via Firebase
 */
const firebase = require('../../../config/firebase');
const Reminder = require('./reminder.model');
const User = require('../user/user.model');
const reminder_service = require('./reminder.service');

/**
 * Send medication reminder notification
 * @param {Object} reminder - The reminder object
 * @param {String} time_of_day - The time of day (morning, afternoon, night)
 * @returns {Promise} - Promise that resolves when notification is sent
 */
exports.send_medication_reminder = async (reminder, time_of_day) => {
  try {
    // Get user to retrieve FCM token
    const user = await User.findById(reminder.user);
    
    // Skip if no FCM token
    if (!user || !user.fcm_token) {
      console.log(`No FCM token for user ${reminder.user} and reminder ${reminder._id}`);
      return null;
    }
    
    // Check if notification was already sent today (in IST timezone)
    // to prevent duplicate notifications
    let last_notification_time = null;
    if (time_of_day === 'morning' && reminder.morning_reminder) {
      last_notification_time = reminder.morning_reminder.last_notification_sent;
    } else if (time_of_day === 'afternoon' && reminder.afternoon_reminder) {
      last_notification_time = reminder.afternoon_reminder.last_notification_sent;
    } else if (time_of_day === 'night' && reminder.night_reminder) {
      last_notification_time = reminder.night_reminder.last_notification_sent;
    }
    
    if (last_notification_time) {
      // Get current time in IST (UTC+5:30)
      const now = new Date();
      const ist_offset = 5.5 * 60 * 60 * 1000; // 5 hours and 30 minutes in milliseconds
      
      // Get current date in IST (YYYY-MM-DD)
      const today = new Date(now.getTime() + ist_offset);
      today.setUTCHours(0, 0, 0, 0);
      
      // Convert last sent time to IST for comparison
      const last_sent = new Date(last_notification_time);
      const last_sent_ist = new Date(last_sent.getTime() + ist_offset);
      
      // Check if last notification was sent today
      if (last_sent_ist.toDateString() === today.toDateString()) {
        console.log(`Skipping duplicate notification for reminder ${reminder._id} (${time_of_day}), already sent today at ${last_notification_time}`);
        return null;
      }
    }

    // Get product name in English
    let product_name = reminder.product_name;
    if (reminder.product && reminder.product.name && reminder.product.name.en) {
      product_name = reminder.product.name.en;
    }

    // Create notification payload
    const notification = {
      title: 'Medication Reminder',
      body: `Time to take your ${product_name} (${time_of_day})`
    };

    // Additional data for the app
    const data = {
      reminder_id: reminder._id.toString(),
      product_id: reminder.product.toString(),
      time_of_day: time_of_day,
      click_action: 'REMINDER_NOTIFICATION'
    };

    // Send notification
    const result = await firebase.send_notification(
      user.fcm_token,
      notification,
      data
    );

    // Update last notification sent timestamp
    if (time_of_day === 'morning' && reminder.morning_reminder) {
      reminder.morning_reminder.last_notification_sent = new Date();
    } else if (time_of_day === 'afternoon' && reminder.afternoon_reminder) {
      reminder.afternoon_reminder.last_notification_sent = new Date();
    } else if (time_of_day === 'night' && reminder.night_reminder) {
      reminder.night_reminder.last_notification_sent = new Date();
    }

    await reminder.save();
    return result;
  } catch (error) {
    console.error(`Error sending notification for reminder ${reminder._id}:`, error);
    return null;
  }
};

/**
 * Process all pending reminders and send notifications
 * Called by the cron job
 */
exports.process_pending_reminders = async () => {
  try {
    // Get all reminders that need notifications
    const pending_reminders = await reminder_service.get_pending_reminders();
    // console.log(`Found ${pending_reminders.length} pending reminders to process`);

    // Process each reminder
    const results = [];
    for (const { reminder, time_of_day } of pending_reminders) {
      const result = await exports.send_medication_reminder(reminder, time_of_day);
      results.push({
        reminder_id: reminder._id,
        time_of_day,
        success: !!result
      });
    }

    return {
      processed: pending_reminders.length,
      results
    };
  } catch (error) {
    console.error('Error processing pending reminders:', error);
    throw error;
  }
};
