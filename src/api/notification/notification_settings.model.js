/**
 * Notification Settings Model
 * Manages admin-configurable notification settings for different notification types
 */
const mongoose = require('mongoose');

const notificationSettingsSchema = new mongoose.Schema({
  notification_type: {
    type: String,
    required: true,
    enum: ['medication_reminder', 'diet_reminder'],
    unique: true
  },
  is_enabled: {
    type: Boolean,
    default: true,
    required: true
  },
  // Time-based enable/disable flags
  time_settings: {
    // For medication reminders
    morning: {
      enabled: { type: Boolean, default: true },
      time: { type: String, default: "09:00" }
    },
    afternoon: {
      enabled: { type: Boolean, default: true },
      time: { type: String, default: "14:00" }
    },
    night: {
      enabled: { type: Boolean, default: true },
      time: { type: String, default: "21:00" }
    },
    // For diet reminders
    noon: {
      enabled: { type: Boolean, default: true },
      time: { type: String, default: "12:00" }
    },
    final: {
      enabled: { type: Boolean, default: true },
      time: { type: String, default: "22:00" }
    }
  },
  messages: {
    // For medication reminders
    morning: {
      type: String,
      default: "Good morning! Time to take your morning medication."
    },
    afternoon: {
      type: String,
      default: "Don't forget your afternoon medication!"
    },
    night: {
      type: String,
      default: "Time for your evening medication. Don't forget!"
    },
    // For diet reminders
    noon: {
      type: String,
      default: "It's lunchtime! Remember to log your meal."
    },
    final: {
      type: String,
      default: "Have you logged all your meals today? Don't forget before going to bed!"
    },
    // Default message for both types
    default: {
      type: String,
      default: "Don't forget your reminder!"
    }
  },
  title: {
    type: String,
    default: function() {
      return this.notification_type === 'medication_reminder' ? 'Medication Reminder' : 'Diet Log Reminder';
    }
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// Index for efficient queries
notificationSettingsSchema.index({ notification_type: 1 });

// Pre-save middleware to update the updated_at field
notificationSettingsSchema.pre('save', function(next) {
  this.updated_at = new Date();
  next();
});

// Static method to get settings for a notification type
notificationSettingsSchema.statics.getSettings = async function(notificationType) {
  try {
    let settings = await this.findOne({ notification_type: notificationType });
    
    // If no settings exist, create default settings
    if (!settings) {
      settings = await this.create({ notification_type: notificationType });
    }
    
    return settings;
  } catch (error) {
    console.error(`Error getting notification settings for ${notificationType}:`, error);
    throw error;
  }
};

// Static method to update settings
notificationSettingsSchema.statics.updateSettings = async function(notificationType, updates) {
  try {
    const settings = await this.findOneAndUpdate(
      { notification_type: notificationType },
      { ...updates, updated_at: new Date() },
      { new: true, upsert: true, runValidators: true }
    );
    
    return settings;
  } catch (error) {
    console.error(`Error updating notification settings for ${notificationType}:`, error);
    throw error;
  }
};

// Instance method to get message for specific time/type
notificationSettingsSchema.methods.getMessage = function(timeOfDay) {
  try {
    // Handle different time types for different notification types
    if (this.notification_type === 'medication_reminder') {
      // For medication: morning, afternoon, night, default
      if (timeOfDay === 'morning' && this.messages.morning) {
        return this.messages.morning;
      } else if (timeOfDay === 'afternoon' && this.messages.afternoon) {
        return this.messages.afternoon;
      } else if (timeOfDay === 'night' && this.messages.night) {
        return this.messages.night;
      }
    } else if (this.notification_type === 'diet_reminder') {
      // For diet: morning, noon, night, final, default
      if (timeOfDay === 'morning' && this.messages.morning) {
        return this.messages.morning;
      } else if (timeOfDay === 'noon' && this.messages.noon) {
        return this.messages.noon;
      } else if (timeOfDay === 'night' && this.messages.night) {
        return this.messages.night;
      } else if (timeOfDay === 'final' && this.messages.final) {
        return this.messages.final;
      }
    }
    
    // Return default message if specific time message not found
    return this.messages.default || 'Reminder notification';
  } catch (error) {
    console.error('Error getting message:', error);
    return 'Reminder notification';
  }
};

// Instance method to check if a specific time is enabled
notificationSettingsSchema.methods.isTimeEnabled = function(timeOfDay) {
  try {
    // First check if the notification type is globally enabled
    if (!this.is_enabled) {
      return false;
    }
    
    // Check if the specific time is enabled
    if (this.time_settings && this.time_settings[timeOfDay]) {
      return this.time_settings[timeOfDay].enabled !== false; // Default to true if not explicitly set
    }
    
    // If time_settings doesn't exist or the specific time isn't configured, default to enabled
    return true;
  } catch (error) {
    console.error('Error checking if time is enabled:', error);
    return true; // Default to enabled on error
  }
};

const NotificationSettings = mongoose.model('NotificationSettings', notificationSettingsSchema);

module.exports = NotificationSettings;
