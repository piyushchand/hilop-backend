const TimeSlot = require('./time_slot.model');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Create a new time slot
 * @route   POST /api/v1/call-bookings/time-slots
 * @access  Private/Admin
 */
const create_time_slot = async_handler(async (req, res) => {
  // Add the admin user as the creator
  req.body.created_by = req.user.id;
  
  const time_slot = await TimeSlot.create(req.body);

  res.status(201).json({
    success: true,
    data: time_slot
  });
});

/**
 * @desc    Get all time slots
 * @route   GET /api/v1/call-bookings/time-slots
 * @access  Private/Admin
 */
const get_time_slots = async_handler(async (req, res) => {
  const time_slots = await TimeSlot.find().sort('time');

  res.status(200).json({
    success: true,
    count: time_slots.length,
    data: time_slots
  });
});

/**
 * @desc    Get single time slot
 * @route   GET /api/v1/call-bookings/time-slots/:id
 * @access  Private/Admin
 */
const get_time_slot = async_handler(async (req, res, next) => {
  const time_slot = await TimeSlot.findById(req.params.id);

  if (!time_slot) {
    return next(new ErrorResponse(`Time slot not found with id of ${req.params.id}`, 404));
  }

  res.status(200).json({
    success: true,
    data: time_slot
  });
});

/**
 * @desc    Update time slot
 * @route   PUT /api/v1/call-bookings/time-slots/:id
 * @access  Private/Admin
 */
const update_time_slot = async_handler(async (req, res, next) => {
  let time_slot = await TimeSlot.findById(req.params.id);

  if (!time_slot) {
    return next(new ErrorResponse(`Time slot not found with id of ${req.params.id}`, 404));
  }

  time_slot = await TimeSlot.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  );

  res.status(200).json({
    success: true,
    data: time_slot
  });
});

/**
 * @desc    Delete time slot
 * @route   DELETE /api/v1/call-bookings/time-slots/:id
 * @access  Private/Admin
 */
const delete_time_slot = async_handler(async (req, res, next) => {
  const time_slot = await TimeSlot.findById(req.params.id);

  if (!time_slot) {
    return next(new ErrorResponse(`Time slot not found with id of ${req.params.id}`, 404));
  }

  await time_slot.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

/**
 * @desc    Add enabled date to time slot
 * @route   POST /api/v1/call-bookings/time-slots/:id/enabled-dates
 * @access  Private/Admin
 */
const add_enabled_date = async_handler(async (req, res, next) => {
  let time_slot = await TimeSlot.findById(req.params.id);

  if (!time_slot) {
    return next(new ErrorResponse(`Time slot not found with id of ${req.params.id}`, 404));
  }

  // Validate required fields
  if (!req.body.date) {
    return next(new ErrorResponse('Please provide a date to enable', 400));
  }

  // Convert to date-only string for comparison (YYYY-MM-DD)
  const date_string = new Date(req.body.date).toISOString().split('T')[0];
  
  // Check if this date is already enabled
  const date_already_enabled = time_slot.enabled_dates.some(
    enabled_date => new Date(enabled_date.date).toISOString().split('T')[0] === date_string
  );

  if (!date_already_enabled) {
    // Add new enabled date
    time_slot.enabled_dates.push({
      date: req.body.date
    });

    await time_slot.save();
  }

  res.status(200).json({
    success: true,
    data: time_slot
  });
});

/**
 * @desc    Remove enabled date from time slot
 * @route   DELETE /api/v1/call-bookings/time-slots/:id/enabled-dates/:date
 * @access  Private/Admin
 */
const remove_enabled_date = async_handler(async (req, res, next) => {
  let time_slot = await TimeSlot.findById(req.params.id);

  if (!time_slot) {
    return next(new ErrorResponse(`Time slot not found with id of ${req.params.id}`, 404));
  }

  // Convert to date-only string for comparison
  const date_string = new Date(req.params.date).toISOString().split('T')[0];
  
  // Find the enabled date by date string
  const enabled_date_index = time_slot.enabled_dates.findIndex(
    enabled_date => new Date(enabled_date.date).toISOString().split('T')[0] === date_string
  );

  if (enabled_date_index === -1) {
    return next(new ErrorResponse(`Enabled date ${req.params.date} not found`, 404));
  }

  // Remove the enabled date
  time_slot.enabled_dates.splice(enabled_date_index, 1);
  await time_slot.save();

  res.status(200).json({
    success: true,
    data: time_slot
  });
});

/**
 * @desc    Get available time slots for a specific date
 * @route   GET /api/v1/call-bookings/available-slots
 * @access  Public
 */
const get_available_slots = async_handler(async (req, res, next) => {
  // Validate required query parameter
  if (!req.query.date) {
    return next(new ErrorResponse('Please provide a date to check available slots in dd-mm-yyyy format', 400));
  }
  
  // Validate date format (dd-mm-yyyy)
  const dateRegex = /^(0[1-9]|[12][0-9]|3[01])-(0[1-9]|1[0-2])-(\d{4})$/;
  if (!dateRegex.test(req.query.date)) {
    return next(new ErrorResponse('Invalid date format. Please use dd-mm-yyyy format', 400));
  }
  
  // Parse date from DD-MM-YYYY format
  const [day, month, year] = req.query.date.split('-').map(Number);
  const date = new Date(year, month - 1, day); // Month is 0-indexed in JavaScript Date
  
  // Validate if the date is valid
  if (isNaN(date.getTime())) {
    return next(new ErrorResponse('Invalid date provided', 400));
  }

  // Get all time slots
  const all_slots = await TimeSlot.find();
  
  // Filter slots that are available on the specified date
  const available_slots = all_slots.filter(slot => slot.is_available_on_date(date));

  res.status(200).json({
    success: true,
    count: available_slots.length,
    data: available_slots
  });
});

module.exports = {
  create_time_slot,
  get_time_slots,
  get_time_slot,
  update_time_slot,
  delete_time_slot,
  add_enabled_date,
  remove_enabled_date,
  get_available_slots
};
