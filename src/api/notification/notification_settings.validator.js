/**
 * Notification Settings Validator
 * Validation rules for notification settings endpoints
 */
const { body, param } = require('express-validator');

/**
 * Validation for updating notification settings
 */
const update_notification_settings_validation = [
  param('type')
    .isIn(['medication_reminder', 'diet_reminder'])
    .withMessage('Notification type must be either medication_reminder or diet_reminder'),

  body('is_enabled')
    .optional()
    .isBoolean()
    .withMessage('is_enabled must be a boolean value'),

  body('title')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Title must be between 1 and 100 characters'),

  // Message validations
  body('messages.morning')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Morning message must be between 1 and 500 characters'),

  body('messages.afternoon')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Afternoon message must be between 1 and 500 characters'),

  body('messages.noon')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Noon message must be between 1 and 500 characters'),

  body('messages.night')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Night message must be between 1 and 500 characters'),

  body('messages.final')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Final message must be between 1 and 500 characters'),

  body('messages.default')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Default message must be between 1 and 500 characters')
];

/**
 * Validation for notification type parameter
 */
const notification_type_validation = [
  param('type')
    .isIn(['medication_reminder', 'diet_reminder'])
    .withMessage('Notification type must be either medication_reminder or diet_reminder')
];

module.exports = {
  update_notification_settings_validation,
  notification_type_validation
};
