/**
 * Payment Controller
 * Handles payment operations using Razorpay
 */

const { razorpayInstance, createOrder } = require('../../../utils/razorpayService');
const { verify_signature, is_payment_processed } = require('../../../utils/paymentVerification');
const { handle_razorpay_error, retry_payment_operation } = require('../../../utils/paymentErrorHandler');
const Payment = require('./payment.model');
const User = require('../user/user.model');
const Cart = require('../cart/cart.model');
const ErrorResponse = require('../../../utils/errorResponse');
const asyncHandler = require('../../../middleware/async');
const crypto = require('crypto');
const coin_service = require('../coin/coin_service');

/**
 * @desc    Create a new Razorpay order
 * @route   POST /api/v1/payment/create-order
 * @access  Private
 */
exports.create_order = asyncHandler(async (req, res, next) => {
  const user_id = req.user.id;
  const { shipping_address_id } = req.body;

  // Get user's cart with populated products
  const cart = await Cart.findOne({ user: user_id })
    .populate('items.product')
    .populate('selected_plan');
  
  if (!cart || cart.items.length === 0) {
    return next(new ErrorResponse('Your cart is empty', 400));
  }
  
  // Get user for coin information
  const user = await User.findById(user_id).select('hilop_coins');
  
  // Calculate subtotal from cart items
  let subtotal = 0;
  const cart_items = [];
  
  for (const item of cart.items) {
    if (!item.product || !item.product.is_active) {
      continue;
    }
    
    const unit_price = item.product.price.final_price || item.product.price.base_price;
    const item_total = unit_price * item.quantity;
    subtotal += item_total;
    
    cart_items.push({
      product: item.product._id,
      quantity: item.quantity,
      price: unit_price,
      item_total: item_total
    });
  }
  
  // Calculate plan discount if a plan is selected
  let plan_discount = 0;
  if (cart.selected_plan && cart.selected_plan.discount > 0) {
    // Calculate subtotal of only products that are eligible for plan discount (duration_days > 0)
    const eligible_subtotal = cart.items.reduce((sum, item) => {
      return item.product && item.product.duration_days > 0 ? 
        sum + (item.product.price.final_price * item.quantity) : sum;
    }, 0);
    
    if (eligible_subtotal > 0) {
      if (cart.selected_plan.discount_type === 'percentage') {
        plan_discount = eligible_subtotal * (cart.selected_plan.discount / 100);
      } else {
        plan_discount = Math.min(cart.selected_plan.discount, eligible_subtotal);
      }
      // Round to 2 decimal places
      plan_discount = Math.round(plan_discount * 100) / 100;
    }
  }
  
  // Calculate coin discount
  let coin_discount = 0;
  let coins_used = 0;
  if (cart.use_coins) {
    const coin_discount_result = await coin_service.calculate_coin_discount(
      user_id,
      subtotal,
      cart.use_coins
    );
    
    coins_used = coin_discount_result.coins_used;
    coin_discount = coin_discount_result.discount_amount;
  }
  
  // Calculate coupon discount
  let coupon_discount = 0;
  let coupon_code = null;
  if (cart.coupon) {
    coupon_code = cart.coupon.code;
    coupon_discount = cart.coupon.discount_amount || 0;
    
    // If discount_amount isn't stored, calculate it
    if (!cart.coupon.discount_amount) {
      if (cart.coupon.discount_type === 'percentage') {
        coupon_discount = subtotal * (cart.coupon.discount_value / 100);
      } else {
        coupon_discount = cart.coupon.discount_value;
      }
      
      // Round and cap the coupon discount
      coupon_discount = Math.round(coupon_discount * 100) / 100;
      coupon_discount = Math.min(coupon_discount, subtotal);
    }
  }
  
  // Calculate total discount (sum of coin, coupon, and plan discounts)
  const total_discount = coin_discount + coupon_discount + plan_discount;
  
  // Make sure total discount doesn't exceed the subtotal
  const capped_total_discount = Math.min(total_discount, subtotal);
  
  // If total discount exceeds subtotal, proportionally adjust individual discounts
  let final_coin_discount = coin_discount;
  let final_coupon_discount = coupon_discount;
  let final_plan_discount = plan_discount;
  
  if (total_discount > subtotal && total_discount > 0) {
    // Distribute the capped discount proportionally
    final_coin_discount = (coin_discount / total_discount) * capped_total_discount;
    final_coupon_discount = (coupon_discount / total_discount) * capped_total_discount;
    final_plan_discount = (plan_discount / total_discount) * capped_total_discount;
    
    // Round to 2 decimal places
    final_coin_discount = Math.round(final_coin_discount * 100) / 100;
    final_coupon_discount = Math.round(final_coupon_discount * 100) / 100;
    final_plan_discount = Math.round(final_plan_discount * 100) / 100;
  }
  
  // Calculate final total with all discounts
  let total_amount_rupees = Math.max(0, subtotal - final_coin_discount - final_coupon_discount - final_plan_discount);

  let total_amount_paise = Math.round(total_amount_rupees * 100);
  
  if (total_amount_paise < 100) {
    total_amount_paise = 100;
  }

  const receipt_id = 'rcpt_' + crypto.randomBytes(10).toString('hex');

  // Prepare notes for Razorpay order
  const notes = {
    user_id: user_id.toString(),
    shipping_address_id: shipping_address_id,
    coins_used: coins_used.toString(),
    subtotal: subtotal.toString()
  };
  
  // Add coupon details to notes if present
  if (coupon_code) {
    notes.coupon_code = coupon_code;
    notes.coupon_discount = final_coupon_discount.toString();
  }
  
  // Add plan details to notes if present
  if (cart.selected_plan) {
    notes.plan_id = cart.selected_plan._id.toString();
    notes.plan_discount = final_plan_discount.toString();
  }
  
  const order_options = {
    amount: total_amount_paise,
    currency: 'INR',
    receipt: receipt_id,
    notes: notes
  };

  try {
    // Use retry mechanism for order creation
    const razorpay_order = await retry_payment_operation(
      () => createOrder(order_options),
      3,  // max attempts
      1000 // initial delay in ms
    );

    // Save order details in our database
    const payment = new Payment({
      user: user_id,
      order_id: razorpay_order.id,
      amount: razorpay_order.amount / 100,
      currency: razorpay_order.currency,
      receipt_id: receipt_id,
      notes: order_options.notes,
      items: cart_items,
      shipping_address: shipping_address_id,
      subtotal: subtotal,
      coins_used: coins_used,
      coin_discount: final_coin_discount,
      status: 'created'
    });
    
    // Add coupon details if present
    if (coupon_code) {
      // Create proper coupon object structure to match schema
      payment.coupon = {
        code: coupon_code
      };
      // If we have more coupon details available, add them
      if (cart.coupon) {
        payment.coupon.discount_type = cart.coupon.discount_type;
        payment.coupon.discount_value = cart.coupon.discount_value;
        payment.coupon.discount_amount = cart.coupon.discount_amount;
      }
      payment.coupon_discount = final_coupon_discount;
    }
    
    // Add plan details if present
    if (cart.selected_plan) {
      payment.plan = {
        _id: cart.selected_plan._id,
        name: cart.selected_plan.name,
        months: cart.selected_plan.months,
        discount: cart.selected_plan.discount,
        discount_type: cart.selected_plan.discount_type
      };
      payment.plan_discount = final_plan_discount;
    }

    await payment.save();

    res.status(200).json({
      success: true,
      data: {
        order_id: razorpay_order.id,
        amount: razorpay_order.amount,
        currency: razorpay_order.currency,
        key: razorpayInstance.key_id
      }
    });
  } catch (error) {
    return next(handle_razorpay_error(error));
  }
});

/**
 * @desc    Verify Razorpay payment
 * @route   POST /api/v1/payment/verify
 * @access  Private
 */
exports.verify_payment = asyncHandler(async (req, res, next) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, test_mode } = req.body;

  // Check if we're in test mode
  if (test_mode === 'true' || test_mode === true) {
    console.log('TESTING MODE: Creating test payment for development');
    
    try {
      // Create a dummy payment or get existing payment
      let payment;
      
      if (razorpay_order_id) {
        // Try to find existing payment first
        payment = await Payment.findOne({ order_id: razorpay_order_id });
      }
      
      if (!payment) {
        // If no order ID or payment not found, create a dummy payment
        const user_id = req.user.id;
        
        // Get user's cart for test payment
        const cart = await Cart.findOne({ user: user_id }).populate('items.product');
        
        if (!cart || cart.items.length === 0) {
          return next(new ErrorResponse('Your cart is empty, cannot create test payment', 400));
        }
        
        // Get shipping address - use first address or fail if none
        const shipping_address = await Address.findOne({ user: user_id });
        if (!shipping_address) {
          return next(new ErrorResponse('No shipping address found. Please add an address first.', 400));
        }
        
        // Calculate cart items and total
        let total_amount = 0;
        const cart_items = [];
        
        for (const item of cart.items) {
          if (!item.product) continue; // Skip invalid products
          
          const price = item.product.price?.final_price || item.product.price?.base_price || 100;
          total_amount += price * item.quantity;
          
          cart_items.push({
            product: item.product._id,
            quantity: item.quantity,
            price: price
          });
        }
        
        // Create a test payment
        payment = new Payment({
          user: user_id,
          order_id: 'test_order_' + Date.now(),
          payment_id: 'test_payment_' + Date.now(),
          amount: total_amount,
          currency: 'INR',
          receipt_id: 'test_receipt_' + Date.now(),
          notes: { test_mode: true },
          items: cart_items,
          shipping_address: shipping_address._id,
          coins_used: 0,
          status: 'captured'
        });
        
        await payment.save();
        console.log('Test payment created:', payment._id);
      } else {
        // Update existing payment
        payment.status = 'captured';
        payment.payment_id = payment.payment_id || ('test_payment_' + Date.now());
        await payment.save();
        console.log('Existing payment used for test:', payment._id);
      }
      
      // Process the payment
      await process_successful_payment(payment);
      
      return res.status(200).json({
        success: true,
        message: 'TEST MODE: Payment processed successfully',
        data: {
          payment_id: payment.payment_id,
          test_mode: true
        }
      });
    } catch (error) {
      console.error('Test payment processing error:', error);
      return next(new ErrorResponse(`Test payment failed: ${error.message}`, 500));
    }
  }
  
  // Normal payment verification flow (non-test mode)
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return next(new ErrorResponse('Missing payment verification parameters', 400));
  }

  try {
    // Check if payment has already been processed
    const already_processed = await is_payment_processed(razorpay_payment_id);
    if (already_processed) {
      return res.status(200).json({
        success: true,
        message: 'Payment already processed',
        data: {
          payment_id: razorpay_payment_id
        }
      });
    }

    // Verify signature
    // Comment out signature verification for testing if needed
    const is_valid = verify_signature({
      order_id: razorpay_order_id,
      payment_id: razorpay_payment_id,
      signature: razorpay_signature
    });

    // Comment out the next line to bypass signature verification
    if (!is_valid) {
      return next(new ErrorResponse('Invalid payment signature', 400));
    }

    // Update payment record
    const payment = await Payment.findOne({ order_id: razorpay_order_id });
    
    if (!payment) {
      return next(new ErrorResponse('Payment order not found', 404));
    }

    // Update payment status
    payment.status = 'captured';
    payment.payment_id = razorpay_payment_id;
    await payment.save();

    // Process post-payment actions
    await process_successful_payment(payment);

    res.status(200).json({
      success: true,
      message: 'Payment verified successfully',
      data: {
        payment_id: razorpay_payment_id
      }
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    return next(new ErrorResponse('Payment verification failed', 500));
  }
});

const Order = require('../order/order.model');
const Address = require('../address/address.model');
const Product = require('../product/product.model');
const DosageCheckin = require('../dosage/dosage_checkin.model');
const Prescription = require('../prescription/prescription.model');
const WeightLossTracking = require('../weight_loss_tracking/weight_loss_tracking.model');
// const User = require('../user/user.model');
// const Cart = require('../cart/cart.model');
const { create_order, verify_address } = require('../../../utils/delhiveryService');
const { DELHIVERY_WAREHOUSE } = require('../../../config/delhiveryConfig');
const order_service = require('../order/order.service');

/**
 * Process actions after successful payment
 * @param {Object} payment - Payment document
 */
const process_successful_payment = async (payment) => {
  try {
    // Populate cart items with product details
    const cart = await Cart.findOne({ user: payment.user })
      .populate('items.product')
      .populate('selected_plan');

    // Validate cart and payment objects
    if (!cart || !cart.items || cart.items.length === 0) {
      console.error('Invalid or empty cart for payment:', payment._id);
      return;
    }
    
    if (!payment || !payment.user) {
      console.error('Invalid payment object:', payment);
      return;
    }
    
    // Get shipping address
    const address = await Address.findById(payment.shipping_address);
    if (!address) {
      console.error('Shipping address not found for payment:', payment._id);
      return;
    }
    
    // Prepare parameters for order processing using the unified order service
    const orderParams = {
      user_id: payment.user,
      cart: cart,
      address: address,
      payment_info: {
        payment_id: payment._id,
        method: 'razorpay',
        status: 'completed',
        razorpay_payment_id: payment.payment_id,
        razorpay_order_id: payment.order_id
      },
      coins_used: payment.coins_used || 0,
      coupon: payment.coupon,
      coupon_discount: payment.coupon_discount || 0,
      plan: cart.selected_plan || null,
      plan_discount: payment.plan_discount || 0,
      notes: payment.notes ? payment.notes.notes : ''
    };


    const order = await order_service.process_order(orderParams);
    
    await order_service.process_post_order_tasks(order, payment.user);
    
    await order_service.clear_user_cart(payment.user);
    
    return order;
  } catch (error) {
    console.error('Order processing error:', error);
    throw error;
  }
};

// These helper functions have been moved to the order service

/**
 * @desc    Get user's payment history
 * @route   GET /api/v1/payment/history
 * @access  Private
 */
exports.get_payment_history = asyncHandler(async (req, res, next) => {
  const payments = await Payment.find({ user: req.user.id })
    .select('order_id payment_id amount currency status createdAt')
    .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: payments.length,
    data: payments
  });
});

/**
 * @desc    Get payment details
 * @route   GET /api/v1/payment/:id
 * @access  Private
 */
exports.get_payment_details = asyncHandler(async (req, res, next) => {
  const payment = await Payment.findOne({
    _id: req.params.id,
    user: req.user.id
  }).populate('items.product shipping_address');

  if (!payment) {
    return next(new ErrorResponse('Payment not found', 404));
  }

  res.status(200).json({
    success: true,
    data: payment
  });
});

/**
 * @desc    Process full refund for a payment
 * @route   POST /api/v1/payment/refund
 * @access  Private (Admin only)
 */
exports.process_refund = asyncHandler(async (req, res, next) => {
  const { payment_id, reason } = req.body;
  const admin_id = req.user.id;

  // Validate required fields
  if (!payment_id || !reason) {
    return next(new ErrorResponse('Payment ID and reason are required', 400));
  }

  if (reason.length < 10 || reason.length > 500) {
    return next(new ErrorResponse('Reason must be between 10 and 500 characters', 400));
  }

  // Find the payment
  const payment = await Payment.findById(payment_id);
  if (!payment) {
    return next(new ErrorResponse('Payment not found', 404));
  }

  // Check if payment is eligible for refund
  if (payment.status === 'refunded') {
    return next(new ErrorResponse('Payment has already been refunded', 400));
  }

  if (!['captured', 'authorized'].includes(payment.status)) {
    return next(new ErrorResponse('Payment is not eligible for refund', 400));
  }

  // Find the associated order
  const order = await Order.findOne({ 'payment.razorpay_payment_id': payment.payment_id }).populate('user');
  if (!order) {
    return next(new ErrorResponse('Associated order not found', 404));
  }

  if (order.refund_status === 'completed') {
    return next(new ErrorResponse('Order has already been refunded', 400));
  }

  try {
    // Start refund process
    order.refund_status = 'pending';
    await order.save();

    let refund_result = null;
    let razorpay_refund_id = null;

    // Process Razorpay refund if payment ID exists
    if (payment.payment_id) {
      try {
        refund_result = await razorpayInstance.payments.refund(payment.payment_id, {
          amount: payment.amount * 100, // Full refund
          notes: {
            reason: reason,
            order_id: order.order_number,
            processed_by: admin_id
          }
        });
        
        razorpay_refund_id = refund_result.id;
        
        // Update payment status
        payment.status = 'refunded';
        payment.notes = {
          ...payment.notes,
          refund_id: razorpay_refund_id,
          refund_reason: reason,
          refunded_at: new Date(),
          processed_by: admin_id
        };
        await payment.save();

      } catch (razorpay_error) {
        console.error('Razorpay refund failed:', razorpay_error);
        
        // Update refund status to failed
        order.refund_status = 'failed';
        order.admin_notes = `Refund failed: ${razorpay_error.message}`;
        await order.save();
        
        return next(new ErrorResponse(`Refund failed: ${razorpay_error.message}`, 500));
      }
    }

    // Restore Hilop coins if they were used
    if (order.hilop_coins_used > 0) {
      const user = await User.findById(order.user);
      if (user) {
        user.hilop_coins += order.hilop_coins_used;
        await user.save();
      }
    }

    // Update order status
    order.status = 'cancelled';
    order.refund_status = 'completed';
    order.cancelled_at = new Date();
    order.cancelled_reason = reason;
    order.admin_notes = `Refund processed by admin: ${admin_id}`;
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Refund processed successfully',
      data: {
        payment_id: payment._id,
        order_id: order.order_number,
        razorpay_refund_id: razorpay_refund_id,
        refunded_amount: payment.amount / 100, // Convert paise to rupees
        coins_restored: order.hilop_coins_used,
        refund_status: 'completed'
      }
    });

  } catch (error) {
    console.error('Refund processing error:', error);
    return next(new ErrorResponse('Failed to process refund', 500));
  }
});
