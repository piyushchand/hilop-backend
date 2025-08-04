/**
 * Notification Service
 * Handles sending medication reminder notifications via Firebase
 * Rewritten to use dosage_checkins approach
 */
const firebase = require('../../../config/firebase');
const DosageCheckin = require('../dosage/dosage_checkin.model');
const User = require('../user/user.model');

/**
 * Send medication reminder notification to a specific user
 * @param {Object} user - The user object
 * @param {String} time_of_day - The time of day (morning, afternoon, night)
 * @param {Object} dosage_checkin - The dosage checkin object
 * @returns {Promise} - Promise that resolves when notification is sent
 */
const send_medication_reminder_to_user = async (user, time_of_day, dosage_checkin) => {
  try {
    // Skip if no FCM token
    if (!user || !user.fcm_token) {
      console.log(`No FCM token for user ${user._id} for medication reminder`);
      return { success: false, error: 'No FCM token' };
    }

    // Check if notification was already sent today to prevent duplicates
    if (dosage_checkin.last_reminder_sent) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const last_sent = new Date(dosage_checkin.last_reminder_sent);
      last_sent.setHours(0, 0, 0, 0);
      
      // If already sent today, skip
      if (last_sent.getTime() === today.getTime()) {
        console.log(`Medication reminder already sent today for user ${user._id}`);
        return { success: false, error: 'Already sent today' };
      }
    }

    // Set appropriate message based on time of day
    let title = 'Medication Reminder';
    let body = '';
    
    switch (time_of_day) {
      case 'morning':
        body = "Good morning! Time to take your morning medication.";
        break;
      case 'afternoon':
        body = "Don't forget your afternoon medication!";
        break;
      case 'night':
        body = "Time for your evening medication. Don't forget!";
        break;
      default:
        body = "Time to take your medication!";
    }

    // Create notification payload
    const notification = {
      title,
      body
    };

    // Additional data for the app
    const data = {
      type: 'medication_reminder',
      time_of_day: time_of_day,
      timestamp: new Date().toISOString(),
      click_action: 'MEDICATION_REMINDER'
    };

    // Send the notification
    const result = await firebase.send_notification(user.fcm_token, notification, data);
    
    if (result && result.success) {
      console.log(`Medication reminder sent successfully to user ${user._id} for ${time_of_day}`);
      
      // Update last reminder sent time
      await DosageCheckin.findByIdAndUpdate(dosage_checkin._id, {
        last_reminder_sent: new Date()
      });
      
      return { success: true, message_id: result.message_id };
    } else {
      console.log(`Failed to send medication reminder to user ${user._id} for ${time_of_day}:`, result?.error);
      return { success: false, error: result?.error };
    }

  } catch (error) {
    console.error(`Error sending medication reminder to user ${user._id}:`, error);
    return { success: false, error: error.message };
  }
};

/**
 * Send medication reminders to all users with dosage checkins
 * @param {String} time_of_day - The time of day (morning, afternoon, night)
 * @returns {Promise} - Promise that resolves with the results
 */
const send_medication_reminders = async (time_of_day) => {
  try {
    console.log(`Sending medication reminders for ${time_of_day}...`);

    // Get all active dosage checkins
    const dosage_checkins = await DosageCheckin.find({
      is_active: true,
      'reminder_settings.enabled': true
    }).populate('user', '_id fcm_token name');

    if (dosage_checkins.length === 0) {
      console.log('No active dosage checkins found');
      return { success: true, sent: 0, failed: 0 };
    }

    console.log(`Found ${dosage_checkins.length} active dosage checkins`);

    let sent_count = 0;
    let failed_count = 0;

    // Send notifications to all users
    const notification_promises = dosage_checkins.map(async (dosage_checkin) => {
      try {
        const user = dosage_checkin.user;
        
        // Skip if user doesn't have FCM token
        if (!user || !user.fcm_token) {
          failed_count++;
          return;
        }

        const result = await send_medication_reminder_to_user(user, time_of_day, dosage_checkin);
        if (result && result.success) {
          sent_count++;
        } else {
          failed_count++;
        }
      } catch (error) {
        console.error(`Error sending medication reminder for dosage checkin ${dosage_checkin._id}:`, error);
        failed_count++;
      }
    });

    // Wait for all notifications to be processed
    await Promise.all(notification_promises);

    console.log(`Medication reminders processed for ${time_of_day}: ${sent_count} sent, ${failed_count} failed`);
    return { success: true, sent: sent_count, failed: failed_count };

  } catch (error) {
    console.error(`Error sending medication reminders for ${time_of_day}:`, error);
    return { success: false, error: error.message };
  }
};

/**
 * Check if a scheduled time falls within the current 5-minute window
 * @param {String} scheduled_time - Time in HH:MM format
 * @param {Date} current_time - Current time object
 * @returns {Boolean} - True if scheduled time is within current 5-minute window
 */
const is_within_notification_window = (scheduled_time, current_time) => {
  try {
    const [scheduled_hour, scheduled_minute] = scheduled_time.split(':').map(Number);
    
    // Create scheduled time object for today
    const scheduled_date = new Date(current_time);
    scheduled_date.setHours(scheduled_hour, scheduled_minute, 0, 0);
    
    // Calculate the difference in minutes
    const time_diff_ms = current_time.getTime() - scheduled_date.getTime();
    const time_diff_minutes = Math.floor(time_diff_ms / (1000 * 60));
    
    // Check if we're within 0-4 minutes after the scheduled time
    // This ensures notifications are sent if cron runs within 5 minutes of scheduled time
    return time_diff_minutes >= 0 && time_diff_minutes < 5;
    
  } catch (error) {
    console.error('Error checking notification window:', error);
    return false;
  }
};

/**
 * Process all pending medication reminders based on dosage checkins
 * Called by the cron job every 5 minutes
 */
exports.process_pending_reminders = async () => {
  try {
    console.log('Processing pending medication reminders...');
    
    // Get all active dosage checkins with reminder settings enabled
    const dosage_checkins = await DosageCheckin.find({
      is_active: true,
      'reminder_settings.enabled': true
    }).populate('user', '_id fcm_token name');
    
    if (dosage_checkins.length === 0) {
      console.log('No active dosage checkins with reminders enabled');
      return;
    }

    const current_time = new Date();
    const current_hour = current_time.getHours().toString().padStart(2, '0');
    const current_minute = current_time.getMinutes().toString().padStart(2, '0');
    const current_time_string = `${current_hour}:${current_minute}`;

    console.log(`Current time: ${current_time_string}`);
    console.log(`Found ${dosage_checkins.length} dosage checkins with reminders enabled`);

    const time_types = ['morning', 'afternoon', 'night'];
    let total_sent = 0;
    let total_failed = 0;

    // Check each time type
    for (const time_type of time_types) {
      const time_field = `${time_type}_time`;
      
      // Find dosage checkins that should receive notifications for this time type
      const eligible_checkins = dosage_checkins.filter(checkin => {
        const scheduled_time = checkin.reminder_settings[time_field];
        return scheduled_time && is_within_notification_window(scheduled_time, current_time);
      });

      if (eligible_checkins.length > 0) {
        console.log(`Sending ${time_type} medication reminders to ${eligible_checkins.length} users`);
        
        // Send notifications to eligible users
        const notification_promises = eligible_checkins.map(async (dosage_checkin) => {
          try {
            const user = dosage_checkin.user;
            
            if (!user || !user.fcm_token) {
              total_failed++;
              return;
            }

            const result = await send_medication_reminder_to_user(user, time_type, dosage_checkin);
            if (result && result.success) {
              total_sent++;
            } else {
              total_failed++;
            }
          } catch (error) {
            console.error(`Error sending ${time_type} reminder for dosage checkin ${dosage_checkin._id}:`, error);
            total_failed++;
          }
        });

        // Wait for all notifications to be processed
        await Promise.all(notification_promises);
      }
    }

    console.log(`Medication reminders processing completed: ${total_sent} sent, ${total_failed} failed`);

  } catch (error) {
    console.error('Error processing pending medication reminders:', error);
  }
};

// Export functions for testing and external use
exports.send_medication_reminders = send_medication_reminders;
exports.send_medication_reminder_to_user = send_medication_reminder_to_user;
