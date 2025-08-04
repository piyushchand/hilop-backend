/**
 * Reminder Cron Job
 * Scheduled job that checks for and sends medication and diet reminders
 */
const cron = require('node-cron');
const notification_service = require('../src/api/reminder/notification.service');
const dosage_controller = require('../src/api/dosage/dosage_checkin.controller');
const diet_notification_service = require('../src/api/diet/diet_notification.service');

// Initialize cron job to run every 5 minutes
// This will check for any reminders that need to be sent
const initialize_reminder_cron = () => {
  console.log('Initializing reminder cron job for medications and diet logs');
  
  // Schedule task to run every 5 minutes
  // Format: '*/5 * * * *' (minute, hour, day of month, month, day of week)
  cron.schedule('*/5 * * * *', async () => {
    try {
      // Process regular reminders
      await notification_service.process_pending_reminders();
      
      // Process dosage reminders
      try {
        await dosage_controller.process_dosage_reminders();
      } catch (dosageError) {
        console.error('Error processing dosage reminders:', dosageError);
      }
      
      // Process diet log reminders
      try {
        await diet_notification_service.check_diet_notification_schedule();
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
