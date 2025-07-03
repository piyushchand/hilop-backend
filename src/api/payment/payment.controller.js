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

  // Get user's cart
  const cart = await Cart.findOne({ user: user_id }).populate('items.product');
  
  if (!cart || cart.items.length === 0) {
    return next(new ErrorResponse('Your cart is empty', 400));
  }

  // First calculate total amount in rupees
  let total_amount_rupees = 0;
  const cart_items = [];

  for (const item of cart.items) {
    if (!item.product) {
      return next(new ErrorResponse('One of the products in your cart is no longer available', 400));
    }

    const price = item.product.price.final_price || item.product.price.base_price;
    total_amount_rupees += price * item.quantity;
    
    cart_items.push({
      product: item.product._id,
      quantity: item.quantity,
      price: price
    });
  }

  // Apply coin discount if enabled (in rupees)
  let coins_used = 0;
  if (cart.use_coins) {
    const user = await User.findById(user_id);
    // Each coin is worth ₹1
    const max_usable_coins = Math.min(user.hilop_coins || 0, total_amount_rupees);
    coins_used = max_usable_coins;
    total_amount_rupees -= coins_used; // Subtract coins in rupees
  }

  // Apply coupon discount if a coupon is applied to the cart
  let coupon_discount = 0;
  let coupon_code = null;
  if (cart.coupon) {
    coupon_discount = cart.coupon.discount_amount;
    coupon_code = cart.coupon.code;
    total_amount_rupees -= coupon_discount; // Subtract coupon discount in rupees
  }

  // Convert final amount from rupees to paise for Razorpay
  let total_amount_paise = Math.round(total_amount_rupees * 100);
  
  // Ensure minimum amount (Razorpay requires at least ₹1 = 100 paise)
  if (total_amount_paise < 100) {
    total_amount_paise = 100;
  }

  // Create a receipt ID
  const receipt_id = 'rcpt_' + crypto.randomBytes(10).toString('hex');

  // Create order in Razorpay
  const order_options = {
    amount: total_amount_paise, // Amount in paise (already rounded)
    currency: 'INR',
    receipt: receipt_id,
    notes: {
      user_id: user_id.toString(),
      shipping_address_id: shipping_address_id,
      coins_used: coins_used.toString(),
      coupon_code: coupon_code,
      coupon_discount: coupon_discount.toString()
    }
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
      amount: razorpay_order.amount / 100, // Convert paise to rupees for our DB
      currency: razorpay_order.currency,
      receipt_id: receipt_id,
      notes: order_options.notes,
      items: cart_items,
      shipping_address: shipping_address_id,
      coins_used: coins_used,
      coupon: cart.coupon,
      coupon_discount: coupon_discount,
      status: 'created'
    });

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
      .populate('items.product');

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
        method: 'razorpay',
        status: 'completed',
        razorpay_payment_id: payment.payment_id,
        razorpay_order_id: payment.order_id
      },
      coins_used: payment.coins_used || 0,
      coupon: payment.coupon,
      coupon_discount: payment.coupon_discount || 0,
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
