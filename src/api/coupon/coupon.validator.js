/**
 * Coupon Validators
 * Validation rules for coupon endpoints
 */
const { body } = require('express-validator');

/**
 * Validation rules for creating a coupon
 */
const create_coupon_validation = [
  body('code')
    .notEmpty().withMessage('Coupon code is required')
    .isLength({ min: 3, max: 20 }).withMessage('Coupon code must be between 3 and 20 characters')
    .matches(/^[A-Za-z0-9_-]+$/).withMessage('Coupon code can only contain letters, numbers, hyphens and underscores')
    .trim(),
  
  body('description')
    .optional()
    .isLength({ max: 200 }).withMessage('Description cannot be more than 200 characters')
    .trim(),
  
  body('discount_type')
    .notEmpty().withMessage('Discount type is required')
    .isIn(['percentage', 'fixed']).withMessage('Discount type must be either percentage or fixed'),
  
  body('discount_value')
    .notEmpty().withMessage('Discount value is required')
    .isFloat({ min: 0 }).withMessage('Discount value must be a positive number'),
  
  body('min_purchase')
    .optional()
    .isFloat({ min: 0 }).withMessage('Minimum purchase must be a positive number'),
  
  body('max_discount')
    .optional()
    .isFloat({ min: 0 }).withMessage('Maximum discount must be a positive number'),
  
  body('start_date')
    .optional()
    .isISO8601().withMessage('Start date must be a valid date'),
  
  body('end_date')
    .notEmpty().withMessage('End date is required')
    .isISO8601().withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      const start_date = req.body.start_date ? new Date(req.body.start_date) : new Date();
      const end_date = new Date(value);
      if (end_date <= start_date) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  
  body('usage_limit')
    .optional()
    .isInt({ min: 1 }).withMessage('Usage limit must be a positive integer'),
  
  body('user_specific')
    .optional()
    .isBoolean().withMessage('User specific must be a boolean value'),
  
  body('eligible_users')
    .optional()
    .isArray().withMessage('Eligible users must be an array')
    .custom((value, { req }) => {
      if (req.body.user_specific && (!value || value.length === 0)) {
        throw new Error('Eligible users are required when coupon is user specific');
      }
      return true;
    }),
  
  body('eligible_users.*')
    .optional()
    .isMongoId().withMessage('Each eligible user must be a valid MongoDB ID'),
  
  body('category_specific')
    .optional()
    .isBoolean().withMessage('Category specific must be a boolean value'),
  
  body('eligible_categories')
    .optional()
    .isArray().withMessage('Eligible categories must be an array')
    .custom((value, { req }) => {
      if (req.body.category_specific && (!value || value.length === 0)) {
        throw new Error('Eligible categories are required when coupon is category specific');
      }
      return true;
    }),
  
  body('product_specific')
    .optional()
    .isBoolean().withMessage('Product specific must be a boolean value'),
  
  body('eligible_products')
    .optional()
    .isArray().withMessage('Eligible products must be an array')
    .custom((value, { req }) => {
      if (req.body.product_specific && (!value || value.length === 0)) {
        throw new Error('Eligible products are required when coupon is product specific');
      }
      return true;
    }),
  
  body('eligible_products.*')
    .optional()
    .isMongoId().withMessage('Each eligible product must be a valid MongoDB ID')
];

/**
 * Validation rules for updating a coupon
 */
const update_coupon_validation = [
  body('code')
    .optional()
    .isLength({ min: 3, max: 20 }).withMessage('Coupon code must be between 3 and 20 characters')
    .matches(/^[A-Za-z0-9_-]+$/).withMessage('Coupon code can only contain letters, numbers, hyphens and underscores')
    .trim(),
  
  body('description')
    .optional()
    .isLength({ max: 200 }).withMessage('Description cannot be more than 200 characters')
    .trim(),
  
  body('discount_type')
    .optional()
    .isIn(['percentage', 'fixed']).withMessage('Discount type must be either percentage or fixed'),
  
  body('discount_value')
    .optional()
    .isFloat({ min: 0 }).withMessage('Discount value must be a positive number'),
  
  body('min_purchase')
    .optional()
    .isFloat({ min: 0 }).withMessage('Minimum purchase must be a positive number'),
  
  body('max_discount')
    .optional()
    .isFloat({ min: 0 }).withMessage('Maximum discount must be a positive number'),
  
  body('start_date')
    .optional()
    .isISO8601().withMessage('Start date must be a valid date'),
  
  body('end_date')
    .optional()
    .isISO8601().withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      if (!value) return true;
      
      const start_date = req.body.start_date 
        ? new Date(req.body.start_date) 
        : new Date();
      const end_date = new Date(value);
      
      if (end_date <= start_date) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  
  body('usage_limit')
    .optional()
    .isInt({ min: 1 }).withMessage('Usage limit must be a positive integer'),
  
  body('is_active')
    .optional()
    .isBoolean().withMessage('Is active must be a boolean value'),
  
  body('user_specific')
    .optional()
    .isBoolean().withMessage('User specific must be a boolean value'),
  
  body('eligible_users')
    .optional()
    .isArray().withMessage('Eligible users must be an array'),
  
  body('eligible_users.*')
    .optional()
    .isMongoId().withMessage('Each eligible user must be a valid MongoDB ID'),
  
  body('category_specific')
    .optional()
    .isBoolean().withMessage('Category specific must be a boolean value'),
  
  body('eligible_categories')
    .optional()
    .isArray().withMessage('Eligible categories must be an array'),
  
  body('product_specific')
    .optional()
    .isBoolean().withMessage('Product specific must be a boolean value'),
  
  body('eligible_products')
    .optional()
    .isArray().withMessage('Eligible products must be an array'),
  
  body('eligible_products.*')
    .optional()
    .isMongoId().withMessage('Each eligible product must be a valid MongoDB ID')
];

/**
 * Validation rules for validating/applying a coupon
 */
const coupon_code_validation = [
  body('code')
    .notEmpty().withMessage('Coupon code is required')
    .trim()
];

module.exports = {
  create_coupon_validation,
  update_coupon_validation,
  coupon_code_validation
};
