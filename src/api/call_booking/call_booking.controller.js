const CallBooking = require('./call_booking.model');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Create a new call booking
 * @route   POST /api/v1/call-bookings
 * @access  Public
 */
const create_call_booking = async_handler(async (req, res) => {
  // Create new call booking
  const call_booking_data = {
    name: req.body.name,
    phone_number: req.body.phone_number,
    description: req.body.description
  };

  // If user is logged in, associate the booking with their account
  if (req.user) {
    call_booking_data.user = req.user.id;
  }

  const call_booking = await CallBooking.create(call_booking_data);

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

  // Build query with optional status filter
  let query = {};
  if (req.query.status && ['pending', 'contacted', 'resolved'].includes(req.query.status)) {
    query.status = req.query.status;
  }

  // Get call bookings with pagination
  const call_bookings = await CallBooking.find(query)
    .populate('user', 'name email')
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
  const call_booking = await CallBooking.findById(req.params.id).populate('user', 'name email');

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

  // Allow updating only specific fields
  const allowed_fields = ['status', 'admin_notes', 'is_resolved'];
  const update_data = {};

  for (const field of allowed_fields) {
    if (req.body[field] !== undefined) {
      update_data[field] = req.body[field];
    }
  }

  // Ensure is_resolved is set to true if status is 'resolved'
  if (update_data.status === 'resolved') {
    update_data.is_resolved = true;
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

  await call_booking.remove();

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
