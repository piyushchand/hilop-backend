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

// Public route for creating call bookings
router.route('/')
  .post(create_call_booking)
  .get(protect, authorize('admin'), get_call_bookings);

// Admin-only routes for managing call bookings
router.route('/:id')
  .get(protect, authorize('admin'), get_call_booking)
  .put(protect, authorize('admin'), update_call_booking)
  .delete(protect, authorize('admin'), delete_call_booking);

module.exports = router;
