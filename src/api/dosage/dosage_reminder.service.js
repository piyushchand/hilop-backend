/**
 * Dosage Reminder Service
 * Handles dosage reminder logic and notifications
 */
const DosageCheckin = require('./dosage_checkin.model');
const Product = require('../product/product.model');
const User = require('../user/user.model');
const firebase = require('../../../config/firebase');

/**
 * Process dosage reminders
 * Checks for pending dosage reminders and sends notifications
 */
exports.process_dosage_reminders = async () => {
  try {
    console.log('Processing dosage reminders...');
    
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    // Get all active dosage tracking records
    const active_trackings = await DosageCheckin.find({
      is_active: true
    }).populate({
      path: 'product',
      select: 'name enable_dosage_reminders take_in_morning take_in_afternoon take_in_night default_morning_time default_afternoon_time default_night_time'
    }).populate({
      path: 'user',
      select: 'fcm_token'
    });
    
    console.log(`Found ${active_trackings.length} active dosage tracking records`);
    
    let reminders_sent = 0;
    
    for (const tracking of active_trackings) {
      // Skip if product doesn't have dosage reminders enabled
      if (!tracking.product.enable_dosage_reminders) {
        continue;
      }
      
      // Skip if reminders are not enabled for this tracking
      if (!tracking.reminder_settings || !tracking.reminder_settings.enabled) {
        continue;
      }
      
      // Skip if user doesn't have FCM token
      if (!tracking.user || !tracking.user.fcm_token) {
        continue;
      }
      
      // Check each time of day
      const times_to_check = [
        { time_of_day: 'morning', enabled: tracking.product.take_in_morning, default_time: tracking.product.default_morning_time },
        { time_of_day: 'afternoon', enabled: tracking.product.take_in_afternoon, default_time: tracking.product.default_afternoon_time },
        { time_of_day: 'night', enabled: tracking.product.take_in_night, default_time: tracking.product.default_night_time }
      ];
      
      for (const { time_of_day, enabled, default_time } of times_to_check) {
        if (!enabled) continue;
        
        // Get custom time from reminder settings if available
        let time_to_use = default_time;
        if (tracking.reminder_settings) {
          if (time_of_day === 'morning' && tracking.reminder_settings.morning_time) {
            time_to_use = tracking.reminder_settings.morning_time;
          } else if (time_of_day === 'afternoon' && tracking.reminder_settings.afternoon_time) {
            time_to_use = tracking.reminder_settings.afternoon_time;
          } else if (time_of_day === 'night' && tracking.reminder_settings.night_time) {
            time_to_use = tracking.reminder_settings.night_time;
          }
        }
        
        // Parse the time
        const [hours, minutes] = time_to_use.split(':').map(Number);
        
        // Create the reminder time for today
        const reminder_time = new Date(today);
        reminder_time.setHours(hours, minutes, 0, 0);
        
        // Only process if the reminder time has passed and it's not too late (within 3 hours)
        const time_diff_ms = now.getTime() - reminder_time.getTime();
        const three_hours_ms = 3 * 60 * 60 * 1000;
        
        if (time_diff_ms < 0 || time_diff_ms > three_hours_ms) {
          continue;
        }
        
        // Check if there's a check-in for this time
        const check_in = tracking.check_ins.find(ci => 
          ci.date.getTime() === today.getTime() && 
          ci.time_of_day === time_of_day
        );
        
        // Skip if already checked in
        if (check_in && check_in.checked_in) {
          continue;
        }
        
        // Check if we've already sent a reminder recently (within last 3 hours)
        if (tracking.last_reminder_sent && 
            (now.getTime() - tracking.last_reminder_sent.getTime() < three_hours_ms)) {
          continue;
        }
        
        // Send reminder notification
        const product_name = tracking.product.name.en || 'your medication';
        const message = {
          notification: {
            title: 'Medication Reminder',
            body: `Time to take your ${time_of_day} dose of ${product_name}`
          },
          data: {
            type: 'dosage_reminder',
            tracking_id: tracking._id.toString(),
            product_id: tracking.product._id.toString(),
            time_of_day: time_of_day
          },
          token: tracking.user.fcm_token
        };
        
        try {
          await firebase.messaging().send(message);
          console.log(`Sent dosage reminder to user ${tracking.user._id} for ${product_name}`);
          
          // Update last reminder sent time
          tracking.last_reminder_sent = now;
          await tracking.save();
          
          reminders_sent++;
        } catch (error) {
          console.error(`Error sending dosage reminder: ${error.message}`);
        }
      }
    }
    
    console.log(`Sent ${reminders_sent} dosage reminders`);
    return reminders_sent;
  } catch (error) {
    console.error('Error processing dosage reminders:', error);
    throw error;
  }
};

/**
 * Get pending dosages for a user
 * @param {String} user_id - User ID
 * @returns {Promise<Object>} - Pending dosage information
 */
exports.get_pending_dosages = async (user_id) => {
  try {
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    // Get user to include Hilop coins in response
    const user = await User.findById(user_id).select('hilop_coins');
    const hilop_coins = user ? user.hilop_coins || 0 : 0;
    
    // Get all active dosage tracking records for the user
    const active_trackings = await DosageCheckin.find({
      user: user_id,
      is_active: true
    }).populate({
      path: 'product',
      select: 'name images enable_dosage_reminders take_in_morning take_in_afternoon take_in_night default_morning_time default_afternoon_time default_night_time'
    });
    
    const pending_dosages = [];
    const upcoming_dosages = [];
    const completed_dosages = [];
    
    for (const tracking of active_trackings) {
      // Skip if product doesn't have dosage reminders enabled
      if (!tracking.product.enable_dosage_reminders) {
        continue;
      }
      
      // Check each time of day
      const times_to_check = [
        { time_of_day: 'morning', enabled: tracking.product.take_in_morning, default_time: tracking.product.default_morning_time },
        { time_of_day: 'afternoon', enabled: tracking.product.take_in_afternoon, default_time: tracking.product.default_afternoon_time },
        { time_of_day: 'night', enabled: tracking.product.take_in_night, default_time: tracking.product.default_night_time }
      ];
      
      for (const { time_of_day, enabled, default_time } of times_to_check) {
        if (!enabled) continue;
        
        // Get custom time from reminder settings if available
        let time_to_use = default_time;
        if (tracking.reminder_settings) {
          if (time_of_day === 'morning' && tracking.reminder_settings.morning_time) {
            time_to_use = tracking.reminder_settings.morning_time;
          } else if (time_of_day === 'afternoon' && tracking.reminder_settings.afternoon_time) {
            time_to_use = tracking.reminder_settings.afternoon_time;
          } else if (time_of_day === 'night' && tracking.reminder_settings.night_time) {
            time_to_use = tracking.reminder_settings.night_time;
          }
        }
        
        // Parse the time
        const [hours, minutes] = time_to_use.split(':').map(Number);
        
        // Create the reminder time for today
        const reminder_time = new Date(today);
        reminder_time.setHours(hours, minutes, 0, 0);
        
        // Find check-in for this time
        const check_in = tracking.check_ins.find(ci => 
          ci.date.getTime() === today.getTime() && 
          ci.time_of_day === time_of_day
        );
        
        const dosage_info = {
          tracking_id: tracking._id,
          product_id: tracking.product._id,
          product_name: tracking.product.name,
          product_image: tracking.product.images && tracking.product.images.length > 0 ? tracking.product.images[0] : null,
          time_of_day,
          scheduled_time: reminder_time,
          checked_in: check_in ? check_in.checked_in : false,
          check_in_time: check_in ? check_in.check_in_time : null
        };
        
        if (check_in && check_in.checked_in) {
          // Already checked in
          completed_dosages.push(dosage_info);
        } else if (now.getTime() >= reminder_time.getTime()) {
          // Time has passed, pending
          pending_dosages.push(dosage_info);
        } else {
          // Upcoming
          upcoming_dosages.push(dosage_info);
        }
      }
    }
    
    // Sort by scheduled time
    pending_dosages.sort((a, b) => a.scheduled_time - b.scheduled_time);
    upcoming_dosages.sort((a, b) => a.scheduled_time - b.scheduled_time);
    completed_dosages.sort((a, b) => a.check_in_time - b.check_in_time);
    
    return {
      pending: pending_dosages,
      upcoming: upcoming_dosages,
      completed: completed_dosages,
      hilop_coins: hilop_coins,
      coins_per_checkin: 10 // The number of coins earned per check-in
    };
  } catch (error) {
    console.error('Error getting pending dosages:', error);
    throw error;
  }
};
