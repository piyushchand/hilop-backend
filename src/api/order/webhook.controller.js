/**
 * Delhivery Webhook Controller
 * Handles incoming webhook events from Delhivery for order status updates
 */
const mongoose = require('mongoose');
const asyncHandler = require('../../../middleware/async');
const Order = require('./order.model');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Process Delhivery webhook events
 * @route   POST /api/v1/orders/webhook
 * @access  Public (secured by webhook verification)
 */
exports.process_webhook = asyncHandler(async (req, res) => {
  // Log the incoming webhook payload
  console.log('Received Delhivery webhook payload:', JSON.stringify(req.body));

  // Extract data from webhook payload
  const { waybill, status, status_code, status_description } = req.body;

  // Validate required fields
  if (!waybill) {
    return res.status(400).json({
      success: false,
      message: 'Missing required field: waybill'
    });
  }

  // Find order with matching waybill
  const order = await Order.findOne({ 'shipping.waybill': waybill });

  if (!order) {
    return res.status(404).json({
      success: false,
      message: `No order found with waybill: ${waybill}`
    });
  }

  // Update order shipping information
  order.shipping.status = status || order.shipping.status;
  order.shipping.status_code = status_code || order.shipping.status_code;
  order.shipping.status_details = status_description || order.shipping.status_details;
  order.shipping.status_date = new Date();

  // Update order status based on shipping status code
  if (status_code === 'DL') {
    // Delivered
    order.status = 'delivered';
  } else if (status_code === 'OFD') {
    // Out for delivery
    order.status = 'shipped';
  } else if (['PKD', 'DPC', 'INT'].includes(status_code)) {
    // Picked, Dispatched, In Transit
    order.status = 'processing';
  } else if (['CAN', 'RTO', 'RTD'].includes(status_code)) {
    // Cancelled, Return to Origin, Returned
    order.status = 'cancelled';
    order.cancelled_reason = 'Cancelled by shipping provider';
    
    // If payment was completed, set refund status to pending
    if (order.payment && order.payment.status === 'completed') {
      order.refund_status = 'pending';
    }
  }

  // Save the updated order
  await order.save();

  console.log(`Order ${order.order_number} status updated to ${order.status} based on Delhivery webhook`);

  // Acknowledge receipt of webhook
  return res.status(200).json({
    success: true,
    message: 'Webhook processed successfully'
  });
});
