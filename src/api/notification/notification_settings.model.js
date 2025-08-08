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
  if (this.notification_type === 'medication_reminder') {
    switch (timeOfDay) {
      case 'morning':
        return this.messages.morning || "Good morning! Time to take your morning medication.";
      case 'afternoon':
        return this.messages.afternoon || "Don't forget your afternoon medication!";
      case 'night':
        return this.messages.night || "Time for your evening medication. Don't forget!";
      default:
        return this.messages.default || "Time to take your medication!";
    }
  } else if (this.notification_type === 'diet_reminder') {
    switch (timeOfDay) {
      case 'morning':
        return this.messages.morning || "Good morning! Remember to log your breakfast today.";
      case 'noon':
        return this.messages.noon || "It's lunchtime! Remember to log your meal.";
      case 'night':
        return this.messages.night || "Dinner time! Remember to log your evening meal.";
      case 'final':
        return this.messages.final || "Have you logged all your meals today? Don't forget before going to bed!";
      default:
        return this.messages.default || "Don't forget to log your meals today!";
    }
  }
  
  return this.messages.default || "Don't forget your reminder!";
};

const NotificationSettings = mongoose.model('NotificationSettings', notificationSettingsSchema);

module.exports = NotificationSettings;
