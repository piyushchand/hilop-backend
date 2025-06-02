/**
 * Dosage Check-in Routes
 * API routes for dosage check-ins
 */
const express = require('express');
const { check } = require('express-validator');
const router = express.Router();

// Import controllers
const {
  initialize_dosage_tracking,
  get_dosage_tracking,
  get_dosage_tracking_by_id,
  check_in_dosage,
  deactivate_dosage_tracking,
  get_calendar_data,
  update_reminder_settings
} = require('./dosage_checkin.controller');

// Import middleware
const { protect } = require('../../../middleware/auth');

// Routes
router.route('/')
  .get(protect, get_dosage_tracking)
  .post(protect, [
    check('order_id')
      .not().isEmpty()
      .withMessage('Order ID is required')
      .isMongoId()
      .withMessage('Invalid Order ID format'),
    check('product_id')
      .not().isEmpty()
      .withMessage('Product ID is required')
      .isMongoId()
      .withMessage('Invalid Product ID format')
  ], initialize_dosage_tracking);

router.route('/calendar')
  .get(protect, get_calendar_data);

router.route('/:id')
  .get(protect, get_dosage_tracking_by_id);

router.route('/:id/checkin')
  .post(protect, [
    check('date')
      .not().isEmpty()
      .withMessage('Date is required')
      .isISO8601()
      .withMessage('Invalid date format'),
    check('time_of_day')
      .not().isEmpty()
      .withMessage('Time of day is required')
      .isIn(['morning', 'afternoon', 'night'])
      .withMessage('Time of day must be morning, afternoon, or night'),
  ], check_in_dosage);

router.route('/:id/reminder-settings')
  .put(protect, [
    check('enabled')
      .optional()
      .isBoolean()
      .withMessage('enabled must be a boolean value'),
    check('morning_time')
      .optional()
      .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .withMessage('morning_time must be in the format HH:MM'),
    check('afternoon_time')
      .optional()
      .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .withMessage('afternoon_time must be in the format HH:MM'),
    check('night_time')
      .optional()
      .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .withMessage('night_time must be in the format HH:MM')
  ], update_reminder_settings);

router.route('/:id/deactivate')
  .put(protect, deactivate_dosage_tracking);

module.exports = router;
