/**
 * Payment Routes
 * Defines API endpoints for payment operations
 */

const express = require('express');
const { 
  create_order, 
  verify_payment, 
  get_payment_history,
  get_payment_details,
  process_refund
} = require('./payment.controller');
const { process_webhook } = require('./webhook.controller');
const { protect, authorize } = require('../../../middleware/auth');
const { body, validationResult } = require('express-validator');

// Simple validation middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

const router = express.Router();

// Webhook route - public but secured by signature verification
router.post('/webhook', process_webhook);

// All other payment routes require authentication
router.use(protect);

// Payment endpoints
router.post('/create-order', create_order);
router.post('/verify', verify_payment);
router.get('/history', get_payment_history);
router.get('/:id', get_payment_details);

// Admin-only refund endpoint
router.post('/refund', 
  authorize('admin'),
  [
    body('payment_id')
      .notEmpty()
      .withMessage('Payment ID is required')
      .isMongoId()
      .withMessage('Invalid payment ID format'),
    body('reason')
      .notEmpty()
      .withMessage('Refund reason is required')
      .isLength({ min: 10, max: 500 })
      .withMessage('Reason must be between 10 and 500 characters')
      .trim()
  ],
  validate,
  process_refund
);

module.exports = router;
