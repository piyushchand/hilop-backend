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
  try {
    // Log the incoming webhook data
    console.log('Received Delhivery webhook:', JSON.stringify(req.body));
    
    // Extract data from webhook payload based on the Delhivery format
    const shipmentData = req.body.Shipment;
    
    // Validate required fields
    if (!shipmentData || !shipmentData.AWB || !shipmentData.Status) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields in webhook payload'
      });
    }
    
    const waybill = shipmentData.AWB;
    const status = shipmentData.Status.Status;
    const status_code = shipmentData.Status.StatusType;
    const status_datetime = shipmentData.Status.StatusDateTime;
    const location = shipmentData.Status.StatusLocation;
    const instructions = shipmentData.Status.Instructions;
    const reference_id = shipmentData.ReferenceNo;
    
    // Store webhook in database for tracking
    webhook_log = new WebhookLog({
      source: 'delhivery',
      event_type: 'status_update',
      payload: req.body,
      waybill: waybill,
      order_reference: reference_id,
      status_code: status_code,
      status: status,
      headers: req.headers,
      ip_address: req.ip
    });
    
    await webhook_log.save();
    
    // Find the order by waybill number
    const order = await Order.findOne({ 'shipping.waybill': waybill });
    
    // If no order found with this waybill
    if (!order) {
      console.error(`No order found with waybill: ${waybill}`);
      webhook_log.processing_errors.push({
        message: `No order found with waybill: ${waybill}`,
        timestamp: new Date()
      });
      await webhook_log.save();
      
      return res.status(200).json({
        success: false,
        message: 'No order found with the provided waybill'
      });
    }
    
    // Update shipping status information
    order.shipping.status = status || order.shipping.status;
    order.shipping.status_code = status_code;
    order.shipping.status_details = instructions || status || '';
    order.shipping.status_date = status_datetime ? new Date(status_datetime) : new Date();
    
    // If location is provided, update last_location
    if (location) {
      order.shipping.last_location = location;
    }
    
    // Map Delhivery status codes to our order status
    // StatusType codes from Delhivery:
    // UD - Upload Details
    // PP - Pickup Pending
    // PU - Picked Up
    // DL - Delivered
    // RT - Returned
    // RD - Reverse Delivered
    // OO - Out for Delivery
    // RTO - Return to Origin
    // OT - In Transit
    // CA - Cancelled
    
    switch (status_code) {
      case 'DL': // Delivered
        order.status = 'delivered';
        order.delivered_at = new Date(status_datetime) || new Date();
        break;
      case 'OO': // Out for delivery
      case 'PU': // Picked up
      case 'OT': // In transit
        order.status = 'shipped';
        break;
      case 'RT': // Returned
      case 'RD': // Reverse delivered
      case 'RTO': // Return to origin
        order.status = 'returned';
        order.returned_at = new Date(status_datetime) || new Date();
        order.return_reason = instructions || 'Returned by delivery partner';
        break;
      case 'CA': // Cancelled
        order.status = 'cancelled';
        order.cancelled_at = new Date(status_datetime) || new Date();
        order.cancelled_reason = instructions || 'Cancelled by delivery partner';
        break;
      case 'UD': // Upload details
      case 'PP': // Pickup pending
        // These are early stages, no need to update order status
        break;
      default:
        // For any other status codes, log but don't change order status
        console.log(`Unhandled Delhivery status code: ${status_code}, status: ${status}`);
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
