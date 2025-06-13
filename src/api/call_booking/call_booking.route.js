const express = require('express');
const router = express.Router();

const {
  create_call_booking,
  get_call_bookings,
  get_call_booking,
  update_call_booking,
  delete_call_booking
} = require('./call_booking.controller');

const { protect, authorize } = require('../../../middleware/auth');

// Import time slot router
const time_slot_router = require('./time_slot.route');

// Re-route into time slot router
router.use('/time-slots', time_slot_router);

// Public route for getting available time slots
const { get_available_slots } = require('./time_slot.controller');
router.route('/available-slots').get(get_available_slots);

// Protected route for creating call bookings (requires authentication)
router.route('/')
  .post(protect, create_call_booking)
  .get(protect, authorize('admin'), get_call_bookings);

// Admin-only routes for managing call bookings
router.route('/:id')
  .get(protect, authorize('admin'), get_call_booking)
  .put(protect, authorize('admin'), update_call_booking)
  .delete(protect, authorize('admin'), delete_call_booking);

module.exports = router;
