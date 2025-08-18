const { validationResult } = require('express-validator');
const User = require('../user/user.model');
const asyncHandler = require('../../../middleware/async');
const smsService = require('../../../utils/smsService');
const emailService = require('../../../utils/emailService');
const { generate_unique_referral_code } = require('../../utils/referral');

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

  const { name, email, mobile_number, auth_type } = req.body;

  // Format mobile number - remove '+' if present
  const formatted_mobile_number = mobile_number.startsWith('+') 
    ? mobile_number.substring(1) 
    : mobile_number;

  // Check if user already exists with this email or mobile number
  const existing_user = await User.findOne({
    $or: [{ email }, { mobile_number: formatted_mobile_number }]
  });

  // If user exists, is verified, and not deleted, return error
  if (existing_user && existing_user.is_verified && !existing_user.is_deleted) {
    return res.status(400).json({
      success: false,
      message: 'User with this email or mobile number already exists'
    });
  }
  
  // If user exists but is deleted, reactivate the account
  if (existing_user && existing_user.is_deleted) {
    existing_user.is_deleted = false;
    await existing_user.save();
    
    // Send OTP using Twilio Verify
    const sms_response = await smsService.sendOTP(formatted_mobile_number);

    // Return response
    return res.status(200).json({
      success: true,
      message: 'Account reactivated. Please verify your mobile number with the OTP sent.',
      otp_sent: sms_response.success,
      data: {
        user_id: existing_user._id
      }
    });
  }
  
  // If user exists but is not verified, delete the old record
  if (existing_user && !existing_user.is_verified) {
    await User.findByIdAndDelete(existing_user._id);
  }

  // Import referral utility
  const { generate_unique_referral_code, validate_referral_code } = require('../../utils/referral');

  // Handle referral code logic
  let referred_by = null;
  if (req.body.referral_code) {
    const referrer = await validate_referral_code(req.body.referral_code);
    if (!referrer) {
      return res.status(400).json({
        success: false,
        message: 'Invalid referral code.'
      });
    }
    // Prevent self-referral (by email or mobile)
    if ((referrer.email === email) || (referrer.mobile_number === formatted_mobile_number)) {
      return res.status(400).json({
        success: false,
        message: 'Self-referral is not allowed.'
      });
    }
    referred_by = referrer.referral_code;
  }

  // Generate unique referral code for this user
  const user_referral_code = await generate_unique_referral_code();

  // Create new user
  const user = await User.create({
    name,
    email,
    mobile_number: formatted_mobile_number,
    auth_type,
    referral_code: user_referral_code,
    referred_by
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

    // Test user bypass - skip OTP for test phone number
    if (formatted_mobile_number === '919934567890') {
      otp_response = { success: true, message: 'Test user - OTP bypassed' };
    } else {
      // Send OTP using Twilio Verify
      otp_response = await smsService.sendOTP(formatted_mobile_number);
    }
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
    // Test user bypass - accept test OTP for test phone number
    if (user.mobile_number === '919934567890' && otp === '123456') {
      verification_result = { success: true, message: 'Test user - OTP verified' };
    } else {
      // Verify SMS OTP
      verification_result = await smsService.verifyOTP(user.mobile_number, otp);
    }
  }
  
  if (!verification_result.success) {
    return res.status(400).json({
      success: false,
      message: verification_result.message
    });
  }

  // Update FCM token if provided and ensure user is verified
  if (fcm_token || !user.is_verified || !user.referral_code) {
    if (fcm_token) {
      user.fcm_token = fcm_token;
    }
    
    // Set user as verified if not already
    if (!user.is_verified) {
      user.is_verified = true;
    }
    
    // Generate referral code if user doesn't have one
    if (!user.referral_code) {
      user.referral_code = await generate_unique_referral_code();
    }
    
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
        profile_image: user.profile_image,
        email: user.email,
        mobile_number: user.mobile_number,
        is_verified: user.is_verified,
        is_admin: user.is_admin,
        hilop_coins: user.hilop_coins,
        purchased_products: user.purchased_products
      }
    }
  });
});

/**
 * @desc    Authenticate with Firebase
 * @route   POST /api/v1/auth/firebase
 * @access  Public
 */
exports.firebase_auth = asyncHandler(async (req, res) => {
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
    // Verify the Firebase token
    const firebaseAuthService = require('../../../utils/firebaseAuthService');
    const firebase_user_info = await firebaseAuthService.verify_firebase_token(idToken);
    
    // Check if user already exists with this Firebase UID
    let user = await User.findOne({ firebase_uid: firebase_user_info.firebase_uid });
    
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
        message: 'Firebase authentication successful',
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
            hilop_coins: user.hilop_coins,
            purchased_products: user.purchased_products
          }
        }
      });
    }
    
    // Check if user exists with the same email
    user = await User.findOne({ email: firebase_user_info.email });
    
    if (user) {
      // Update existing user with Firebase UID
      user.firebase_uid = firebase_user_info.firebase_uid;
      user.auth_type = 'firebase';
      
      // If user wasn't verified before, verify them now
      if (!user.is_verified) {
        user.is_verified = true;
      }
      
      // Update profile image if user doesn't have one
      if (!user.profile_image && firebase_user_info.profile_image) {
        user.profile_image = firebase_user_info.profile_image;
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
        message: 'Firebase authentication successful. Linked with existing account.',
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
            hilop_coins: user.hilop_coins,
            purchased_products: user.purchased_products
          }
        }
      });
    }
    
    // User doesn't exist, check if we have all required information
    if (!firebase_user_info.email) {
      return res.status(400).json({
        success: false,
        message: 'Insufficient information from Firebase. Email is required.'
      });
    }
    
    // const mobile_number = new Date().getTime();

    // // Create a new user with Firebase information    
    // const new_user = await User.create({
    //   name: firebase_user_info.name || 'User',
    //   email: firebase_user_info.email,
    //   mobile_number: mobile_number.toString().slice(-10),

    //   firebase_uid: firebase_user_info.firebase_uid,
    //   auth_type: 'firebase',
    //   is_verified: firebase_user_info.email_verified,
    //   profile_image: firebase_user_info.profile_image || null
    // });
    
    // Update FCM token if provided
    // if (fcm_token) {
    //   new_user.fcm_token = fcm_token;
    //   await new_user.save();
    // }
    
    // Generate token
    // const token = new_user.getSignedJwtToken();
    
    // Return response with token and flag indicating profile completion needed
    return res.status(201).json({
      success: true,
      message: 'Firebase authentication successful. Account creation needed.',
      registration_needed: true,
      data: { 
        user: {
          id: firebase_user_info.firebase_uid,
          name: firebase_user_info.name || 'User',
          email: firebase_user_info.email,
          mobile_number: firebase_user_info.mobile_number,
          is_verified: firebase_user_info.email_verified,
          auth_type: 'firebase',
          profile_image: firebase_user_info.profile_image || null
        }
      }
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: `Firebase authentication failed: ${error.message}`
    });
  }
});

/**
 * @desc    Checkout Login - Unified login/register for checkout flow
 * @route   POST /api/v1/auth/checkout-login
 * @access  Public
 */
exports.checkout_login = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { name, email, phone, fcm_token } = req.body;

  // Format phone number - remove '+' if present
  const formatted_phone = phone.startsWith('+') 
    ? phone.substring(1) 
    : phone;

  // Check if user already exists with this email or phone
  const existing_user = await User.findOne({
    $or: [{ email }, { mobile_number: formatted_phone }]
  });

  let user;
  let is_new_user = false;
  
  if (existing_user) {
    // User exists - use existing user
    user = existing_user;
    
    // Update FCM token if provided
    if (fcm_token) {
      user.fcm_token = fcm_token;
      await user.save();
    }
  } else {
    // User doesn't exist - create new user
    is_new_user = true;
    
    // Generate unique referral code for this user
    const user_referral_code = await generate_unique_referral_code();
    
    // Create new user
    user = await User.create({
      name,
      email,
      mobile_number: formatted_phone,
      auth_type: 'local',
      referral_code: user_referral_code,
      fcm_token: fcm_token || null
    });
  }

  // Send OTP using Twilio Verify
  const sms_response = await smsService.sendOTP(formatted_phone);

  // Return response
  res.status(200).json({
    success: true,
    message: is_new_user 
      ? 'User registered successfully. Please verify your mobile number with the OTP sent.'
      : 'OTP sent for login verification.',
    otp_sent: sms_response.success,
    is_new_user,
    data: {
      user_id: user._id
    }
  });
});

/**
 * @desc    Phone Auth Step 1 - Send OTP to phone number
 * @route   POST /api/v1/auth/phone-auth-send-otp
 * @access  Public
 */
exports.phone_auth_send_otp = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { phone } = req.body;

  // Format phone number - remove '+' if present
  const formatted_phone = phone.startsWith('+') 
    ? phone.substring(1) 
    : phone;

  // Check if user exists with this phone number
  const existing_user = await User.findOne({ mobile_number: formatted_phone });
  
  // Send OTP using Twilio Verify
  const sms_response = await smsService.sendOTP(formatted_phone);

  if (!sms_response.success) {
    return res.status(400).json({
      success: false,
      message: 'Failed to send OTP. Please try again.'
    });
  }

  // Return response indicating if user exists or not
  res.status(200).json({
    success: true,
    message: 'OTP sent successfully',
    otp_sent: true,
    is_existing_user: !!existing_user,
    data: {
      phone: formatted_phone,
      user_id: existing_user ? existing_user._id : null
    }
  });
});

/**
 * @desc    Phone Auth Step 2 - Verify OTP only
 * @route   POST /api/v1/auth/phone-auth-verify
 * @access  Public
 */
exports.phone_auth_verify = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { phone, otp, fcm_token } = req.body;

  // Format phone number - remove '+' if present
  const formatted_phone = phone.startsWith('+') 
    ? phone.substring(1) 
    : phone;

  // Verify OTP first
  let verification_result;
  
  // Test user bypass - accept test OTP for test phone number
  if (formatted_phone === '919934567890' && otp === '123456') {
    verification_result = { success: true, message: 'Test user - OTP verified' };
  } else {
    // Verify SMS OTP
    verification_result = await smsService.verifyOTP(formatted_phone, otp);
  }
  
  if (!verification_result.success) {
    return res.status(400).json({
      success: false,
      message: verification_result.message
    });
  }

  // Check if user exists with this phone number
  let user = await User.findOne({ mobile_number: formatted_phone });
  let is_new_user = false;
  
  if (user) {
    // Check if account was previously deleted
    if (user.is_deleted) {
      // Prevent login for deleted accounts
      return res.status(403).json({
        success: false,
        message: 'Your account has been deleted. Please contact support for assistance.'
      });
    }
    
    // Existing user - complete login
    
    // Update FCM token if provided and ensure user is verified
    if (fcm_token || !user.is_verified || !user.referral_code) {
      if (fcm_token) {
        user.fcm_token = fcm_token;
      }
      
      // Set user as verified if not already
      if (!user.is_verified) {
        user.is_verified = true;
      }
      
      // Generate referral code if user doesn't have one
      if (!user.referral_code) {
        user.referral_code = await generate_unique_referral_code();
      }
      
      await user.save();
    }
    
    // Generate JWT token for existing user
    const token = user.getSignedJwtToken();
    
    // Return response with token for existing user
    return res.status(200).json({
      success: true,
      message: 'Login successful',
      is_new_user: false,
      token,
      data: {
        user: {
          id: user._id,
          name: user.name,
          profile_image: user.profile_image,
          email: user.email,
          mobile_number: user.mobile_number,
          is_verified: user.is_verified,
          is_admin: user.is_admin,
          hilop_coins: user.hilop_coins,
          purchased_products: user.purchased_products
        }
      }
    });
    
  } else {
    // New user - OTP verified, but need profile completion
    is_new_user = true;
    
    // Return response indicating profile completion needed
    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully. Please complete your profile.',
      is_new_user: true,
      profile_completion_required: true,
      data: {
        phone: formatted_phone,
        fcm_token: fcm_token || null
      }
    });
  }
});

/**
 * @desc    Phone Auth Step 3 - Complete profile for new users
 * @route   POST /api/v1/auth/phone-auth-complete-profile
 * @access  Public
 */
exports.phone_auth_complete_profile = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { phone, name, email, fcm_token } = req.body;

  // Format phone number - remove '+' if present
  const formatted_phone = phone.startsWith('+') 
    ? phone.substring(1) 
    : phone;

  // Check if user already exists (should not happen in normal flow)
  const existing_user = await User.findOne({ mobile_number: formatted_phone });
  if (existing_user) {
    // If the user account was previously deleted, reactivate it
    if (existing_user.is_deleted) {
      existing_user.is_deleted = false;
      existing_user.name = name;
      existing_user.email = email;
      if (fcm_token) {
        existing_user.fcm_token = fcm_token;
      }
      await existing_user.save();
      
      // Generate JWT token for reactivated user
      const token = existing_user.getSignedJwtToken();
      
      return res.status(200).json({
        success: true,
        message: 'Account reactivated successfully',
        is_new_user: false,
        token,
        data: {
          user: {
            id: existing_user._id,
            name: existing_user.name,
            profile_image: existing_user.profile_image,
            email: existing_user.email,
            mobile_number: existing_user.mobile_number,
            is_verified: existing_user.is_verified,
            is_admin: existing_user.is_admin,
            hilop_coins: existing_user.hilop_coins,
            purchased_products: existing_user.purchased_products
          }
        }
      });
    } else {
      return res.status(400).json({
        success: false,
        message: 'User already exists. Please use login instead.'
      });
    }
  }

  // Check if email is already used by another user
  const email_exists = await User.findOne({ email });
  if (email_exists) {
    return res.status(400).json({
      success: false,
      message: 'Email is already registered with another account'
    });
  }

  // Generate unique referral code for new user
  const user_referral_code = await generate_unique_referral_code();

  // Create new user
  const user = await User.create({
    name,
    email,
    mobile_number: formatted_phone,
    auth_type: 'local',
    is_verified: true, // Already verified via OTP
    referral_code: user_referral_code,
    fcm_token: fcm_token || null
  });

  // Generate JWT token
  const token = user.getSignedJwtToken();

  // Return response with token
  res.status(201).json({
    success: true,
    message: 'Registration completed successfully',
    is_new_user: true,
    token,
    data: {
      user: {
        id: user._id,
        name: user.name,
        profile_image: user.profile_image,
        email: user.email,
        mobile_number: user.mobile_number,
        is_verified: user.is_verified,
        is_admin: user.is_admin,
        hilop_coins: user.hilop_coins,
        purchased_products: user.purchased_products
      }
    }
  });
});
