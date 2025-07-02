/**
 * Order Validators
 * Validation rules for order endpoints
 */
const { body } = require('express-validator');

/**
 * Validation rules for creating an order
 */
const create_order_validation = [
  body('shipping_address_id')
    .notEmpty().withMessage('Shipping address ID is required')
    .isMongoId().withMessage('Invalid shipping address ID format'),
  
  body('notes')
    .optional()
    .isLength({ max: 500 }).withMessage('Notes cannot be more than 500 characters')
    .trim()
];

/**
 * Validation rules for cancelling an order
 */
const cancel_order_validation = [
  body('reason')
    .optional()
    .isLength({ max: 200 }).withMessage('Reason cannot be more than 200 characters')
    .trim()
];

/**
 * Validation rules for updating order status (admin only)
 */
const update_order_status_validation = [
  body('status')
    .optional()
    .isIn(['pending', 'processing', 'shipped', 'delivered', 'cancelled'])
    .withMessage('Invalid status'),
  
  body('tracking_number')
    .optional()
    .trim(),
  
  body('estimated_delivery_date')
    .optional()
    .isISO8601().withMessage('Estimated delivery date must be a valid date'),
  
  body('admin_notes')
    .optional()
    .isLength({ max: 500 }).withMessage('Admin notes cannot be more than 500 characters')
    .trim()
];

module.exports = {
  create_order_validation,
  cancel_order_validation,
  update_order_status_validation
};
