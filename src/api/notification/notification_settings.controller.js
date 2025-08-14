/**
 * Notification Settings Controller
 * Handles admin operations for notification settings management
 */
const NotificationSettings = require('./notification_settings.model');
const { validationResult } = require('express-validator');

/**
 * Get all notification settings
 * @route GET /notification-settings
 * @access Admin
 */
const get_all_notification_settings = async (req, res) => {
  try {
    // Get settings for both notification types
    const medicationSettings = await NotificationSettings.getSettings('medication_reminder');
    const dietSettings = await NotificationSettings.getSettings('diet_reminder');

    res.status(200).json({
      success: true,
      data: {
        medication_reminder: medicationSettings,
        diet_reminder: dietSettings
      }
    });
  } catch (error) {
    console.error('Error fetching notification settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notification settings',
      error: error.message
    });
  }
};

/**
 * Get notification settings for a specific type
 * @route GET /notification-settings/:type
 * @access Admin
 */
const get_notification_settings_by_type = async (req, res) => {
  try {
    const { type } = req.params;

    // Validate notification type
    if (!['medication_reminder', 'diet_reminder'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid notification type. Must be medication_reminder or diet_reminder'
      });
    }

    const settings = await NotificationSettings.getSettings(type);

    res.status(200).json({
      success: true,
      data: settings
    });
  } catch (error) {
    console.error(`Error fetching notification settings for ${req.params.type}:`, error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notification settings',
      error: error.message
    });
  }
};

/**
 * Update notification settings for a specific type
 * @route PUT /notification-settings/:type
 * @access Admin
 */
const update_notification_settings = async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { type } = req.params;
    const updates = req.body;

    // Validate notification type
    if (!['medication_reminder', 'diet_reminder'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid notification type. Must be medication_reminder or diet_reminder'
      });
    }

    // Update the settings
    const updatedSettings = await NotificationSettings.updateSettings(type, updates);

    res.status(200).json({
      success: true,
      message: 'Notification settings updated successfully',
      data: updatedSettings
    });
  } catch (error) {
    console.error(`Error updating notification settings for ${req.params.type}:`, error);
    res.status(500).json({
      success: false,
      message: 'Failed to update notification settings',
      error: error.message
    });
  }
};

/**
 * Reset notification settings to default for a specific type
 * @route POST /notification-settings/:type/reset
 * @access Admin
 */
const reset_notification_settings = async (req, res) => {
  try {
    const { type } = req.params;

    // Validate notification type
    if (!['medication_reminder', 'diet_reminder'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid notification type. Must be medication_reminder or diet_reminder'
      });
    }

    // Delete existing settings to trigger default creation
    await NotificationSettings.findOneAndDelete({ notification_type: type });
    
    // Get fresh default settings
    const defaultSettings = await NotificationSettings.getSettings(type);

    res.status(200).json({
      success: true,
      message: 'Notification settings reset to default successfully',
      data: defaultSettings
    });
  } catch (error) {
    console.error(`Error resetting notification settings for ${req.params.type}:`, error);
    res.status(500).json({
      success: false,
      message: 'Failed to reset notification settings',
      error: error.message
    });
  }
};

/**
 * Toggle notification enabled/disabled status
 * @route PATCH /notification-settings/:type/toggle
 * @access Admin
 */
const toggle_notification_status = async (req, res) => {
  try {
    const { type } = req.params;

    // Validate notification type
    if (!['medication_reminder', 'diet_reminder'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid notification type. Must be medication_reminder or diet_reminder'
      });
    }

    // Get current settings
    const currentSettings = await NotificationSettings.getSettings(type);
    
    // Toggle the enabled status
    const updatedSettings = await NotificationSettings.updateSettings(type, {
      is_enabled: !currentSettings.is_enabled
    });

    res.status(200).json({
      success: true,
      message: `Notification ${updatedSettings.is_enabled ? 'enabled' : 'disabled'} successfully`,
      data: updatedSettings
    });
  } catch (error) {
    console.error(`Error toggling notification status for ${req.params.type}:`, error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle notification status',
      error: error.message
    });
  }
};

/**
 * Toggle time-specific notification status
 * @route PATCH /notification-settings/:type/time/:timeOfDay/toggle
 * @access Admin
 */
const toggle_time_notification_status = async (req, res) => {
  try {
    const { type, timeOfDay } = req.params;
    const { enabled } = req.body;

    // Validate notification type
    if (!['medication_reminder', 'diet_reminder'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid notification type. Must be medication_reminder or diet_reminder'
      });
    }

    // Validate time of day based on notification type
    const validTimes = {
      medication_reminder: ['morning', 'afternoon', 'night'],
      diet_reminder: ['morning', 'noon', 'night', 'final']
    };

    if (!validTimes[type].includes(timeOfDay)) {
      return res.status(400).json({
        success: false,
        message: `Invalid time of day for ${type}. Must be one of: ${validTimes[type].join(', ')}`
      });
    }

    // Get current settings
    const settings = await NotificationSettings.getSettings(type);

    // Initialize time_settings if it doesn't exist
    if (!settings.time_settings) {
      settings.time_settings = {};
    }

    // Initialize the specific time setting if it doesn't exist
    if (!settings.time_settings[timeOfDay]) {
      settings.time_settings[timeOfDay] = {
        enabled: true,
        time: getDefaultTime(timeOfDay)
      };
    }

    // Toggle or set the enabled status
    if (typeof enabled === 'boolean') {
      settings.time_settings[timeOfDay].enabled = enabled;
    } else {
      settings.time_settings[timeOfDay].enabled = !settings.time_settings[timeOfDay].enabled;
    }

    // Save the updated settings
    await settings.save();

    res.status(200).json({
      success: true,
      message: `${timeOfDay} notifications for ${type} ${settings.time_settings[timeOfDay].enabled ? 'enabled' : 'disabled'}`,
      data: settings
    });
  } catch (error) {
    console.error(`Error toggling time notification status for ${req.params.type}:`, error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle time notification status',
      error: error.message
    });
  }
};

/**
 * Helper function to get default time for each time of day
 */
const getDefaultTime = (timeOfDay) => {
  const defaultTimes = {
    morning: "09:00",
    afternoon: "14:00",
    night: "21:00",
    noon: "12:00",
    final: "22:00"
  };
  return defaultTimes[timeOfDay] || "12:00";
};

module.exports = {
  get_all_notification_settings,
  get_notification_settings_by_type,
  update_notification_settings,
  reset_notification_settings,
  toggle_notification_status,
  toggle_time_notification_status
};
