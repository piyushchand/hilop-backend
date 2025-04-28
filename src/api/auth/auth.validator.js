/**
 * Auth Validators
 * Validation rules for authentication endpoints
 */
const { body } = require('express-validator');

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
    .notEmpty().withMessage('Mobile number is required'),
  
  body('birthdate')
    .notEmpty().withMessage('Birthdate is required')
    .isISO8601().withMessage('Please provide a valid date in ISO format (YYYY-MM-DD)')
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
    .isNumeric().withMessage('OTP must contain only numbers')
];

/**
 * Validation rules for login
 */
const login_validation = [
  body('mobile_number')
    .notEmpty().withMessage('Mobile number is required')
];

module.exports = {
  register_validation,
  otp_validation,
  login_validation
};
