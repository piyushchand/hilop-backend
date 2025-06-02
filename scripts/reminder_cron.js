/**
 * Medication Reminder Cron Job
 * Scheduled job that checks for and sends medication reminders
 */
const cron = require('node-cron');
const notification_service = require('../src/api/reminder/notification.service');
const dosage_reminder_service = require('../src/api/dosage/dosage_reminder.service');

// Initialize cron job to run every minute
// This will check for any reminders that need to be sent
const initialize_reminder_cron = () => {
  console.log('Initializing medication reminder cron job');
  
  // Schedule task to run every minute
  // Format: '* * * * *' (minute, hour, day of month, month, day of week)
  cron.schedule('* * * * *', async () => {
    try {
      console.log(`Running medication reminder check: ${new Date().toISOString()}`);
      
      // Process regular reminders
      const result = await notification_service.process_pending_reminders();
      console.log(`Processed ${result.processed} reminders`);
      
      // Process dosage reminders
      try {
        const dosage_reminders_sent = await dosage_reminder_service.process_dosage_reminders();
        console.log(`Processed ${dosage_reminders_sent} dosage reminders`);
      } catch (dosageError) {
        console.error('Error processing dosage reminders:', dosageError);
      }
    } catch (error) {
      console.error('Error in reminder cron job:', error);
    }
  });
  
  console.log('Medication reminder cron job initialized successfully');
};

module.exports = initialize_reminder_cron;
