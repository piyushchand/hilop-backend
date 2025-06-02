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
  get_dosage_tracking_by_product,
  check_in_dosage,
  add_day_check_ins,
  deactivate_dosage_tracking,
  get_calendar_data,
  update_reminder_settings
} = require('./dosage_checkin.controller');

// Import middleware
const { protect } = require('../../../middleware/auth');

// Initialize dosage tracking
router.post('/initialize', [
  protect,
  check('order_id', 'Order ID is required').notEmpty(),
  check('product_id', 'Product ID is required').notEmpty()
], initialize_dosage_tracking);

// Get all dosage tracking record for user with all products
router.get('/', protect, get_dosage_tracking);

// Get dosage tracking for a specific product
router.get('/product/:product_id', protect, get_dosage_tracking_by_product);

// Check-in a dosage
router.post('/checkin', [
  protect,
  check('date', 'Date is required').notEmpty(),
  check('time_of_day', 'Time of day is required').isIn(['morning', 'afternoon', 'night']),
  check('product_id', 'Product ID is required').notEmpty()
], check_in_dosage);

// Add check-ins for a new day
router.post('/add-day', [
  protect,
  check('product_id', 'Product ID is required').notEmpty()
], add_day_check_ins);

// Deactivate dosage tracking for a product
router.put('/deactivate', [
  protect,
  check('product_id', 'Product ID is required').notEmpty()
], deactivate_dosage_tracking);

// Get calendar data with check-in status
router.get('/calendar', protect, get_calendar_data);

// Update reminder settings
router.put('/reminder-settings', [
  protect,
  check('enabled', 'Enabled must be a boolean').optional().isBoolean(),
  check('morning_time', 'Morning time must be in format HH:MM').optional().matches(/^([01]\d|2[0-3]):([0-5]\d)$/),
  check('afternoon_time', 'Afternoon time must be in format HH:MM').optional().matches(/^([01]\d|2[0-3]):([0-5]\d)$/),
  check('night_time', 'Night time must be in format HH:MM').optional().matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
], update_reminder_settings);

module.exports = router;
