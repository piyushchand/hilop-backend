/**
 * Payment Verification Utility
 * Enhanced verification methods for Razorpay payments
 */

const crypto = require('crypto');
const razorpayConfig = require('../config/razorpayConfig');
const Payment = require('../src/api/payment/payment.model');

/**
 * Verify Razorpay payment signature using HMAC SHA256
 * @param {Object} options - Verification options
 * @param {string} options.order_id - Razorpay Order ID
 * @param {string} options.payment_id - Razorpay Payment ID
 * @param {string} options.signature - Razorpay Signature
 * @returns {boolean} - Whether signature is valid
 */
const verify_signature = (options) => {
  try {
    const payload = `${options.order_id}|${options.payment_id}`;
    const expected_signature = crypto
      .createHmac('sha256', razorpayConfig.key_secret)
      .update(payload)
      .digest('hex');
    
    return crypto.timingSafeEqual(
      Buffer.from(expected_signature, 'hex'),
      Buffer.from(options.signature, 'hex')
    );
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
};

/**
 * Check if a payment has already been processed to prevent duplicate processing
 * @param {string} payment_id - Razorpay Payment ID
 * @returns {Promise<boolean>} - Whether payment has been processed
 */
const is_payment_processed = async (payment_id) => {
  const payment = await Payment.findOne({ payment_id });
  return payment && payment.status === 'captured';
};

/**
 * Verify webhook signature from Razorpay
 * @param {string} body - Request body as string
 * @param {string} signature - X-Razorpay-Signature header
 * @returns {boolean} - Whether webhook signature is valid
 */
const verify_webhook_signature = (body, signature) => {
  try {
    const webhook_secret = razorpayConfig.webhook.secret;
    
    if (!webhook_secret) {
      console.error('Webhook secret not configured');
      return false;
    }
    
    const expected_signature = crypto
      .createHmac('sha256', webhook_secret)
      .update(body)
      .digest('hex');
    
    return expected_signature === signature;
  } catch (error) {
    console.error('Webhook signature verification error:', error);
    return false;
  }
};

module.exports = {
  verify_signature,
  is_payment_processed,
  verify_webhook_signature
};
