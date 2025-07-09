/**
 * Webhook Controller
 * Handles incoming webhooks from third-party services
 */
const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const Order = require('../order/order.model');
const WebhookLog = require('./webhook.model');
const async_handler = require('../../../middleware/async');

/**
 * @desc    Handle Delhivery webhook for delivery status updates
 * @route   POST /api/v1/webhook/delhivery
 * @access  Public
 */
exports.handle_delhivery_webhook = async_handler(async (req, res) => {
  // Initialize webhook log variable outside try block for access in catch block
  let webhook_log;
  return res.status(200).json({
    success: true,
    message: 'Webhook received successfully'
  });
  try {
    // Log the incoming webhook data
    console.log('Received Delhivery webhook:', JSON.stringify(req.body));
    
    // Store webhook in database for tracking
    const webhook_log = new WebhookLog({
      source: 'delhivery',
      event_type: 'status_update',
      payload: req.body,
      waybill: req.body.waybill,
      order_reference: req.body.reference_id,
      status_code: req.body.status_code,
      status: req.body.status,
      headers: req.headers,
      ip_address: req.ip
    });
    
    // Extract data from webhook payload
    const { 
      waybill, 
      status_code, 
      status, 
      status_datetime, 
      location,
      expected_delivery_date,
      reference_id, // This should be our order_id or order_number
      additional_fields = {}
    } = req.body;
    
    // Validate required fields
    if (!waybill || !status_code) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: waybill and status_code are required'
      });
    }
    
    // Find the order by waybill number
    const order = await Order.findOne({ 'shipping.waybill': waybill });
    
    // If no order found with this waybill
    if (!order) {
      console.error(`No order found with waybill: ${waybill}`);
      return res.status(404).json({
        success: false,
        message: 'No order found with the provided waybill'
      });
    }
    
    // Update shipping status information
    order.shipping.status = status || order.shipping.status;
    order.shipping.status_code = status_code;
    order.shipping.status_details = additional_fields.status_description || status || '';
    order.shipping.status_date = status_datetime ? new Date(status_datetime) : new Date();
    
    // If location is provided, update last_location
    if (location) {
      order.shipping.last_location = location;
    }
    
    // Update estimated delivery date if provided
    if (expected_delivery_date) {
      order.estimated_delivery_date = new Date(expected_delivery_date);
    }
    
    // Update order status based on shipping status code
    switch (status_code) {
      case 'DEL': // Delivered
        order.status = 'delivered';
        break;
      case 'OFD': // Out for delivery
      case 'DPC': // Dispatched
      case 'INT': // In transit
        order.status = 'shipped';
        break;
      case 'RTO': // Return to origin
      case 'RTD': // Returned to delivery
      case 'CAN': // Cancelled
        order.status = 'cancelled';
        order.cancelled_at = new Date();
        order.cancelled_reason = 'Cancelled by delivery partner';
        break;
      // Add more status mappings as needed
    }
    
    // Save the updated order
    await order.save();
    
    // Mark webhook as processed
    webhook_log.processed = true;
    await webhook_log.save();
    
    // Send success response
    res.status(200).json({
      success: true,
      message: 'Webhook processed successfully',
      order_number: order.order_number,
      status: order.status
    });
  } catch (error) {
    console.error('Error processing Delhivery webhook:', error);
    
    // Log the error in webhook log if it exists
    if (webhook_log) {
      webhook_log.processing_errors.push({
        message: error.message,
        timestamp: new Date()
      });
      await webhook_log.save();
    }
    
    res.status(500).json({
      success: false,
      message: 'Error processing webhook',
      error: error.message
    });
  }
});

/**
 * @desc    Verify Delhivery webhook signature
 * @param   {Object} req - Express request object
 * @returns {Boolean} - Whether the signature is valid
 */
const verify_delhivery_signature = (req) => {
  // In a real implementation, we would verify the signature from Delhivery
  // This is a placeholder for future implementation
  
  // Example verification logic:
  // const signature = req.headers['x-delhivery-signature'];
  // const secret = process.env.DELHIVERY_WEBHOOK_SECRET;
  // const payload = JSON.stringify(req.body);
  // const expectedSignature = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  // return signature === expectedSignature;
  
  // For now, return true to accept all webhooks
  return true;
};
