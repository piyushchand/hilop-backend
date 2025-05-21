/**
 * Payment Routes
 * Defines API endpoints for payment operations
 */

const express = require('express');
const { 
  create_order, 
  verify_payment, 
  get_payment_history,
  get_payment_details
} = require('./payment.controller');
const { process_webhook } = require('./webhook.controller');
const { protect } = require('../../../middleware/auth');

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

module.exports = router;
