/**
 * Razorpay Service Utility
 * Handles initialization and common operations with Razorpay
 */

const Razorpay = require('razorpay');
const razorpayConfig = require('../config/razorpayConfig');

// Initialize Razorpay instance with API keys
const razorpayInstance = new Razorpay({
  key_id: razorpayConfig.key_id,
  key_secret: razorpayConfig.key_secret
});

/**
 * Create a new Razorpay order
 * @param {Object} options - Order options
 * @param {number} options.amount - Amount in smallest currency unit (paise for INR)
 * @param {string} options.currency - Currency code (default: INR)
 * @param {string} options.receipt - Receipt ID (usually your internal order ID)
 * @param {Object} options.notes - Additional notes for the order
 * @returns {Promise<Object>} - Razorpay order object
 */
const createOrder = async (options) => {
  try {
    const order = await razorpayInstance.orders.create({
      amount: options.amount,
      currency: options.currency || 'INR',
      receipt: options.receipt,
      notes: options.notes || {}
    });
    return order;
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    throw error;
  }
};

/**
 * Verify Razorpay payment signature
 * @param {Object} options - Verification options
 * @param {string} options.order_id - Razorpay Order ID
 * @param {string} options.payment_id - Razorpay Payment ID
 * @param {string} options.signature - Razorpay Signature
 * @returns {boolean} - Whether signature is valid
 */
const verifyPaymentSignature = (options) => {
  try {
    const generated_signature = razorpayInstance.webhooks.generateSignature(
      JSON.stringify({
        order_id: options.order_id,
        payment_id: options.payment_id
      }),
      razorpayConfig.key_secret
    );
    
    return generated_signature === options.signature;
  } catch (error) {
    console.error('Error verifying Razorpay signature:', error);
    throw error;
  }
};

module.exports = {
  razorpayInstance,
  createOrder,
  verifyPaymentSignature
};
