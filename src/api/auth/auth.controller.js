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

  // If user exists and is verified, return error
  if (existing_user && existing_user.is_verified) {
    return res.status(400).json({
      success: false,
      message: 'User with this email or mobile number already exists'
    });
  }
  
  // If user exists but is not verified, delete the old record
  if (existing_user && !existing_user.is_verified) {
    await User.findByIdAndDelete(existing_user._id);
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

  const { user_id, otp, fcm_token } = req.body;

  // Find user by ID
  const user = await User.findById(user_id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Determine verification method based on request data
  const is_email_otp = req.body.is_email_otp === true;
  
  let verification_result;
  
  if (is_email_otp) {
    // Verify email OTP
    verification_result = await emailService.verify_email_otp(user.email, otp);
  } else {
    // Verify SMS OTP
    verification_result = await smsService.verifyOTP(user.mobile_number, otp);
  }
  
  if (!verification_result.success) {
    return res.status(400).json({
      success: false,
      message: verification_result.message
    });
  }

  // Update FCM token if provided
  if (fcm_token) {
    user.fcm_token = fcm_token;
    await user.save();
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
        is_admin: user.is_admin,
        hilop_coins: user.hilop_coins
      }
    }
  });
});

/**
 * @desc    Authenticate with Google
 * @route   POST /api/v1/auth/google
 * @access  Public
 */
exports.google_auth = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { idToken, fcm_token } = req.body;

  try {
    // Verify the Google token
    const googleAuthService = require('../../../utils/googleAuthService');
    const google_user_info = await googleAuthService.verify_google_token(idToken);
    
    // Check if user already exists with this Google ID
    let user = await User.findOne({ google_id: google_user_info.google_id });
    
    if (user) {
      // Update FCM token if provided
      if (fcm_token) {
        user.fcm_token = fcm_token;
        await user.save();
      }
      
      // User exists, generate token
      const token = user.getSignedJwtToken();
      
      return res.status(200).json({
        success: true,
        message: 'Google authentication successful',
        token,
        data: {
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            mobile_number: user.mobile_number,
            is_verified: user.is_verified,
            is_admin: user.is_admin,
            auth_type: user.auth_type,
            hilop_coins: user.hilop_coins
          }
        }
      });
    }
    
    // Check if user exists with the same email
    user = await User.findOne({ email: google_user_info.email });
    
    if (user) {
      // Update existing user with Google ID
      user.google_id = google_user_info.google_id;
      user.auth_type = 'google';
      
      // If user wasn't verified before, verify them now
      if (!user.is_verified) {
        user.is_verified = true;
      }
      
      // Update profile image if user doesn't have one
      if (!user.profile_image && google_user_info.profile_image) {
        user.profile_image = google_user_info.profile_image;
      }
      
      // Update FCM token if provided
      if (fcm_token) {
        user.fcm_token = fcm_token;
      }
      
      await user.save();
      
      // Generate token
      const token = user.getSignedJwtToken();
      
      return res.status(200).json({
        success: true,
        message: 'Google authentication successful. Linked with existing account.',
        token,
        data: {
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            mobile_number: user.mobile_number,
            is_verified: user.is_verified,
            is_admin: user.is_admin,
            auth_type: user.auth_type,
            hilop_coins: user.hilop_coins
          }
        }
      });
    }
    
    // User doesn't exist, check if we have all required information
    if (!google_user_info.email || !google_user_info.name) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient information from Google. Email and name are required.'
      });
    }
    
    // Create a new user with Google information
    // Generate a placeholder mobile number (will need to be updated by user)
    const placeholder_mobile = `google_${Date.now()}`;
    
    const new_user = await User.create({
      name: google_user_info.name,
      email: google_user_info.email,
      mobile_number: placeholder_mobile,
      birthdate: new Date(), // Placeholder birthdate
      google_id: google_user_info.google_id,
      auth_type: 'google',
      is_verified: true,
      profile_image: google_user_info.profile_image || null
    });
    
    // Update FCM token if provided
    if (fcm_token) {
      new_user.fcm_token = fcm_token;
      await new_user.save();
    }
    
    // Generate token
    const token = new_user.getSignedJwtToken();
    
    // Return response with token and flag indicating profile completion needed
    res.status(201).json({
      success: true,
      message: 'Google authentication successful. Account created.',
      token,
      profile_incomplete: true,
      data: {
        user: {
          id: new_user._id,
          name: new_user.name,
          email: new_user.email,
          mobile_number: new_user.mobile_number,
          is_verified: new_user.is_verified,
          is_admin: new_user.is_admin,
          auth_type: new_user.auth_type,
          hilop_coins: new_user.hilop_coins
        }
      }
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: `Google authentication failed: ${error.message}`
    });
  }
});
