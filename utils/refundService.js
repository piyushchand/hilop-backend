/**
 * Refund Service
 * Handles refund processing with Razorpay integration
 */

const Razorpay = require('razorpay');
const mongoose = require('mongoose');
const User = require('../src/api/user/user.model');
const Order = require('../src/api/order/order.model');

// Initialize Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

/**
 * Process full refund for an order
 * @param {Object} order - Order object
 * @param {String} reason - Refund reason
 * @param {Object} session - MongoDB session for transaction
 * @returns {Promise<Object>} - Refund result
 */
const process_full_refund = async (order, reason = 'Order cancelled', session = null) => {
  try {
    console.log(`Processing full refund for order: ${order.order_number}`);
    
    const refund_result = {
      success: false,
      refund_id: null,
      amount_refunded: 0,
      coins_restored: 0,
      message: '',
      error: null
    };

    // Only process refund for paid orders
    if (order.payment.status === 'completed' && order.payment.razorpay_payment_id) {
      try {
        // Create refund with Razorpay
        const razorpay_refund = await razorpay.payments.refund(
          order.payment.razorpay_payment_id,
          {
            amount: Math.round(order.total * 100), // Convert to paise
            speed: "normal",
            receipt: order.order_number,
            notes: {
              order_id: order._id.toString(),
              order_number: order.order_number,
              "reason": reason
            }
          }
        );

        refund_result.refund_id = razorpay_refund.id;
        refund_result.amount_refunded = razorpay_refund.amount / 100; // Convert back to rupees
        refund_result.success = true;
        refund_result.message = 'Payment refund processed successfully';

        // Update order with refund information
        order.payment.refund_id = razorpay_refund.id;
        order.payment.refund_amount = refund_result.amount_refunded;
        order.refund_status = 'completed';
        
        console.log(`Razorpay refund created: ${razorpay_refund.id} for amount: ₹${refund_result.amount_refunded}`);
      } catch (razorpay_error) {
        console.error('Razorpay refund error:', razorpay_error);
        refund_result.error = razorpay_error.message;
        refund_result.message = 'Failed to process payment refund';
        order.refund_status = 'failed';
      }
    } else if (order.payment.method === 'cod') {
      // For COD orders, no payment refund needed
      refund_result.success = true;
      refund_result.message = 'COD order - no payment refund required';
      order.refund_status = 'not_applicable';
    } else {
      refund_result.success = true;
      refund_result.message = 'No payment to refund';
      order.refund_status = 'not_applicable';
    }

    // Restore Hilop coins if they were used
    if (order.hilop_coins_used > 0) {
      try {
        const user = await User.findById(order.user).session(session);
        if (user) {
          user.hilop_coins += order.hilop_coins_used;
          await user.save({ session });
          
          refund_result.coins_restored = order.hilop_coins_used;
          console.log(`Restored ${order.hilop_coins_used} Hilop coins to user: ${user._id}`);
        }
      } catch (coin_error) {
        console.error('Error restoring Hilop coins:', coin_error);
        // Don't fail the entire refund process for coin restoration errors
      }
    }

    return refund_result;
  } catch (error) {
    console.error('Full refund processing error:', error);
    throw new Error(`Failed to process full refund: ${error.message}`);
  }
};


/**
 * Restore Hilop coins only (without payment refund)
 * @param {Object} order - Order object
 * @param {Object} session - MongoDB session for transaction
 * @returns {Promise<Object>} - Coins restoration result
 */
const restore_coins_only = async (order, session = null) => {
  try {
    console.log(`Restoring coins only for order: ${order.order_number}`);
    
    const result = {
      success: false,
      coins_restored: 0,
      message: '',
      error: null
    };

    if (order.hilop_coins_used > 0) {
      const user = await User.findById(order.user).session(session);
      if (user) {
        user.hilop_coins += order.hilop_coins_used;
        await user.save({ session });
        
        result.coins_restored = order.hilop_coins_used;
        result.success = true;
        result.message = `Restored ${order.hilop_coins_used} Hilop coins`;
        
        console.log(`Restored ${order.hilop_coins_used} Hilop coins to user: ${user._id}`);
      } else {
        throw new Error('User not found');
      }
    } else {
      result.success = true;
      result.message = 'No coins to restore';
    }

    return result;
  } catch (error) {
    console.error('Coins restoration error:', error);
    throw new Error(`Failed to restore coins: ${error.message}`);
  }
};

/**
 * Get refund status for an order
 * @param {String} order_id - Order ID
 * @returns {Promise<Object>} - Refund status details
 */
const get_refund_status = async (order_id) => {
  try {
    const order = await Order.findById(order_id).select('order_number payment refund_status hilop_coins_used total');
    
    if (!order) {
      throw new Error('Order not found');
    }

    const refund_info = {
      order_id: order._id,
      order_number: order.order_number,
      refund_status: order.refund_status || 'not_applicable',
      payment_method: order.payment.method,
      total_amount: order.total,
      coins_used: order.hilop_coins_used || 0,
      refund_details: {
        full_refund: null,
        partial_refunds: [],
        total_refunded: 0
      }
    };

    // Add full refund details if available
    if (order.payment.refund_id) {
      refund_info.refund_details.full_refund = {
        refund_id: order.payment.refund_id,
        amount: order.payment.refund_amount || 0
      };
      refund_info.refund_details.total_refunded = order.payment.refund_amount || 0;
    }


    return refund_info;
  } catch (error) {
    console.error('Get refund status error:', error);
    throw new Error(`Failed to get refund status: ${error.message}`);
  }
};

module.exports = {
  process_full_refund,
  restore_coins_only,
  get_refund_status
};
