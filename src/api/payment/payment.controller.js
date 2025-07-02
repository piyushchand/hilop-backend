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
    
    // Deduct used coins from user
    if (payment.coins_used > 0) {
      await User.findByIdAndUpdate(
        payment.user,
        { $inc: { hilop_coins: -payment.coins_used } }
      );
    }

    // Create an order based on the payment (using models already required at the top level)
    
    // Get shipping address
    const shipping_address = await Address.findById(payment.shipping_address);
    if (!shipping_address) {
      console.error('Shipping address not found for payment:', payment._id);
      return;
    }
    
    // Create order items from cart items with product details
    const order_items = cart.items.map(item => {
      const product = item.product;
      const product_name = product?.name?.en || 'Product';
      const product_price = product?.price?.final_price || 0;
      
      // Get the primary product image (first image in the array)
      const product_image = product?.images?.[0] || '';
      
      return {
        product: product._id,
        name: product_name,
        image: product_image,
        quantity: item.quantity,
        price: product_price,
        total: product_price * item.quantity
      };
    });
    
    // Calculate subtotal from cart items
    const subtotal = cart.items.reduce((total, item) => {
      const itemPrice = item.product?.price?.final_price || 0;
      return total + (itemPrice * item.quantity);
    }, 0);
    
    const shipping_fee = 0; // Can be calculated based on business logic
    const tax = 0; // Can be calculated based on business logic
    
    // Get coupon discount from cart
    const coupon_discount = cart.coupon?.discount_amount || 0;
    
    // Calculate total after all discounts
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
    
    // Calculate coin discount using the coin service with cart data
    const coin_discount_result = await coin_service.calculate_coin_discount(
      payment.user,
      subtotal,
      cart.use_coins
    );
    
    const coin_discount_amount = coin_discount_result.discount_amount || 0;
    const coins_used = coin_discount_result.coins_used || 0;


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
      hilop_coins_discount: coin_discount_amount,
      coupon_code: payment.coupon ? payment.coupon.code : null,
      coupon_discount: payment.coupon_discount || 0,
      total: total,
      status: 'processing', // Set initial status
      notes: payment.notes ? payment.notes.notes : ''
    });
    
    await order.save();
    console.log(`Order created successfully: ${order.order_number}`);
    
    // Store created order ID for rollback if needed
    const order_id = order._id;
    
    // Create prescription for products that require it
    try {
      // Use the products we already fetched above
      const order_products = products;
      
      // Filter products that require prescription
      const prescription_products = order_products.filter(product => 
        product.prescription === true
      );
      
      // If there are prescription products, create a prescription
      if (prescription_products.length > 0) {
        console.log(`Creating prescription for order: ${order.order_number}`);
        
        // Get user information
        const user = await User.findById(payment.user);
        
        // Create prescription items with safer property access
        const prescription_items = prescription_products.map(product => {
          // Find the corresponding order item
          const order_item = order.items.find(item => 
            item.product.toString() === product._id.toString()
          );
          
          // Check if dosage properties exist, use defaults if not
          return {
            product: product._id,
            name: order_item.name,
            dosage_instruction: (product.dosage_instruction && typeof product.dosage_instruction === 'object') ? 
              product.dosage_instruction : { en: '', hi: '' },
            take_in_morning: typeof product.take_in_morning === 'boolean' ? product.take_in_morning : false,
            morning_time: typeof product.default_morning_time === 'string' ? product.default_morning_time : "08:00",
            take_in_afternoon: typeof product.take_in_afternoon === 'boolean' ? product.take_in_afternoon : false,
            afternoon_time: typeof product.default_afternoon_time === 'string' ? product.default_afternoon_time : "13:00",
            take_in_night: typeof product.take_in_night === 'boolean' ? product.take_in_night : false,
            night_time: typeof product.default_night_time === 'string' ? product.default_night_time : "20:00"
          };
        });
        
        // Get doctor information from company service
        const { get_company_data } = require('../../../utils/companyService');
        const company_data = await get_company_data();
        const doctor_info = company_data.doctor || {};
        
        // Create the prescription with user details and doctor information
        await Prescription.create({
          user: user._id,
          order: order._id,
          order_number: order.order_number,
          order_date: order.createdAt,
          // Add patient information
          patient_name: user.name || user.first_name + ' ' + (user.last_name || ''),
          patient_age: user.birthdate ? Math.floor((new Date() - new Date(user.birthdate)) / (365.25 * 24 * 60 * 60 * 1000)) : null,
          patient_gender: user.gender || 'other',
          // Add doctor information from brand config
          doctor_name: doctor_info.name || '',
          doctor_degree: doctor_info.degree || '',
          doctor_registration: doctor_info.registration_number || '',
          doctor_signature_url: doctor_info.signature_image || '',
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
              product: product._id, // Add product ID to fix validation error
              checked_in: false
            });
          }
          
          if (product.take_in_afternoon) {
            check_ins.push({
              date: new Date(date),
              time_of_day: 'afternoon',
              product: product._id, // Add product ID to fix validation error
              checked_in: false
            });
          }
          
          if (product.take_in_night) {
            check_ins.push({
              date: new Date(date),
              time_of_day: 'night',
              product: product._id, // Add product ID to fix validation error
              checked_in: false
            });
          }
        });
        
        // Find or create user's dosage tracking object
        let dosage_tracking = await DosageCheckin.findOne({ user: payment.user });
        
        if (dosage_tracking) {
          // Check if this product-order combination already exists
          const existing_product = dosage_tracking.products.find(
            p => p.product.toString() === product._id.toString() && p.order.toString() === order._id.toString()
          );
          
          if (!existing_product) {
            // Add new product to existing tracking
            dosage_tracking.products.push({
              product: product._id,
              order: order._id,
              start_date: today,
              is_active: true
            });
            
            // Add check-ins for this product
            dosage_tracking.check_ins = [...dosage_tracking.check_ins, ...check_ins];
            await dosage_tracking.save();
            console.log(`Added product ${product._id} to existing dosage tracking for user ${payment.user} in order ${order.order_number}`);
          } else {
            console.log(`Dosage tracking already exists for product ${product._id} in order ${order.order_number}`);
          }
        } else {
          // Create new dosage tracking object for user
          dosage_tracking = new DosageCheckin({
            user: payment.user,
            products: [{
              product: product._id,
              order: order._id,
              start_date: today,
              is_active: true
            }],
            check_ins: check_ins,
            is_active: true
          });
          
          await dosage_tracking.save();
          console.log(`Created new dosage tracking for user ${payment.user} with product ${product._id} in order ${order.order_number}`);
        }
      }
    } catch (dosageError) {
      console.error(`Error initializing dosage tracking for order ${order.order_number}:`, dosageError);
      // Non-critical error, continue with order processing
    }
    
    // Initialize weight loss tracking for eligible products
    try {
      console.log(`Checking for weight loss tracking products in order ${order.order_number}`);
      
      // Find products that support progress tracking (weight loss)
      const weight_loss_products = products.filter(product => product.supports_progress_tracking === true);
      
      if (weight_loss_products.length === 0) {
        console.log(`No products with weight loss tracking in order ${order.order_number}`);
      } else {
        console.log(`Found ${weight_loss_products.length} products with weight loss tracking in order ${order.order_number}`);
        weight_loss_products.forEach(p => console.log(`- ${p.name?.en || 'unnamed'} (${p._id})`));
      
        // Check if user already has weight loss tracking enabled
        let weight_loss_tracking = await WeightLossTracking.findOne({ user: payment.user });
        
        if (!weight_loss_tracking) {
          // Create new weight loss tracking for the user
          weight_loss_tracking = new WeightLossTracking({
            user: payment.user,
            entries: [], // Initially empty, will be populated when user uploads images
            active: true
          });
          
          await weight_loss_tracking.save();
          console.log(`Created weight loss tracking for user ${payment.user} based on order ${order.order_number}`);
        } else if (!weight_loss_tracking.active) {
          // If tracking exists but is inactive, reactivate it
          weight_loss_tracking.active = true;
          await weight_loss_tracking.save();
          console.log(`Reactivated weight loss tracking for user ${payment.user} based on order ${order.order_number}`);
        } else {
          console.log(`Weight loss tracking already active for user ${payment.user}`);
        }
      }
    } catch (weightLossError) {
      console.error(`Error initializing weight loss tracking for order ${order.order_number}:`, weightLossError);
      // Non-critical error, continue with order processing
    }
    // Create delivery order with Delhivery
    try {
      // First verify the address with Delhivery (using service already required at the top level)
      
      // Prepare data for Delhivery address verification
      const addressData = {
        name: shipping_address.name,
        phone: shipping_address.phone_number,
        address: shipping_address.address,
        city: shipping_address.city,
        state: shipping_address.state,
        country: shipping_address.country,
        pin: shipping_address.zipcode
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
      
      // Calculate total weight based on actual product weights
      const total_weight = order.items.reduce((sum, item) => {
        const product = products.find(p => p._id.toString() === item.product.toString());
        const product_weight = product && product.weight ? product.weight : 0.5; // Use product weight or default to 0.5kg
        return sum + (item.quantity * product_weight);
      }, 0);
      
      // Calculate package dimensions based on the largest product dimensions
      const package_dimensions = products.reduce((dimensions, product) => {
        if (product.dimensions) {
          dimensions.length = Math.max(dimensions.length, product.dimensions.length || 10);
          dimensions.width = Math.max(dimensions.width, product.dimensions.width || 10);
          dimensions.height = Math.max(dimensions.height, product.dimensions.height || 10);
        }
        return dimensions;
      }, { length: 10, width: 10, height: 10 }); // Default dimensions if no products have dimensions
      
      // Prepare data for Delhivery order creation
      const delhiveryOrderData = {
        // Pickup details from centralized warehouse configuration
        pickup_name: DELHIVERY_WAREHOUSE.NAME,
        pickup_address: DELHIVERY_WAREHOUSE.ADDRESS,
        pickup_city: DELHIVERY_WAREHOUSE.CITY,
        pickup_state: DELHIVERY_WAREHOUSE.STATE,
        pickup_country: DELHIVERY_WAREHOUSE.COUNTRY,
        pickup_pincode: DELHIVERY_WAREHOUSE.PIN,
        pickup_phone: DELHIVERY_WAREHOUSE.PHONE,
        // Delivery details
        customer_name: shipping_address.name,
        customer_phone: shipping_address.phone_number,
        delivery_address: `${shipping_address.address}, ${shipping_address.landmark ? shipping_address.landmark + ', ' : ''}${shipping_address.city}, ${shipping_address.state}, ${shipping_address.country}`,
        delivery_pincode: shipping_address.zipcode,
        order_id: order.order_number,
        payment_method: 'Prepaid', // Always prepaid for Razorpay payments
        total_amount: order.total.toString(),
        product_description: product_description,
        package_weight: total_weight.toString(),
        package_dimensions: {
          length: package_dimensions.length.toString(),
          width: package_dimensions.width.toString(),
          height: package_dimensions.height.toString()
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

    // Update treatment plan progress if applicable
    try {
      await update_treatment_plan_progress(cart.items, user_id);

       // get active treatment plans for user
          const treatment_plans = await TreatmentPlan.find({ user_id, is_active: true });
      
          // update treatment plan progress
          for (const treatment_plan of treatment_plans) {
            const order_items = cart.items.filter(item => item.product_id === treatment_plan.product_id);
            const total_quantity = order_items.reduce((acc, item) => acc + item.quantity, 0);
            treatment_plan.purchased_count += total_quantity;
            if (treatment_plan.purchased_count >= treatment_plan.total_count) {
              treatment_plan.is_completed = true;
              treatment_plan.purchased_count = treatment_plan.total_count;
            }
            await treatment_plan.save();
          }
      
    } catch (error) {
      console.error('Error updating treatment plan progress:', error);
    }

    // Clear user's cart
    await Cart.findOneAndUpdate(
      { user: payment.user },
      { $set: { items: [], use_coins: false } }
    );
    
  } catch (error) {
    console.error('Post-payment processing error:', error);
    console.error('Error details:', {
      paymentId: payment._id,
      userId: payment.user,
      errorMessage: error.message,
      errorStack: error.stack
    });

    // Consider implementing a retry mechanism or manual resolution
    // If we've created an order but failed later steps, mark it for review
    if (order_id) {
      try {
        await Order.findByIdAndUpdate(order_id, {
          status: 'needs_review',
          admin_notes: `Error during post-order processing: ${error.message}. Manual review required.`
        });
        console.log(`Order ${order_id} marked for review due to post-processing error`);
      } catch (updateError) {
        console.error('Failed to update order status after error:', updateError);
      }
    }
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
