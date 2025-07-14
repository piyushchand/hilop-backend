/**
 * Diet Notification Service
 * Handles sending diet log reminder notifications via Firebase
 */
const firebase = require('../../../config/firebase');
const User = require('../user/user.model');
const DietLog = require('./diet_log.model');
const Company = require('../company/company.model');

/**
 * Send diet log reminder notification
 * @param {Object} user - The user object
 * @param {String} meal_type - The meal type (morning, noon, night, final)
 * @returns {Promise} - Promise that resolves when notification is sent
 */
exports.send_diet_log_reminder = async (user, meal_type) => {
  try {
    // Skip if no FCM token
    if (!user || !user.fcm_token) {
      console.log(`No FCM token for user ${user._id} for diet reminder`);
      return null;
    }

    // Get today's date (start of day)
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // We don't need to check if they've already logged, just send the notification
    // Set appropriate message based on meal type
    let title = 'Diet Log Reminder';
    let body = '';
    
    if (meal_type === 'morning') {
      body = "Good morning! Remember to log your breakfast today.";
    } else if (meal_type === 'noon') {
      body = "It's lunchtime! Remember to log your meal.";
    } else if (meal_type === 'night') {
      body = "Dinner time! Remember to log your evening meal.";
    } else if (meal_type === 'final') {
      body = "Have you logged all your meals today? Don't forget before going to bed!";
    }

    // Create notification payload
    const notification = {
      title,
      body
    };

    // Additional data for the app
    const data = {
      type: 'diet_reminder',
      meal_type,
      click_action: 'DIET_LOG_NOTIFICATION'
    };

    // Send notification
    const result = await firebase.send_notification(
      user.fcm_token,
      notification,
      data
    );

    return result;
  } catch (error) {
    console.error(`Error sending diet notification for user ${user._id}:`, error);
    return null;
  }
};

/**
 * Process diet log reminders for all users
 * @param {String} meal_type - The meal type (morning, noon, night, final)
 * @returns {Promise} - Promise that resolves with the results
 */
exports.process_diet_log_reminders = async (meal_type) => {
  try {
    // Get company settings for notification times
    const company = await Company.findOne();
    if (!company || !company.diet_notifications) {
      console.log('No company settings found for diet notifications');
      return { processed: 0, results: [] };
    }

    // Check if this notification type is enabled
    const reminder_setting = company.diet_notifications[`${meal_type}_reminder`];
    if (!reminder_setting || !reminder_setting.enabled) {
      console.log(`Diet ${meal_type} notifications are disabled in company settings`);
      return { processed: 0, results: [] };
    }

    // Find all users who have any diet logs (indicating they use the diet feature)
    const userIdsWithDietLogs = await DietLog.distinct('user');
    
    // Get all active users with FCM tokens who have diet logs
    const users = await User.find({ 
      _id: { $in: userIdsWithDietLogs },
      fcm_token: { $exists: true, $ne: '' },
      is_active: true 
    });

    console.log(`Processing ${meal_type} diet reminders for ${users.length} users`);

    // Process each user
    const results = [];
    for (const user of users) {
      const result = await exports.send_diet_log_reminder(user, meal_type);
      results.push({
        user_id: user._id,
        meal_type,
        success: !!result
      });
    }

    return {
      processed: users.length,
      results
    };
  } catch (error) {
    console.error(`Error processing ${meal_type} diet reminders:`, error);
    throw error;
  }
};

/**
 * Check if it's time to send diet notifications based on company settings
 * Called by the cron job every minute
 */
exports.check_diet_notification_schedule = async () => {
  try {
    // Get company settings for notification times
    const company = await Company.findOne();
    if (!company || !company.diet_notifications) {
      return { sent: false, type: null };
    }

    // Get current time in IST (UTC+5:30) in HH:MM format
    const now = new Date();
    const ist_offset = 5.5 * 60 * 60 * 1000; // 5 hours and 30 minutes in milliseconds
    const ist_now = new Date(now.getTime() + ist_offset);
    const current_time = `${String(ist_now.getUTCHours()).padStart(2, '0')}:${String(ist_now.getUTCMinutes()).padStart(2, '0')}`;

    // Check each notification type
    const notification_types = ['morning', 'noon', 'night', 'final'];
    
    for (const type of notification_types) {
      const reminder_setting = company.diet_notifications[`${type}_reminder`];
      
      if (reminder_setting && reminder_setting.enabled && reminder_setting.time === current_time) {
        // It's time to send this notification
        console.log(`Sending ${type} diet notifications at ${current_time}`);
        await exports.process_diet_log_reminders(type);
        return { sent: true, type };
      }
    }

    return { sent: false, type: null };
  } catch (error) {
    console.error('Error checking diet notification schedule:', error);
    return { sent: false, type: null, error };
  }
};
