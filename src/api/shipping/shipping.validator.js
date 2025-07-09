/**
 * Shipping Validator
 * Validation rules for shipping related requests
 */
const { body } = require('express-validator');

// Validation for pickup request
exports.create_pickup_validation = [
  body('order_ids')
    .isArray({ min: 1 })
    .withMessage('At least one order ID is required'),
  
  body('order_ids.*')
    .isMongoId()
    .withMessage('Invalid order ID format'),
  
  body('pickup_date')
    .optional()
    .isDate()
    .withMessage('Pickup date must be a valid date')
    .custom(value => {
      const pickup_date = new Date(value);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (pickup_date < today) {
        throw new Error('Pickup date cannot be in the past');
      }
      return true;
    }),
  
  body('pickup_time')
    .optional()
    .isString()
    .withMessage('Pickup time must be a string')
    .matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]-([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
    .withMessage('Pickup time must be in format HH:MM-HH:MM (e.g., 14:00-18:00)')
];
