const CallBooking = require('./call_booking.model');
const TimeSlot = require('./time_slot.model');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Create a new call booking
 * @route   POST /api/v1/call-bookings
 * @access  Public
 */
const create_call_booking = async_handler(async (req, res, next) => {
  // Validate required booking fields
  if (!req.body.booking_date || !req.body.time_slot) {
    return next(new ErrorResponse('Please provide both booking date and time slot', 400));
  }

  // Check if the selected time slot exists and is available on the requested date
  const time_slot = await TimeSlot.findById(req.body.time_slot);
  if (!time_slot) {
    return next(new ErrorResponse('Selected time slot not found', 404));
  }

  // Parse booking date from dd-mm-yyyy format
  let booking_date;
  
  try {
    // Parse date from DD-MM-YYYY format
    const [day, month, year] = req.body.booking_date.split('-').map(Number);
    booking_date = new Date(year, month - 1, day); // Month is 0-indexed in JavaScript Date
    
    // Validate the date is valid
    if (isNaN(booking_date.getTime())) {
      return next(new ErrorResponse('Invalid date provided', 400));
    }
  } catch (err) {
    return next(new ErrorResponse('Invalid date format. Please use dd-mm-yyyy format', 400));
  }
  
  // Check if the time slot is available on the requested date
  if (!time_slot.is_available_on_date(booking_date)) {
    return next(new ErrorResponse('Selected time slot is not available on the requested date', 400));
  }

  // Check if the time slot is already booked on the requested date
  // Convert to date-only string for comparison (YYYY-MM-DD)
  const booking_date_string = booking_date.toISOString().split('T')[0];
  
  // Check if there's already a booking for this slot on this date
  const is_already_booked = time_slot.booked_dates.some(
    booked_date => new Date(booked_date.date).toISOString().split('T')[0] === booking_date_string
  );
  
  if (is_already_booked) {
    return next(new ErrorResponse('This time slot is already booked for the requested date', 400));
  }

  // Create new call booking with date and time slot
  const call_booking_data = {
    booking_date: booking_date, // Use the parsed Date object instead of string
    time_slot: req.body.time_slot
  };

  // If user is logged in, associate the booking with their account
  if (req.user) {
    call_booking_data.user = req.user.id;
    
    // If name and phone_number are provided, include them
    if (req.body.name) {
      call_booking_data.name = req.body.name;
    }
    
    if (req.body.phone_number) {
      call_booking_data.phone_number = req.body.phone_number;
    }
  } else {
    // If not logged in, we should require at least an identification method
    return next(new ErrorResponse('User must be authenticated to book a call', 401));
  }

  // Create the booking
  const call_booking = await CallBooking.create(call_booking_data);
  
  // Mark the time slot as booked for this date
  time_slot.booked_dates.push({
    date: booking_date,
    booking_id: call_booking._id
  });
  
  // Save the updated time slot
  await time_slot.save();

  res.status(201).json({
    success: true,
    data: call_booking
  });
});

/**
 * @desc    Get all call bookings (admin only)
 * @route   GET /api/v1/call-bookings
 * @access  Private/Admin
 */
const get_call_bookings = async_handler(async (req, res) => {
  // Add pagination and filtering options
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const start_index = (page - 1) * limit;
  const end_index = page * limit;
  const total = await CallBooking.countDocuments();

  // Build query with optional resolved filter
  let query = {};
  if (req.query.is_resolved !== undefined) {
    query.is_resolved = req.query.is_resolved === 'true';
  }

  // Get call bookings with pagination
  const call_bookings = await CallBooking.find(query)
    .populate('user', 'name email')
    .populate('time_slot', 'time')
    .sort({ created_at: -1 })
    .skip(start_index)
    .limit(limit);

  // Pagination result
  const pagination = {};

  // Add next page if available
  if (end_index < total) {
    pagination.next = {
      page: page + 1,
      limit
    };
  }

  // Add previous page if available
  if (start_index > 0) {
    pagination.prev = {
      page: page - 1,
      limit
    };
  }

  res.status(200).json({
    success: true,
    count: call_bookings.length,
    pagination,
    data: call_bookings
  });
});

/**
 * @desc    Get single call booking by ID
 * @route   GET /api/v1/call-bookings/:id
 * @access  Private/Admin
 */
const get_call_booking = async_handler(async (req, res, next) => {
  const call_booking = await CallBooking.findById(req.params.id)
    .populate('user', 'name email')
    .populate('time_slot', 'time');

  if (!call_booking) {
    return next(new ErrorResponse(`Call booking not found with id of ${req.params.id}`, 404));
  }

  res.status(200).json({
    success: true,
    data: call_booking
  });
});

/**
 * @desc    Update call booking status (admin only)
 * @route   PUT /api/v1/call-bookings/:id
 * @access  Private/Admin
 */
const update_call_booking = async_handler(async (req, res, next) => {
  let call_booking = await CallBooking.findById(req.params.id);

  if (!call_booking) {
    return next(new ErrorResponse(`Call booking not found with id of ${req.params.id}`, 404));
  }

  // We only allow updating the is_resolved field
  const update_data = {};
  
  if (req.body.is_resolved !== undefined) {
    update_data.is_resolved = req.body.is_resolved;
  }

  call_booking = await CallBooking.findByIdAndUpdate(
    req.params.id,
    update_data,
    {
      new: true,
      runValidators: true
    }
  );

  res.status(200).json({
    success: true,
    data: call_booking
  });
});

/**
 * @desc    Delete call booking (admin only)
 * @route   DELETE /api/v1/call-bookings/:id
 * @access  Private/Admin
 */
const delete_call_booking = async_handler(async (req, res, next) => {
  const call_booking = await CallBooking.findById(req.params.id);

  if (!call_booking) {
    return next(new ErrorResponse(`Call booking not found with id of ${req.params.id}`, 404));
  }

  await call_booking.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

module.exports = {
  create_call_booking,
  get_call_bookings,
  get_call_booking,
  update_call_booking,
  delete_call_booking
};
