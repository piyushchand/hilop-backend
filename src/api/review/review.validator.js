/**
 * Review Validators
 * Validation rules for review operations
 */
const { body, query } = require('express-validator');

/**
 * Validation rules for creating a review
 */
const create_review_validation = [
  body('product')
    .notEmpty().withMessage('Product ID is required')
    .isMongoId().withMessage('Invalid product ID format'),
    
  body('rating')
    .notEmpty().withMessage('Rating is required')
    .isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    
  body('description')
    .notEmpty().withMessage('Review description is required')
    .isString().withMessage('Description must be a string')
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters')
    .trim()
];

/**
 * Validation rules for pagination parameters
 */
const pagination_validation = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    
  query('product')
    .optional()
    .isMongoId().withMessage('Invalid product ID format')
];

const product_filter_validation = [
  query('product')
    .optional()
    .isMongoId().withMessage('Invalid product ID format')
];

module.exports = {
  create_review_validation,
  product_filter_validation,
  pagination_validation
};
