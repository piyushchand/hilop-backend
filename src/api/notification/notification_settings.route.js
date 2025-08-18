/**
 * Notification Settings Routes
 * Routes for managing notification settings in admin panel
 */
const express = require('express');
const router = express.Router();

// Import controllers
const {
  get_all_notification_settings,
  get_notification_settings_by_type,
  update_notification_settings,
  reset_notification_settings,
  toggle_notification_status,
  toggle_time_notification_status
} = require('./notification_settings.controller');

// Import validators
const {
  update_notification_settings_validation,
  notification_type_validation
} = require('./notification_settings.validator');

// Import middleware
const { protect, authorize } = require('../../../middleware/auth');

// Apply authentication and admin middleware to all routes
router.use(protect);
router.use(authorize('admin'));

/**
 * @route   GET /api/notification-settings
 * @desc    Get all notification settings
 * @access  Admin
 */
router.get('/', get_all_notification_settings);

/**
 * @route   GET /api/notification-settings/:type
 * @desc    Get notification settings for a specific type
 * @access  Admin
 */
router.get('/:type', notification_type_validation, get_notification_settings_by_type);

/**
 * @route   PUT /api/notification-settings/:type
 * @desc    Update notification settings for a specific type
 * @access  Admin
 */
router.put('/:type', update_notification_settings_validation, update_notification_settings);

/**
 * @route   PATCH /api/notification-settings/:type/toggle
 * @desc    Toggle notification enabled/disabled status
 * @access  Admin
 */
router.patch('/:type/toggle', notification_type_validation, toggle_notification_status);

/**
 * @route   POST /api/notification-settings/:type/reset
 * @desc    Reset notification settings to default
 * @access  Admin
 */
router.post('/:type/reset', notification_type_validation, reset_notification_settings);

/**
 * @route   PATCH /api/notification-settings/:type/time/:timeOfDay/toggle
 * @desc    Toggle time-specific notification enabled/disabled status
 * @access  Admin
 */
router.patch('/:type/time/:timeOfDay/toggle', toggle_time_notification_status);

module.exports = router;
