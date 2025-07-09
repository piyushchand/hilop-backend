/**
 * Webhook Routes
 * Defines routes for handling webhooks from third-party services
 */
const express = require('express');
const router = express.Router();
const { handle_delhivery_webhook } = require('./webhook.controller');
const { body } = require('express-validator');
const { verify_delhivery_webhook } = require('../../../middleware/webhook_auth');

// Middleware for webhook validation
const validate_delhivery_webhook = [
  body('waybill').notEmpty().withMessage('Waybill is required'),
  body('status_code').notEmpty().withMessage('Status code is required')
];

/**
 * @route   POST /api/v1/webhook/delhivery
 * @desc    Handle Delhivery webhook for delivery status updates
 * @access  Public
 */
router.post('/delhivery', verify_delhivery_webhook, validate_delhivery_webhook, handle_delhivery_webhook);

module.exports = router;
