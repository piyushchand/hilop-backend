/**
 * Webhook Controller
 * Handles Razorpay webhook events
 */

const asyncHandler = require('../../../middleware/async');
const { verify_webhook_signature } = require('../../../utils/paymentVerification');
const { update_payment_status } = require('../../../utils/paymentUtils');
const Payment = require('./payment.model');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Process Razorpay webhooks
 * @route   POST /api/v1/payment/webhook
 * @access  Public (but secured by signature verification)
 */
exports.process_webhook = asyncHandler(async (req, res, next) => {
  const webhook_signature = req.headers['x-razorpay-signature'];
  
  if (!webhook_signature) {
    return next(new ErrorResponse('Webhook signature is missing', 400));
  }
  
  // Get raw body (this requires appropriate middleware setup)
  const raw_body = req.rawBody;
  
  // Verify webhook signature
  const is_valid = verify_webhook_signature(raw_body, webhook_signature);
  
  if (!is_valid) {
    return next(new ErrorResponse('Invalid webhook signature', 400));
  }
  
  // Parse webhook event
  const event = req.body;
  const event_id = event.id;
  const event_type = event.event;
  
  console.log(`Processing webhook: ${event_id}, Type: ${event_type}`);
  
  try {
    // Handle different event types
    switch (event_type) {
      case 'payment.authorized':
        await handle_payment_authorized(event.payload.payment.entity);
        break;
      
      case 'payment.captured':
        await handle_payment_captured(event.payload.payment.entity);
        break;
      
      case 'payment.failed':
        await handle_payment_failed(event.payload.payment.entity);
        break;
      
      case 'refund.created':
        await handle_refund_created(event.payload.refund.entity);
        break;
      
      default:
        console.log(`Unhandled webhook event type: ${event_type}`);
    }
    
    // Acknowledge receipt of webhook
    res.status(200).json({ received: true });
  } catch (error) {
    console.error(`Error processing webhook ${event_id}:`, error);
    // Still return 200 to acknowledge receipt (we'll handle errors internally)
    res.status(200).json({ received: true });
  }
});

/**
 * Handle payment.authorized event
 * @param {Object} payment - Payment entity from Razorpay
 */
const handle_payment_authorized = async (payment) => {
  const { id: payment_id, order_id, amount } = payment;
  
  // Find the payment in our database
  const payment_record = await Payment.findOne({ order_id });
  
  if (!payment_record) {
    console.error(`Payment record not found for order_id: ${order_id}`);
    return;
  }
  
  // Update payment record
  payment_record.payment_id = payment_id;
  payment_record.status = 'authorized';
  payment_record.payment_response = payment;
  
  await payment_record.save();
  
  console.log(`Payment ${payment_id} authorized for order ${order_id}`);
};

/**
 * Handle payment.captured event
 * @param {Object} payment - Payment entity from Razorpay
 */
const handle_payment_captured = async (payment) => {
  const { id: payment_id, order_id, amount, method } = payment;
  
  try {
    // Find the payment in our database
    const payment_record = await Payment.findOne({ order_id });
    
    if (!payment_record) {
      console.error(`Payment record not found for order_id: ${order_id}`);
      return;
    }
    
    // Check if payment is already processed
    if (payment_record.status === 'captured') {
      console.log(`Payment ${payment_id} already processed`);
      return;
    }
    
    // Update payment status using utility
    await update_payment_status(payment_id, 'captured', {
      method: method || 'other',
      payment_response: payment
    });
    
    console.log(`Payment ${payment_id} captured for order ${order_id}`);
  } catch (error) {
    console.error(`Error processing captured payment ${payment_id}:`, error);
  }
};

/**
 * Handle payment.failed event
 * @param {Object} payment - Payment entity from Razorpay
 */
const handle_payment_failed = async (payment) => {
  const { id: payment_id, order_id, error_code, error_description } = payment;
  
  try {
    // Update payment status using utility
    await update_payment_status(payment_id, 'failed', {
      payment_response: {
        ...payment,
        error_details: {
          code: error_code,
          description: error_description
        }
      }
    });
    
    console.log(`Payment ${payment_id} failed for order ${order_id}: ${error_description}`);
  } catch (error) {
    console.error(`Error processing failed payment ${payment_id}:`, error);
  }
};

/**
 * Handle refund.created event
 * @param {Object} refund - Refund entity from Razorpay
 */
const handle_refund_created = async (refund) => {
  const { payment_id, id: refund_id, amount } = refund;
  
  try {
    // Update payment status using utility
    await update_payment_status(payment_id, 'refunded', {
      payment_response: {
        refund: refund
      }
    });
    
    console.log(`Refund ${refund_id} processed for payment ${payment_id}`);
  } catch (error) {
    console.error(`Error processing refund ${refund_id}:`, error);
  }
};

// Note: process_successful_payment is now handled by paymentUtils
