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
  body('Shipment').notEmpty().withMessage('Shipment data is required'),
  body('Shipment.AWB').notEmpty().withMessage('Waybill (AWB) is required'),
  body('Shipment.Status').notEmpty().withMessage('Status information is required'),
  body('Shipment.Status.Status').notEmpty().withMessage('Status is required'),
  body('Shipment.Status.StatusType').notEmpty().withMessage('Status type is required')
];

/**
 * @route   POST /api/v1/webhook/delhivery
 * @desc    Handle Delhivery webhook for delivery status updates
 * @access  Public
 */
router.post('/delhivery', verify_delhivery_webhook, validate_delhivery_webhook, handle_delhivery_webhook);

module.exports = router;
