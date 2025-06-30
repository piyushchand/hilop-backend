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
  
  console.log('Reminder cron job initialized successfully');
};

module.exports = initialize_reminder_cron;
