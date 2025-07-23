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
  
  body('estimated_delivery_date')
    .optional()
    .isISO8601().withMessage('Estimated delivery date must be a valid date'),
  
  body('admin_notes')
    .optional()
    .isLength({ max: 500 }).withMessage('Admin notes cannot be more than 500 characters')
    .trim()
];

/**
 * Validation rules for admin edit order (admin only)
 */
const admin_edit_order_validation = [
  // Order status
  body('status')
    .optional()
    .isIn(['pending', 'processing', 'shipped', 'delivered', 'cancelled'])
    .withMessage('Invalid status'),
  
  // Payment information
  body('payment.method')
    .optional()
    .isIn(['razorpay', 'cod'])
    .withMessage('Invalid payment method'),
  
  body('payment.status')
    .optional()
    .isIn(['pending', 'completed', 'failed', 'refunded'])
    .withMessage('Invalid payment status'),
  
  // Shipping address fields
  body('shipping_address.name')
    .optional()
    .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters')
    .trim(),
  
  body('shipping_address.phone_number')
    .optional()
    .isMobilePhone('any').withMessage('Invalid phone number format'),
  
  body('shipping_address.address')
    .optional()
    .isLength({ min: 10, max: 200 }).withMessage('Address must be between 10 and 200 characters')
    .trim(),
  
  body('shipping_address.landmark')
    .optional()
    .isLength({ max: 100 }).withMessage('Landmark cannot be more than 100 characters')
    .trim(),
  
  body('shipping_address.city')
    .optional()
    .isLength({ min: 2, max: 50 }).withMessage('City must be between 2 and 50 characters')
    .trim(),
  
  body('shipping_address.zipcode')
    .optional()
    .isPostalCode('any').withMessage('Invalid zipcode format'),
  
  body('shipping_address.state')
    .optional()
    .isLength({ min: 2, max: 50 }).withMessage('State must be between 2 and 50 characters')
    .trim(),
  
  body('shipping_address.country')
    .optional()
    .isLength({ min: 2, max: 50 }).withMessage('Country must be between 2 and 50 characters')
    .trim(),
  
  // Delivery information
  body('estimated_delivery_date')
    .optional()
    .isISO8601().withMessage('Estimated delivery date must be a valid date'),
  
  // Financial fields
  body('subtotal')
    .optional()
    .isFloat({ min: 0 }).withMessage('Subtotal must be a positive number'),
  
  body('shipping_fee')
    .optional()
    .isFloat({ min: 0 }).withMessage('Shipping fee must be a positive number'),
  
  body('tax')
    .optional()
    .isFloat({ min: 0 }).withMessage('Tax must be a positive number'),
  
  body('hilop_coins_used')
    .optional()
    .isInt({ min: 0 }).withMessage('Hilop coins used must be a positive integer'),
  
  body('hilop_coins_discount')
    .optional()
    .isFloat({ min: 0 }).withMessage('Hilop coins discount must be a positive number'),
  
  body('plan_discount')
    .optional()
    .isFloat({ min: 0 }).withMessage('Plan discount must be a positive number'),
  
  body('total')
    .optional()
    .isFloat({ min: 0 }).withMessage('Total must be a positive number'),
  
  // Shipping status (Delhivery)
  body('shipping.status')
    .optional()
    .isIn(['pending', 'delivered'])
    .withMessage('Shipping status can only be set to pending or delivered'),
  
  // Refund status
  body('refund_status')
    .optional()
    .isIn(['not_applicable', 'pending', 'completed', 'failed'])
    .withMessage('Invalid refund status'),
  
  // Shipment dimensions and weight
  body('shipment_details.weight')
    .optional()
    .isFloat({ min: 0 }).withMessage('Weight must be a positive number'),
  
  body('shipment_details.length')
    .optional()
    .isFloat({ min: 0 }).withMessage('Length must be a positive number'),
  
  body('shipment_details.width')
    .optional()
    .isFloat({ min: 0 }).withMessage('Width must be a positive number'),
  
  body('shipment_details.height')
    .optional()
    .isFloat({ min: 0 }).withMessage('Height must be a positive number')
];

module.exports = {
  create_order_validation,
  cancel_order_validation,
  update_order_status_validation,
  admin_edit_order_validation
};
