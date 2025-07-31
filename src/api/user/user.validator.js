/**
 * User Validators
 * Validation rules for user operations
 */
const { body, query, param } = require('express-validator');

/**
 * Validation rules for updating a user profile
 */
const update_user_validation = [
  body('name')
    .optional()
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  
  body('email')
    .optional()
    .isEmail().withMessage('Please provide a valid email'),
  
  body('mobile_number')
    .optional()
    .notEmpty().withMessage('Please provide a mobile number'),
  
  body('birthdate')
    .optional()
    .custom(value => {
      // Check if the date is in DD-MM-YYYY format
      const regex = /^(0[1-9]|[12][0-9]|3[01])-(0[1-9]|1[0-2])-\d{4}$/;
      if (!regex.test(value)) {
        throw new Error('Birthdate must be in DD-MM-YYYY format');
      }
      return true;
    }),
  
  body('gender')
    .optional()
    .isIn(['male', 'female', 'other', 'prefer_not_to_say']).withMessage('Gender must be one of: male, female, other, prefer_not_to_say'),
    
  body('profile_image')
    .optional()
    .isURL().withMessage('Profile image must be a valid URL')
];

/**
 * Validation rules for admin creating a new user
 */
const create_user_validation = [
  body('name')
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  
  body('email')
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email'),
  
  body('mobile_number')
    .notEmpty().withMessage('Mobile number is required')
    .trim(),
  
  body('birthdate')
    .optional()
    .custom(value => {
      // Check if the date is in DD-MM-YYYY format
      const regex = /^(0[1-9]|[12][0-9]|3[01])-(0[1-9]|1[0-2])-\d{4}$/;
      if (!regex.test(value)) {
        throw new Error('Birthdate must be in DD-MM-YYYY format');
      }
      return true;
    }),
  
  body('gender')
    .optional()
    .isIn(['male', 'female', 'other', 'prefer_not_to_say']).withMessage('Gender must be one of: male, female, other, prefer_not_to_say'),
  
  body('profile_image')
    .optional()
    .isURL().withMessage('Profile image must be a valid URL'),
    
  body('is_admin')
    .optional()
    .isBoolean().withMessage('is_admin must be a boolean'),
  
  body('is_verified')
    .optional()
    .isBoolean().withMessage('is_verified must be a boolean')
];

/**
 * Validation rules for admin updating a user
 */
const admin_update_user_validation = [
  ...update_user_validation,
  
  body('is_admin')
    .optional()
    .isBoolean().withMessage('is_admin must be a boolean'),
  
  body('is_verified')
    .optional()
    .isBoolean().withMessage('is_verified must be a boolean'),
  
  body('hilop_coins')
    .optional()
    .isInt({ min: 0 }).withMessage('Hilop coins must be a non-negative integer'),
    
  param('id')
    .isMongoId().withMessage('Invalid user ID format')
];

/**
 * Validation rules for user list pagination and filtering
 */
const user_list_validation = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    
  query('is_admin')
    .optional()
    .isIn(['true', 'false']).withMessage('is_admin must be either true or false'),
    
  query('is_verified')
    .optional()
    .isIn(['true', 'false']).withMessage('is_verified must be either true or false')
];

module.exports = {
  update_user_validation,
  create_user_validation,
  admin_update_user_validation,
  user_list_validation
};
