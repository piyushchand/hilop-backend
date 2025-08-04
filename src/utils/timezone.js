/**
 * Timezone Utility
 * Provides functions for handling IST timezone conversions
 */

/**
 * Get current date and time in Indian Standard Time (IST)
 * @returns {Date} - Date object representing current time in IST
 */
const get_current_ist_time = () => {
  // IST is UTC+5:30
  const now = new Date();
  
  // Get UTC time in milliseconds
  const utc_time = now.getTime() + (now.getTimezoneOffset() * 60000);
  
  // IST offset is +5:30 (330 minutes)
  const ist_offset = 330 * 60000;
  
  // IST time
  return new Date(utc_time + ist_offset);
};

/**
 * Format time string in HH:MM format for IST
 * @returns {String} - Current time in HH:MM format in IST
 */
const get_ist_time_string = () => {
  const ist_time = get_current_ist_time();
  const hours = ist_time.getHours().toString().padStart(2, '0');
  const minutes = ist_time.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
};

/**
 * Check if a scheduled time falls within the current 5-minute window in IST
 * @param {String} scheduled_time - Time in HH:MM format
 * @returns {Boolean} - True if scheduled time is within current 5-minute window in IST
 */
const is_within_ist_notification_window = (scheduled_time) => {
  try {
    const [scheduled_hour, scheduled_minute] = scheduled_time.split(':').map(Number);
    
    // Get current IST time
    const current_ist_time = get_current_ist_time();
    
    // Create scheduled time object for today in IST
    const scheduled_date = new Date(current_ist_time);
    scheduled_date.setHours(scheduled_hour, scheduled_minute, 0, 0);
    
    // Calculate the difference in minutes
    const time_diff_ms = current_ist_time.getTime() - scheduled_date.getTime();
    const time_diff_minutes = Math.floor(time_diff_ms / (1000 * 60));
    
    // Check if we're within 0-4 minutes after the scheduled time
    // This ensures notifications are sent if cron runs within 5 minutes of scheduled time
    return time_diff_minutes >= 0 && time_diff_minutes < 5;
    
  } catch (error) {
    console.error('Error checking IST notification window:', error);
    return false;
  }
};

module.exports = {
  get_current_ist_time,
  get_ist_time_string,
  is_within_ist_notification_window
};
