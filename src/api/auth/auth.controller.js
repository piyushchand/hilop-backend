const { validationResult } = require('express-validator');
const User = require('../user/user.model');
const asyncHandler = require('../../../middleware/async');
const smsService = require('../../../utils/smsService');
const emailService = require('../../../utils/emailService');

/**
 * @desc    Register a new user
 * @route   POST /api/v1/auth/register
 * @access  Public
 */
exports.register = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { name, email, mobile_number, birthdate } = req.body;

  // Format mobile number - remove '+' if present
  const formatted_mobile_number = mobile_number.startsWith('+') 
    ? mobile_number.substring(1) 
    : mobile_number;

  // Check if user already exists with this email or mobile number
  const existing_user = await User.findOne({
    $or: [{ email }, { mobile_number: formatted_mobile_number }]
  });

  if (existing_user) {
    return res.status(400).json({
      success: false,
      message: 'User with this email or mobile number already exists'
    });
  }

  // Create new user
  const user = await User.create({
    name,
    email,
    mobile_number: formatted_mobile_number,
    birthdate
  });

  // Send OTP using Twilio Verify
  const sms_response = await smsService.sendOTP(formatted_mobile_number);

  // Return response
  res.status(201).json({
    success: true,
    message: 'User registered successfully. Please verify your mobile number with the OTP sent.',
    otp_sent: sms_response.success,
    data: {
      user_id: user._id
    }
  });
});

/**
 * @desc    Verify OTP after registration
 * @route   POST /api/v1/auth/verify-otp
 * @access  Public
 */
exports.verify_otp = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { user_id, otp } = req.body;

  // Find user by ID
  const user = await User.findById(user_id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Verify OTP using Twilio Verify
  const verification_result = await smsService.verifyOTP(user.mobile_number, otp);
  
  if (!verification_result.success) {
    return res.status(400).json({
      success: false,
      message: verification_result.message
    });
  }

  // Mark user as verified
  user.is_verified = true;
  await user.save();

  // Generate JWT token
  const token = user.getSignedJwtToken();

  // Return response with token
  res.status(200).json({
    success: true,
    message: 'OTP verified successfully',
    token
  });
});

/**
 * @desc    Login user (send OTP)
 * @route   POST /api/v1/auth/login
 * @access  Public
 */
exports.login = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { mobile_number, email, is_admin } = req.body;
  
  // Check if we have either mobile_number or email
  if (!mobile_number && !email) {
    return res.status(400).json({
      success: false,
      message: 'Either mobile number or email is required'
    });
  }

  let user;
  let otp_response;

  // Admin login with email
  if (is_admin && email) {
    // Find admin user by email
    user = await User.findOne({ email, is_admin: true });
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found with the provided email'
      });
    }
    
    // Send OTP via email
    otp_response = await emailService.send_email_otp(email);
  } 
  // Regular user login with mobile number
  else if (mobile_number) {
    // Format mobile number - remove '+' if present
    const formatted_mobile_number = mobile_number.startsWith('+') 
      ? mobile_number.substring(1) 
      : mobile_number;

    // Build query object
    const query = { mobile_number: formatted_mobile_number };
    if (is_admin) {
      query.is_admin = true;
    }

    // Find user by mobile number and admin status if specified
    user = await User.findOne(query);
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found with the provided credentials'
      });
    }

    // Send OTP using Twilio Verify
    otp_response = await smsService.sendOTP(formatted_mobile_number);
  }
  else {
    return res.status(400).json({
      success: false,
      message: 'Invalid login method'
    });
  }

  // Return response
  res.status(200).json({
    success: true,
    message: `OTP sent for login verification${email ? ' to your email' : ''}`,
    otp_sent: otp_response.success,
    data: {
      user_id: user._id,
      is_email_otp: !!email
    }
  });
});

/**
 * @desc    Verify login OTP
 * @route   POST /api/v1/auth/verify-login
 * @access  Public
 */
exports.verify_login_otp = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { user_id, otp, is_email_otp } = req.body;

  // Find user by ID
  const user = await User.findById(user_id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  let verification_result;

  // Verify OTP based on the method used
  if (is_email_otp) {
    // Verify email OTP
    verification_result = await emailService.verify_email_otp(user.email, otp);
  } else {
    // Verify SMS OTP using Twilio Verify
    verification_result = await smsService.verifyOTP(user.mobile_number, otp);
  }
  
  if (!verification_result.success) {
    return res.status(400).json({
      success: false,
      message: verification_result.message
    });
  }

  // Generate JWT token
  const token = user.getSignedJwtToken();

  // Return response with token
  res.status(200).json({
    success: true,
    message: 'Login successful',
    token,
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobile_number: user.mobile_number,
        is_verified: user.is_verified,
        is_admin: user.is_admin
      }
    }
  });
});
