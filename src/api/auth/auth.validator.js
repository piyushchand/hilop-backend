/**
 * Auth Validators
 * Validation rules for authentication endpoints
 */
const { body } = require('express-validator');

/**
 * Validation rules for checkout login
 */
const checkout_login_validation = [
  body('name')
    .notEmpty().withMessage('Name is required')
    .isLength({ max: 50 }).withMessage('Name cannot be more than 50 characters')
    .trim(),
  
  body('email')
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),
  
  body('phone')
    .notEmpty().withMessage('Phone number is required')
    .trim(),
    
  body('fcm_token')
    .optional()
    .isString().withMessage('FCM token must be a string')
];

/**
 * Validation rules for user registration
 */
const register_validation = [
  body('name')
    .notEmpty().withMessage('Name is required')
    .isLength({ max: 50 }).withMessage('Name cannot be more than 50 characters')
    .trim(),
  
  body('email')
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail(),
  
  body('mobile_number')
    .notEmpty().withMessage('Mobile number is required')
];

/**
 * Validation rules for OTP verification
 */
const otp_validation = [
  body('user_id')
    .notEmpty().withMessage('User ID is required')
    .isMongoId().withMessage('Please provide a valid user ID'),
  
  body('otp')
    .notEmpty().withMessage('OTP is required')
    .isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits')
    .isNumeric().withMessage('OTP must contain only numbers'),
    
  body('is_email_otp')
    .optional()
    .isBoolean().withMessage('is_email_otp must be a boolean value')
];

/**
 * Validation rules for login
 */
const login_validation = [
  body('mobile_number')
    .optional()
    .custom((value, { req }) => {
      // Either mobile_number or email must be provided
      if (!value && !req.body.email) {
        throw new Error('Either mobile number or email is required');
      }
      return true;
    }),
  
  body('email')
    .optional()
    .isEmail().withMessage('Please provide a valid email address'),
  
  body('is_admin')
    .optional()
    .isBoolean().withMessage('is_admin must be a boolean value')
];

/**
 * Validation rules for Firebase authentication
 */
const firebase_auth_validation = [
  body('idToken')
    .notEmpty().withMessage('Firebase ID token is required'),
  
  body('fcm_token')
    .optional()
    .isString().withMessage('FCM token must be a string')
];

/**
 * Validation rules for phone auth send OTP
 */
const phone_auth_send_otp_validation = [
  body('phone')
    .notEmpty().withMessage('Phone number is required')
    .isLength({ min: 10, max: 15 }).withMessage('Phone number must be between 10 and 15 digits')
    .matches(/^[+]?[0-9]+$/).withMessage('Phone number can only contain digits and optional + prefix')
];

/**
 * Validation rules for phone auth verify OTP
 */
const phone_auth_verify_validation = [
  body('phone')
    .notEmpty().withMessage('Phone number is required')
    .isLength({ min: 10, max: 15 }).withMessage('Phone number must be between 10 and 15 digits')
    .matches(/^[+]?[0-9]+$/).withMessage('Phone number can only contain digits and optional + prefix'),
    
  body('otp')
    .notEmpty().withMessage('OTP is required')
    .isLength({ min: 4, max: 6 }).withMessage('OTP must be 4-6 digits'),
    
  body('fcm_token')
    .optional()
    .isString().withMessage('FCM token must be a string')
];

/**
 * Validation rules for phone auth complete profile
 */
const phone_auth_complete_profile_validation = [
  body('phone')
    .notEmpty().withMessage('Phone number is required')
    .isLength({ min: 10, max: 15 }).withMessage('Phone number must be between 10 and 15 digits')
    .matches(/^[+]?[0-9]+$/).withMessage('Phone number can only contain digits and optional + prefix'),
    
  body('name')
    .notEmpty().withMessage('Name is required')
    .trim()
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
    
  body('email')
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email address'),
    
  body('fcm_token')
    .optional()
    .isString().withMessage('FCM token must be a string')
];

module.exports = {
  register_validation,
  otp_validation,
  login_validation,
  firebase_auth_validation,
  checkout_login_validation,
  phone_auth_send_otp_validation,
  phone_auth_verify_validation,
  phone_auth_complete_profile_validation
};
