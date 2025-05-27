const { validationResult } = require('express-validator');
const Address = require('./address.model');
const asyncHandler = require('../../../middleware/async');
const { verify_address: verify_address_service } = require('../../../utils/delhiveryService');

/**
 * @desc    Create a new address
 * @route   POST /api/v1/addresses
 * @access  Private
 */
exports.create_address = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Format phone number - remove '+' if present
  if (req.body.phone_number && req.body.phone_number.startsWith('+')) {
    req.body.phone_number = req.body.phone_number.substring(1);
  }

  // Add user ID to request body
  req.body.user = req.user.id;

  // Check if this is the first address for the user
  const address_count = await Address.countDocuments({ user: req.user.id });
  if (address_count === 0) {
    // If it's the first address, set it as default
    req.body.is_default = true;
  } else if (req.body.is_default) {
    // If setting this address as default, unset default for all other addresses
    await Address.updateMany(
      { user: req.user.id },
      { $set: { is_default: false } }
    );
  }

  // Create new address
  const address = await Address.create(req.body);

  // Return response
  res.status(201).json({
    success: true,
    message: 'Address created successfully',
    data: address
  });
});

/**
 * @desc    Get all addresses for the logged-in user with pagination
 * @route   GET /api/v1/addresses
 * @access  Private
 */
exports.get_addresses = asyncHandler(async (req, res) => {
  let query = {};

  // If user is not admin, only show their own addresses
  if (!req.user.is_admin) {
    query.user = req.user.id;
  } else if (req.query.user) {
    // If admin and user query param is provided, filter by that user
    query.user = req.query.user;
  }

  // Pagination parameters
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  // Get total count for pagination metadata
  const total_count = await Address.countDocuments(query);
  
  // Get paginated addresses for the user
  const addresses = await Address.find(query)
    .sort({ is_default: -1, created_at: -1 })
    .skip(skip)
    .limit(limit);

  // Return response with pagination metadata
  res.status(200).json({
    success: true,
    count: addresses.length,
    total_count: total_count,
    pagination: {
      current_page: page,
      total_pages: Math.ceil(total_count / limit),
      per_page: limit,
      has_next_page: page * limit < total_count,
      has_prev_page: page > 1
    },
    data: addresses
  });
});

/**
 * @desc    Get single address by ID
 * @route   GET /api/v1/addresses/:id
 * @access  Private
 */
exports.get_address = asyncHandler(async (req, res) => {
  // Find address by ID
  const address = await Address.findById(req.params.id);

  // Check if address exists
  if (!address) {
    return res.status(404).json({
      success: false,
      message: 'Address not found'
    });
  }

  // Check if user is authorized to view this address
  if (address.user.toString() !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to access this address'
    });
  }

  // Return response
  res.status(200).json({
    success: true,
    data: address
  });
});

/**
 * @desc    Update an address
 * @route   PUT /api/v1/addresses/:id
 * @access  Private
 */
exports.update_address = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Format phone number - remove '+' if present
  if (req.body.phone_number && req.body.phone_number.startsWith('+')) {
    req.body.phone_number = req.body.phone_number.substring(1);
  }

  // Find address by ID
  let address = await Address.findById(req.params.id);

  // Check if address exists
  if (!address) {
    return res.status(404).json({
      success: false,
      message: 'Address not found'
    });
  }

  // Check if user is authorized to update this address
  if (address.user.toString() !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to update this address'
    });
  }

  // If setting this address as default, unset default for all other addresses
  if (req.body.is_default) {
    await Address.updateMany(
      { user: address.user },
      { $set: { is_default: false } }
    );
  }

  // Update address
  address = await Address.findByIdAndUpdate(
    req.params.id, 
    req.body, 
    { 
      new: true, 
      runValidators: true 
    }
  );

  // Return response
  res.status(200).json({
    success: true,
    message: 'Address updated successfully',
    data: address
  });
});

/**
 * @desc    Delete an address
 * @route   DELETE /api/v1/addresses/:id
 * @access  Private
 */
exports.delete_address = asyncHandler(async (req, res) => {
  // Find address by ID
  const address = await Address.findById(req.params.id);

  // Check if address exists
  if (!address) {
    return res.status(404).json({
      success: false,
      message: 'Address not found'
    });
  }

  // Check if user is authorized to delete this address
  if (address.user.toString() !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to delete this address'
    });
  }

  // Delete address
  await address.deleteOne();

  // If the deleted address was the default one, set another address as default if available
  if (address.is_default) {
    const another_address = await Address.findOne({ user: address.user });
    if (another_address) {
      another_address.is_default = true;
      await another_address.save();
    }
  }

  // Return response
  res.status(200).json({
    success: true,
    message: 'Address deleted successfully',
    data: {}
  });
});

/**
 * @desc    Verify an address for delivery
 * @route   POST /api/v1/addresses/verify/:id
 * @access  Private
 */
exports.verify_address = asyncHandler(async (req, res) => {
  // Find address by ID
  const address = await Address.findById(req.params.id);

  // Check if address exists
  if (!address) {
    return res.status(404).json({
      success: false,
      message: 'Address not found'
    });
  }

  // Check if user is authorized to verify this address
  if (address.user.toString() !== req.user.id && !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to verify this address'
    });
  }

  try {
    // Verify address with Delhivery service
    const verification_result = await verify_address_service({
      name: address.name,
      phone_number: address.phone_number,
      address: address.address,
      landmark: address.landmark,
      city: address.city,
      zipcode: address.zipcode,
      state: address.state,
      country: address.country
    });
    
    // Return response
    if (verification_result.is_verified) {
      res.status(200).json({
        success: true,
        message: verification_result.message,
        data: {
          is_verified: true,
          address_id: address._id,
          estimated_delivery_days: verification_result.estimated_delivery_days,
          is_cash_on_delivery_available: verification_result.is_cash_on_delivery_available,
          formatted_address: verification_result.formatted_address
        }
      });
    } else {
      res.status(400).json({
        success: false,
        message: verification_result.message,
        data: {
          is_verified: false,
          address_id: address._id
        }
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error verifying address',
      error: error.message
    });
  }
});
