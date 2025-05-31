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
      coins_used: coins_used.toString()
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
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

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
    const is_valid = verify_signature({
      order_id: razorpay_order_id,
      payment_id: razorpay_payment_id,
      signature: razorpay_signature
    });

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

/**
 * Process actions after successful payment
 * @param {Object} payment - Payment document
 */
const process_successful_payment = async (payment) => {
  try {
    // Deduct used coins from user
    if (payment.coins_used > 0) {
      await User.findByIdAndUpdate(
        payment.user,
        { $inc: { hilop_coins: -payment.coins_used } }
      );
    }

    // Clear user's cart
    await Cart.findOneAndUpdate(
      { user: payment.user },
      { $set: { items: [], use_coins: false } }
    );

    // Create an order based on the payment
    const Order = require('../order/order.model');
    const Address = require('../address/address.model');
    const Product = require('../product/product.model');
    const DosageCheckin = require('../dosage/dosage_checkin.model');
    const Prescription = require('../prescription/prescription.model');
    const User = require('../user/user.model');
    const { create_order } = require('../../../utils/delhiveryService');
    
    // Get shipping address
    const shipping_address = await Address.findById(payment.shipping_address);
    if (!shipping_address) {
      console.error('Shipping address not found for payment:', payment._id);
      return;
    }
    
    // Create order items from payment items
    const order_items = payment.items.map(item => ({
      product: item.product,
      name: item.product.name ? item.product.name.en : 'Product', // Assuming product name is in English
      quantity: item.quantity,
      price: item.price,
      total: item.price * item.quantity
    }));
    
    // Calculate totals
    const subtotal = payment.amount;
    const shipping_fee = 0; // Can be calculated based on business logic
    const tax = 0; // Can be calculated based on business logic
    const total = payment.amount;
    
    // Create order address from shipping address
    const order_address = {
      name: shipping_address.name,
      phone_number: shipping_address.phone_number,
      address: shipping_address.address,
      landmark: shipping_address.landmark,
      city: shipping_address.city,
      zipcode: shipping_address.zipcode,
      state: shipping_address.state,
      country: shipping_address.country
    };
    
    // Create payment object
    const payment_info = {
      method: 'razorpay',
      status: 'completed',
      razorpay_payment_id: payment.payment_id,
      razorpay_order_id: payment.order_id
    };
    
    // Generate a unique order number manually
    const date = new Date();
    const year = date.getFullYear().toString().substr(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const count = await Order.countDocuments() + 1;
    const order_number = `HIL-${year}${month}-${count.toString().padStart(5, '0')}`;
    
    // Create the order with the generated order number
    const order = new Order({
      user: payment.user,
      order_number: order_number, // Add the order number explicitly
      items: order_items,
      shipping_address: order_address,
      payment: payment_info,
      subtotal: subtotal,
      shipping_fee: shipping_fee,
      tax: tax,
      hilop_coins_used: payment.coins_used,
      hilop_coins_discount: payment.coins_used, // Each coin is worth ₹1
      total: total,
      status: 'processing', // Set initial status
      notes: payment.notes ? payment.notes.notes : ''
    });
    
    await order.save();
    console.log(`Order created successfully: ${order.order_number}`);
    
    // Create prescription for products that require it
    try {
      // Get all products in the order
      const order_product_ids = order.items.map(item => item.product);
      const order_products = await Product.find({ _id: { $in: order_product_ids } });
      
      // Filter products that require prescription
      const prescription_products = order_products.filter(product => 
        product.prescription === true
      );
      
      // If there are prescription products, create a prescription
      if (prescription_products.length > 0) {
        console.log(`Creating prescription for order: ${order.order_number}`);
        
        // Get user information
        const user = await User.findById(payment.user);
        
        // Create prescription items
        const prescription_items = prescription_products.map(product => {
          // Find the corresponding order item
          const order_item = order.items.find(item => 
            item.product.toString() === product._id.toString()
          );
          
          return {
            product: product._id,
            name: order_item.name,
            dosage_instruction: product.dosage_instruction || { en: '', hi: '' },
            take_in_morning: product.take_in_morning || false,
            morning_time: product.default_morning_time || "08:00",
            take_in_afternoon: product.take_in_afternoon || false,
            afternoon_time: product.default_afternoon_time || "13:00",
            take_in_night: product.take_in_night || false,
            night_time: product.default_night_time || "20:00"
          };
        });
        
        // Create the prescription
        await Prescription.create({
          user: user._id,
          order: order._id,
          order_number: order.order_number,
          order_date: order.createdAt,
          items: prescription_items
        });
        
        console.log(`Prescription created successfully for order: ${order.order_number}`);
      }
    } catch (error) {
      console.error('Error creating prescription:', error);
    }
    
    // Initialize dosage tracking for eligible products
    try {
      // Get all products in the order
      const product_ids = order.items.map(item => item.product);
      const products = await Product.find({ _id: { $in: product_ids } });
      
      // Filter products that support dosage reminders
      const dosage_products = products.filter(product => 
        product.enable_dosage_reminders === true
      );
      
      // Initialize dosage tracking for each eligible product
      for (const product of dosage_products) {
        console.log(`Initializing dosage tracking for product: ${product._id}`);
        
        // Create initial check-ins for today and tomorrow
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        
        const check_ins = [];
        
        // Add check-ins for today and tomorrow based on product settings
        [today, tomorrow].forEach(date => {
          if (product.take_in_morning) {
            check_ins.push({
              date: new Date(date),
              time_of_day: 'morning',
              checked_in: false
            });
          }
          
          if (product.take_in_afternoon) {
            check_ins.push({
              date: new Date(date),
              time_of_day: 'afternoon',
              checked_in: false
            });
          }
          
          if (product.take_in_night) {
            check_ins.push({
              date: new Date(date),
              time_of_day: 'night',
              checked_in: false
            });
          }
        });
        
        // Create new dosage tracking
        const dosage_tracking = new DosageCheckin({
          user: payment.user,
          product: product._id,
          order: order._id,
          start_date: today,
          check_ins: check_ins
        });
        
        await dosage_tracking.save();
        console.log(`Dosage tracking initialized for product ${product._id} in order ${order.order_number}`);
      }
    } catch (dosageError) {
      console.error(`Error initializing dosage tracking for order ${order.order_number}:`, dosageError);
      // Non-critical error, continue with order processing
    }
    
    // Create delivery order with Delhivery
    try {
      // First verify the address with Delhivery
      const { verify_address } = require('../../../utils/delhiveryService');
      
      // Prepare address data for verification
      const addressData = {
        name: shipping_address.name,
        phone_number: shipping_address.phone_number,
        address: shipping_address.address,
        landmark: shipping_address.landmark || '',
        city: shipping_address.city,
        zipcode: shipping_address.zipcode,
        state: shipping_address.state,
        country: shipping_address.country
      };
      
      // Verify address with Delhivery
      const verification_result = await verify_address(addressData);
      
      if (!verification_result.is_verified) {
        console.error(`Address verification failed for order ${order.order_number}:`, verification_result.message);
        // Update order status to indicate address verification issue
        await Order.findByIdAndUpdate(order._id, { 
          status: 'processing',
          admin_notes: `Address verification failed: ${verification_result.message}. Manual intervention required.`
        });
        return;
      }
      
      // Prepare product description
      const product_description = order.items.map(item => 
        `${item.name} x ${item.quantity}`
      ).join(', ');
      
      // Calculate total weight (assuming 0.5kg per item as default)
      const total_weight = order.items.reduce((sum, item) => sum + (item.quantity * 0.5), 0);
      
      // Prepare data for Delhivery order creation
      const delhiveryOrderData = {
        customer_name: shipping_address.name,
        customer_phone: shipping_address.phone_number,
        delivery_address: `${shipping_address.address}, ${shipping_address.landmark ? shipping_address.landmark + ', ' : ''}${shipping_address.city}, ${shipping_address.state}, ${shipping_address.country}`,
        delivery_pincode: shipping_address.zipcode,
        order_id: order.order_number,
        payment_method: order.payment.method === 'cod' ? 'COD' : 'Prepaid',
        total_amount: order.total.toString(),
        product_description: product_description,
        package_weight: total_weight.toString(),
        package_dimensions: {
          length: '10', // Default values, can be customized based on products
          width: '10',
          height: '10'
        }
      };
      
      // Create delivery order with Delhivery
      const delhivery_response = await create_order(delhiveryOrderData);
      
      if (delhivery_response && delhivery_response.success) {
        // Extract waybill and tracking information
        const waybill = delhivery_response.packages[0].waybill;
        
        // Update order with tracking information
        await Order.findByIdAndUpdate(order._id, {
          tracking_number: waybill,
          status: 'processing',
          admin_notes: `Delhivery order created successfully. Waybill: ${waybill}`
        });
        
        console.log(`Delivery order created successfully for order ${order.order_number}. Waybill: ${waybill}`);
      } else {
        console.error(`Failed to create delivery order for order ${order.order_number}:`, delhivery_response);
        // Update order to indicate delivery order creation issue
        await Order.findByIdAndUpdate(order._id, {
          status: 'processing',
          admin_notes: 'Failed to create delivery order with Delhivery. Manual intervention required.'
        });
      }
    } catch (delhiveryError) {
      console.error(`Error creating delivery order for order ${order.order_number}:`, delhiveryError);
      // Update order to indicate delivery order creation issue
      await Order.findByIdAndUpdate(order._id, {
        status: 'processing',
        admin_notes: `Error creating delivery order: ${delhiveryError.message}. Manual intervention required.`
      });
    }
    
  } catch (error) {
    console.error('Post-payment processing error:', error);
    // Consider implementing a retry mechanism or manual resolution
  }
};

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
