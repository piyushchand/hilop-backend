/**
 * Payment Utilities
 * Helper functions for payment processing
 */

const Payment = require('../src/api/payment/payment.model');
const User = require('../src/api/user/user.model');
const Order = require('../src/api/order/order.model');

/**
 * Update payment status and perform related actions
 * @param {string} payment_id - Razorpay payment ID
 * @param {string} status - New payment status
 * @param {Object} payment_data - Additional payment data
 * @returns {Promise<Object>} - Updated payment record
 */
const update_payment_status = async (payment_id, status, payment_data = {}) => {
  // Find payment record
  const payment = await Payment.findOne({ payment_id });
  
  if (!payment) {
    throw new Error(`Payment not found: ${payment_id}`);
  }
  
  // Update payment status
  payment.status = status;
  
  // Update additional fields if provided
  if (payment_data.method) {
    payment.method = payment_data.method;
  }
  
  if (payment_data.payment_response) {
    payment.payment_response = payment_data.payment_response;
  }
  
  await payment.save();
  
  // Perform status-specific actions
  if (status === 'captured') {
    await handle_successful_payment(payment);
  } else if (status === 'failed') {
    await handle_failed_payment(payment);
  } else if (status === 'refunded') {
    await handle_refunded_payment(payment);
  }
  
  return payment;
};

/**
 * Handle actions for successful payment
 * @param {Object} payment - Payment document
 */
const handle_successful_payment = async (payment) => {
  try {
    // Check if payment has already been processed
    if (payment.notes && payment.notes.processed === 'true') {
      console.log(`Payment ${payment.payment_id} already processed`);
      return;
    }
    
    // Deduct used coins from user
    if (payment.coins_used > 0) {
      await User.findByIdAndUpdate(
        payment.user,
        { $inc: { hilop_coins: -payment.coins_used } }
      );
    }
    
    // Create order
    const order = new Order({
      user: payment.user,
      payment: payment._id,
      items: payment.items,
      shipping_address: payment.shipping_address,
      amount: payment.amount,
      status: 'processing'
    });
    
    await order.save();
    
    // Mark payment as processed
    payment.notes = {
      ...payment.notes,
      processed: 'true',
      order_id: order._id.toString()
    };
    
    await payment.save();
    
    console.log(`Order created for payment: ${payment.payment_id}`);
  } catch (error) {
    console.error('Error processing successful payment:', error);
    // Consider implementing a retry mechanism
  }
};

/**
 * Handle actions for failed payment
 * @param {Object} payment - Payment document
 */
const handle_failed_payment = async (payment) => {
  // Log the failure
  console.log(`Payment failed: ${payment.payment_id}`);
  
  // Additional actions could be implemented here
  // e.g., notification to user, retry logic, etc.
};

/**
 * Handle actions for refunded payment
 * @param {Object} payment - Payment document
 */
const handle_refunded_payment = async (payment) => {
  try {
    // Return coins to user if they were used
    if (payment.coins_used > 0) {
      await User.findByIdAndUpdate(
        payment.user,
        { $inc: { hilop_coins: payment.coins_used } }
      );
      
      console.log(`Returned ${payment.coins_used} coins to user ${payment.user}`);
    }
    
    // Update order status if exists
    if (payment.notes && payment.notes.order_id) {
      await Order.findByIdAndUpdate(
        payment.notes.order_id,
        { status: 'refunded' }
      );
      
      console.log(`Updated order ${payment.notes.order_id} to refunded status`);
    }
  } catch (error) {
    console.error('Error processing refund:', error);
  }
};

/**
 * Calculate payment breakdown
 * @param {Object} payment - Payment document
 * @returns {Object} - Payment breakdown details
 */
const calculate_payment_breakdown = (payment) => {
  const subtotal = payment.amount + (payment.coins_used || 0);
  
  return {
    subtotal: subtotal,
    coin_discount: payment.coins_used || 0,
    total: payment.amount
  };
};

module.exports = {
  update_payment_status,
  handle_successful_payment,
  handle_failed_payment,
  handle_refunded_payment,
  calculate_payment_breakdown
};
