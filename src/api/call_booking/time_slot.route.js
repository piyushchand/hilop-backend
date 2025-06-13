const express = require('express');
const router = express.Router({ mergeParams: true });

const {
  create_time_slot,
  get_time_slots,
  get_time_slot,
  update_time_slot,
  delete_time_slot,
  add_enabled_date,
  remove_enabled_date,
  get_available_slots
} = require('./time_slot.controller');

const { protect, authorize } = require('../../../middleware/auth');

// Public route for getting available slots
router.route('/available').get(get_available_slots);

// Admin-only routes for managing time slots
router.route('/')
  .get(protect, authorize('admin'), get_time_slots)
  .post(protect, authorize('admin'), create_time_slot);

router.route('/:id')
  .get(protect, authorize('admin'), get_time_slot)
  .put(protect, authorize('admin'), update_time_slot)
  .delete(protect, authorize('admin'), delete_time_slot);

// Routes for managing enabled dates
router.route('/:id/enabled-dates')
  .post(protect, authorize('admin'), add_enabled_date);

router.route('/:id/enabled-dates/:date')
  .delete(protect, authorize('admin'), remove_enabled_date);

module.exports = router;
