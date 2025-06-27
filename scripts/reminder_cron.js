/**
 * Reminder Cron Job
 * Scheduled job that checks for and sends medication and diet reminders
 */
const cron = require('node-cron');
const notification_service = require('../src/api/reminder/notification.service');
const dosage_controller = require('../src/api/dosage/dosage_checkin.controller');
const diet_notification_service = require('../src/api/diet/diet_notification.service');
const User = require('../src/api/user/user.model');
const firebase = require('../config/firebase');

// Initialize cron job to run every 5 minutes
// This will check for any reminders that need to be sent
const initialize_reminder_cron = () => {
  console.log('Initializing reminder cron job for medications and diet logs');
  
  // Schedule task to run every 5 minutes
  // Format: '*/5 * * * *' (minute, hour, day of month, month, day of week)
  cron.schedule('*/5 * * * *', async () => {
    try {
      // console.log(`Running medication reminder check: ${new Date().toISOString()}`);
      
      // Process regular reminders
      const result = await notification_service.process_pending_reminders();
      // console.log(`Processed ${result.processed} reminders`);
      
      // Process dosage reminders
      try {
        const dosage_reminders_sent = await dosage_controller.process_dosage_reminders();
        // console.log(`Processed ${dosage_reminders_sent} dosage reminders`);
      } catch (dosageError) {
        console.error('Error processing dosage reminders:', dosageError);
      }
      
      // Process diet log reminders
      try {
        const diet_result = await diet_notification_service.check_diet_notification_schedule();
        if (diet_result.sent) {
          console.log(`Sent ${diet_result.type} diet reminders`);
        }
      } catch (dietError) {
        console.error('Error processing diet reminders:', dietError);
      }
    } catch (error) {
      console.error('Error in reminder cron job:', error);
    }
  });
  
  // Schedule task to send test notifications to all users at 12PM daily
  cron.schedule('* * * * *', async () => {
    try {
      // Make sure Firebase is initialized before sending notifications
      if (firebase.initialize_firebase()) {
        await send_test_notification_to_all_users('12PM');
      } else {
        console.error('Failed to initialize Firebase for 12PM notifications');
      }
    } catch (error) {
      console.error('Error sending 12PM test notifications:', error);
    }
  });

  // Schedule task to send test notifications to all users at 6PM daily
  cron.schedule('0 18 * * *', async () => {
    try {
      // Make sure Firebase is initialized before sending notifications
      if (firebase.initialize_firebase()) {
        await send_test_notification_to_all_users('6PM');
      } else {
        console.error('Failed to initialize Firebase for 6PM notifications');
      }
    } catch (error) {
      console.error('Error sending 6PM test notifications:', error);
    }
  });
  
  console.log('Reminder cron job initialized successfully');
};

/**
 * Send test notification to all users
 * @param {String} time - The time of notification (12PM or 6PM)
 * @returns {Promise} - Promise that resolves when notifications are sent
 */
async function send_test_notification_to_all_users(time) {
  try {
    console.log(`Sending test notification to all users at ${time}`);
    
    // Find all users with FCM tokens
    const users = await User.find({ fcm_token: { $ne: null } });
    
    if (users.length === 0) {
      console.log('No users with FCM tokens found');
      return { successCount: 0, failureCount: 0 };
    }
    
    // Extract FCM tokens and filter out any null or empty values
    const tokens = users.map(user => user.fcm_token).filter(token => token && token.trim() !== '');
    
    if (tokens.length === 0) {
      console.log('No valid FCM tokens found after filtering');
      return { successCount: 0, failureCount: 0 };
    }
    
    // Create notification payload
    const notification = {
      title: 'Hilop Daily Update',
      body: `This is your ${time} daily notification from Hilop`
    };
    
    // Additional data for the app
    const data = {
      type: 'daily_test',
      time: time,
      click_action: 'TEST_NOTIFICATION'
    };
    
    // Send multicast notification to all tokens
    const result = await firebase.send_multicast_notification(tokens, notification, data);
    
    console.log(`Test notification at ${time} sent to ${result.successCount} users (${result.failureCount} failed)`);
    return result;
  } catch (error) {
    console.error(`Error sending test notification at ${time}:`, error);
    // Return a default result object instead of throwing
    return { successCount: 0, failureCount: 0, error: error.message };
  }
}

module.exports = initialize_reminder_cron;
