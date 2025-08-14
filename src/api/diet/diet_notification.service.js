/**
 * Diet Notification Service
 * Handles sending diet log reminder notifications via Firebase
 * Remade to fetch users from diet logs and use company notification settings
 * Uses IST timezone for all time-based operations
 */
const firebase = require('../../../config/firebase');
const User = require('../user/user.model');
const DietLog = require('./diet_log.model');
const Company = require('../company/company.model');
const NotificationSettings = require('../notification/notification_settings.model');
const { get_current_ist_time, get_ist_time_string, is_within_ist_notification_window } = require('../../utils/timezone');

/**
 * Send diet log reminder notification to a specific user
 * @param {Object} user - The user object
 * @param {String} notification_type - The notification type (morning, noon, night, final)
 * @returns {Promise} - Promise that resolves when notification is sent
 */
const send_diet_reminder_to_user = async (user, notification_type) => {
  try {
    // Get notification settings for diet reminders
    const notificationSettings = await NotificationSettings.getSettings('diet_reminder');
    
    // Check if diet reminders are enabled globally and for this specific time
    if (!notificationSettings.is_enabled) {
      console.log(`Diet reminders are globally disabled - skipping user ${user._id}`);
      return { success: false, error: 'Diet reminders globally disabled' };
    }
    
    // Check if this specific time is enabled
    if (!notificationSettings.isTimeEnabled(notification_type)) {
      console.log(`Diet reminders for ${notification_type} are disabled - skipping user ${user._id}`);
      return { success: false, error: `Diet reminders for ${notification_type} disabled` };
    }

    // Skip if no FCM token
    if (!user || !user.fcm_token) {
      console.log(`No FCM token for user ${user._id} for diet reminder`);
      return { success: false, error: 'No FCM token' };
    }

    // Get customizable title and message from settings
    const title = notificationSettings.title || 'Diet Log Reminder';
    const body = notificationSettings.getMessage(notification_type);

    // Create notification payload
    const notification = {
      title,
      body
    };

    // Additional data for the app
    const data = {
      type: 'diet_reminder',
      notification_type: notification_type,
      timestamp: get_current_ist_time().toISOString(),
      click_action: 'DIET_NOTIFICATION'
    };

    // Send the notification
    const result = await firebase.send_notification(user.fcm_token, notification, data);
    
    if (result && result.success) {
      console.log(`Diet reminder sent successfully to user ${user._id} for ${notification_type}`);
      return { success: true, message_id: result.message_id };
    } else {
      console.log(`Failed to send diet reminder to user ${user._id} for ${notification_type}:`, result?.error);
      return { success: false, error: result?.error };
    }

  } catch (error) {
    console.error(`Error sending diet reminder to user ${user._id}:`, error);
    return { success: false, error: error.message };
  }
};

/**
 * Get list of user IDs who have diet plans (users with diet logs)
 * @returns {Promise<Array>} - Array of user IDs
 */
const get_users_with_diet_plans = async () => {
  try {
    // Get all unique user IDs from diet logs (users who have diet plans)
    const user_ids_with_diet_logs = await DietLog.distinct('user');
    
    console.log(`Found ${user_ids_with_diet_logs.length} users with diet plans`);
    return user_ids_with_diet_logs;
    
  } catch (error) {
    console.error('Error getting users with diet plans:', error);
    return [];
  }
};

/**
 * Send diet notifications to all users with diet plans
 * @param {String} notification_type - The notification type (morning, noon, night, final)
 * @returns {Promise} - Promise that resolves with the results
 */
const send_diet_notifications = async (notification_type) => {
  try {
    console.log(`Sending diet notifications for ${notification_type}...`);

    // Get all users who have diet plans
    const user_ids_with_diet_plans = await get_users_with_diet_plans();
    
    if (user_ids_with_diet_plans.length === 0) {
      console.log('No users found with diet plans');
      return { success: true, sent: 0, failed: 0 };
    }

    // Get users with FCM tokens
    const users = await User.find({
      _id: { $in: user_ids_with_diet_plans },
      fcm_token: { $exists: true, $ne: null, $ne: '' }
    }).select('_id fcm_token name');

    if (users.length === 0) {
      console.log('No users found with FCM tokens');
      return { success: true, sent: 0, failed: 0 };
    }

    console.log(`Sending ${notification_type} notifications to ${users.length} users`);

    let sent_count = 0;
    let failed_count = 0;

    // Send notifications to all users
    const notification_promises = users.map(async (user) => {
      try {
        const result = await send_diet_reminder_to_user(user, notification_type);
        if (result && result.success) {
          sent_count++;
        } else {
          failed_count++;
        }
      } catch (error) {
        console.error(`Error sending diet reminder to user ${user._id}:`, error);
        failed_count++;
      }
    });

    // Wait for all notifications to be processed
    await Promise.all(notification_promises);

    console.log(`Diet notifications processed for ${notification_type}: ${sent_count} sent, ${failed_count} failed`);
    return { success: true, sent: sent_count, failed: failed_count };

  } catch (error) {
    console.error(`Error sending diet notifications for ${notification_type}:`, error);
    return { success: false, error: error.message };
  }
};

// Using the centralized timezone utility for notification window checking

/**
 * Check if it's time to send diet notifications based on company settings
 * Called by the cron job every 5 minutes
 */
exports.check_diet_notification_schedule = async () => {
  try {
    console.log('Checking diet notification schedule...');

    // Get company settings for diet notifications
    const company = await Company.findOne({}).select('diet_notifications');
    
    if (!company || !company.diet_notifications) {
      console.log('No company diet notification settings found');
      return;
    }

    // Get current time in IST timezone
    const current_time = get_current_ist_time();
    const current_time_string = get_ist_time_string();

    console.log(`Current time: ${current_time_string}`);

    const { diet_notifications } = company;
    const notification_types = ['morning', 'noon', 'night', 'final'];

    // Check each notification type
    for (const type of notification_types) {
      const reminder_key = `${type}_reminder`;
      const reminder_config = diet_notifications[reminder_key];
      
      if (!reminder_config) {
        console.log(`No configuration found for ${type} reminder`);
        continue;
      }

      const { time, enabled } = reminder_config;
      
      // Skip if not enabled
      if (!enabled) {
        console.log(`${type} reminder is disabled`);
        continue;
      }

      // Check if current IST time is within the 5-minute window of scheduled time
      if (is_within_ist_notification_window(time)) {
        console.log(`Time to send ${type} diet notifications (scheduled: ${time}, current: ${current_time_string})`);
        
        // Send notifications for this type
        const result = await send_diet_notifications(type);
        
        if (result.success) {
          console.log(`${type} diet notifications completed: ${result.sent} sent, ${result.failed} failed`);
        } else {
          console.error(`Failed to send ${type} diet notifications:`, result.error);
        }
      }
    }

  } catch (error) {
    console.error('Error checking diet notification schedule:', error);
  }
};

// Export functions for testing and external use
exports.get_users_with_diet_plans = get_users_with_diet_plans;
exports.send_diet_notifications = send_diet_notifications;
exports.send_diet_reminder_to_user = send_diet_reminder_to_user;
