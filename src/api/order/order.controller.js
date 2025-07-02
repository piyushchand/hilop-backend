/**
 * Order Controller
 * Handles order creation, retrieval, updates and cancellation
 */
const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const Order = require('./order.model');
const Cart = require('../cart/cart.model');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const DosageCheckin = require('../dosage/dosage_checkin.model');
const TreatmentPlan = require('../treatment_plan/treatment_plan.model');
const WeightLossTracking = require('../weight_loss_tracking/weight_loss_tracking.model');
const async_handler = require('../../../middleware/async');
const reminder_service = require('../reminder/reminder.service');
const coin_service = require('../coin/coin_service');
const { generateInvoice } = require('../../../utils/invoiceGenerator');
const delhiveryService = require('../../../utils/delhiveryService');
const { DELHIVERY_WAREHOUSE } = require('../../../config/delhiveryConfig');
const Address = require('../address/address.model');

/**
 * @desc    Create a new order
 * @route   POST /api/v1/orders
 * @access  Private
 */
exports.create_order = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const user_id = req.user.id;
  const { shipping_address_id, notes } = req.body;
  
  // Validate shipping_address_id
  if (!shipping_address_id) {
    return res.status(400).json({
      success: false,
      message: 'Shipping address ID is required'
    });
  }

  // Start a transaction
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Get user's cart
    const cart = await Cart.findOne({ user: user_id }).populate('items.product');
    
    if (!cart || cart.items.length === 0) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: 'Your cart is empty'
      });
    }

    // Get user for coins information
    const user = await User.findById(user_id);
    if (!user) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get shipping address
    const address = await Address.findById(shipping_address_id);
    if (!address) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'Shipping address not found'
      });
    }

    // Calculate order totals
    let subtotal = 0;
    const order_items = [];

    // Process each cart item
    for (const item of cart.items) {
      const product = item.product;
      
      // Check if product is active
      if (!product.is_active) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `Product "${product.name.en}" is no longer available`
        });
      }

      const item_price = product.price.final_price;
      const item_total = item_price * item.quantity;
      subtotal += item_total;

      // Add to order items
      order_items.push({
        product: product._id,
        name: product.name.en,
        // Get the first image from the product images array or empty string if no images
        image: product.images && product.images.length > 0 ? product.images[0] : '',
        quantity: item.quantity,
        price: item_price,
        total: item_total
      });
    }

    // Set default values
    const shipping_fee = 0; // Can be calculated based on business logic
    const tax = 0; // Can be calculated based on business logic
    let total = subtotal + shipping_fee + tax;
    
    // Apply Hilop coins discount if enabled using the new coin range system
    let coin_discount_result = await coin_service.calculate_coin_discount(
      user_id,
      total,
      cart.use_coins
    );
    
    const hilop_coins_used = coin_discount_result.coins_used;
    const hilop_coins_discount = coin_discount_result.discount_amount;
    const coin_discount_percentage = coin_discount_result.discount_percentage;
    total -= hilop_coins_discount;

    // Apply coupon discount if available
    let coupon = null;
    if (cart.coupon && cart.coupon.code) {
      coupon = cart.coupon;
      total -= coupon.discount_amount;
    }

    // Create payment object for COD
    const payment = {
      method: 'cod',
      status: 'pending'
    };
    
    // Add purchased products to user's purchased_products array
    const product_ids = order_items.map(item => item.product);
    await User.findByIdAndUpdate(
      user_id,
      { $addToSet: { purchased_products: { $each: product_ids } } },
      { session }
    );

    // Clear the cart after successful order creation
    await Cart.findOneAndUpdate(
      { user: user_id },
      { $set: { items: [], coupon: null, use_coins: false, selected_plan: null } },
      { session }
    );

    // Create order
    const order = new Order({
      user: user_id,
      items: order_items,
      shipping_address: {
        name: address.name,
        phone_number: address.phone_number,
        address: address.address,
        landmark: address.landmark || '',
        city: address.city,
        zipcode: address.zipcode,
        state: address.state,
        country: address.country
      },
      payment: {
        method: 'cod',
        status: 'pending'
      },
      subtotal,
      shipping_fee,
      tax,
      hilop_coins_used,
      hilop_coins_discount,
      coin_discount_percentage,
      coupon: coupon,
      total,
      notes
    });

    await order.save({ session });
    
    // Create Delhivery shipping order
    try {
      console.log('Creating Delhivery shipping order...');
      
      // First check serviceability of the delivery pincode
      const serviceability = await delhiveryService.check_serviceability(address.zipcode);
      
      if (!serviceability.success || !serviceability.delivery_codes[address.zipcode]?.is_serviceable) {
        console.log(`Pincode ${address.zipcode} is not serviceable by Delhivery`);
        // We'll continue with order creation but note that shipping might be an issue
      } else {
        // Format order data for Delhivery (COD only)
        const delhiveryOrderData = {
          order_id: order.order_number,
          waybill: null, // Will be generated by Delhivery
          payment_method: 'COD', // Always COD for this API
          total_amount: total.toString(),
          cod_amount: total.toString(), // Always collect full amount for COD
          name: address.name,
          address: address.address,
          city: address.city,
          state: address.state,
          country: address.country,
          pin: address.zipcode,
          phone: address.phone_number,
          products: order_items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price
          })),
          // Calculate total weight based on actual product weights
          shipment_weight: order_items.reduce((sum, item) => {
            // Find the product to get its weight
            const product = products.find(p => p._id.toString() === item.product.toString());
            const product_weight = product && product.weight ? product.weight : 0.5; // Use product weight or default to 0.5kg
            return sum + (item.quantity * product_weight);
          }, 0).toString(),
          // Calculate package dimensions based on the largest product dimensions
          shipment_dimensions: {
            length: products.reduce((max, product) => {
              return Math.max(max, product.dimensions?.length || 10);
            }, 10).toString(),
            breadth: products.reduce((max, product) => {
              return Math.max(max, product.dimensions?.width || 10);
            }, 10).toString(),
            height: products.reduce((max, product) => {
              return Math.max(max, product.dimensions?.height || 10);
            }, 10).toString()
          },
          // Warehouse/pickup details
          pickup_name: DELHIVERY_WAREHOUSE.NAME,
          pickup_address: DELHIVERY_WAREHOUSE.ADDRESS,
          pickup_city: DELHIVERY_WAREHOUSE.CITY,
          pickup_state: DELHIVERY_WAREHOUSE.STATE,
          pickup_country: DELHIVERY_WAREHOUSE.COUNTRY,
          pickup_pin: DELHIVERY_WAREHOUSE.PIN,
          pickup_phone: DELHIVERY_WAREHOUSE.PHONE
        };
        
        // Create shipping order with Delhivery
        const delhiveryResponse = await delhiveryService.create_order(delhiveryOrderData);
        
        if (delhiveryResponse.success) {
          const packageInfo = delhiveryResponse.packages[0];
          
          // Update order with shipping information
          order.shipping = {
            provider: 'delhivery',
            waybill: packageInfo.waybill,
            status: packageInfo.status,
            status_code: packageInfo.status_code,
            status_details: packageInfo.status,
            status_date: new Date(),
            tracking_url: `https://track.delhivery.com/p/${packageInfo.waybill}`
          };
          
          // Set tracking number and estimated delivery date
          order.tracking_number = packageInfo.waybill;
          if (packageInfo.expected_delivery_date) {
            order.estimated_delivery_date = new Date(packageInfo.expected_delivery_date);
          }
          
          // Update order status to processing since shipping is created
          order.status = 'processing';
          
          await order.save({ session });
          console.log(`Delhivery shipping created successfully with waybill: ${packageInfo.waybill}`);
        } else {
          console.error('Failed to create Delhivery shipping order:', delhiveryResponse);
          // Continue with order creation even if shipping creation fails
        }
      }
    } catch (shippingError) {
      console.error('Error creating shipping order with Delhivery:', shippingError);
      // Don't fail the order if shipping creation fails, just log the error
    }

    // Deduct Hilop coins if used
    if (hilop_coins_used > 0) {
      user.hilop_coins -= hilop_coins_used;
      await user.save({ session });
    }

    // Clear the user's cart
    cart.items = [];
    cart.use_coins = false;
    cart.coupon = undefined;
    await cart.save({ session });

    // All database operations within the transaction are complete
    // Now we'll commit the transaction
    await session.commitTransaction();
    session.endSession();
    
    // These operations are performed after the transaction is committed
    // If they fail, the order will still be created successfully
    try {
      // Create medication reminders for eligible products in the order
      const reminders = await reminder_service.create_reminders_from_order(order, user_id);
      console.log(`Created ${reminders.length} medication reminders for order ${order.order_number}`);
      
      // Send notification email/SMS
      await reminder_service.send_order_confirmation(req.user.id, order._id);
      
      // Initialize dosage tracking for eligible products
      await initialize_dosage_tracking_for_order(order, user_id);
      
      // Initialize weight loss tracking for eligible products
      await initialize_weight_loss_tracking_for_order(order, user_id);
  
      // Update treatment plan progress if applicable
      await update_treatment_plan_progress(cart.items, user_id, order._id);
    } catch (postTransactionError) {
      // These operations are not part of the transaction
      // If they fail, we just log the error but the order is still created
      console.error('Error in post-transaction operations:', postTransactionError);
      // We don't need to abort the transaction as it's already committed
    }

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: {
        order_id: order._id,
        order_number: order.order_number,
        total: order.total,
        payment_status: order.payment.status,
        order_status: order.status
      }
    });
  } catch (error) {
    // Check if the session is still active before attempting to abort
    if (session.inTransaction()) {
      // Only abort if the transaction hasn't been committed yet
      await session.abortTransaction();
    }
    session.endSession();
    
    console.error('Order creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating order',
      error: error.message
    });
  }
});

/**
 * Helper function to initialize dosage tracking for eligible products in an order
 * @param {Object} order - The order object
 * @param {String} user_id - The user ID
 */
/**
 * Helper function to update treatment plan progress when an order is placed
 * @param {Array} cart_items - Cart items from the order
 * @param {String} user_id - The user ID
 * @param {String} order_id - The order ID
 */
const update_treatment_plan_progress = async (cart_items, user_id, order_id) => {
  try {

    // get active treatment plans for user
    const treatment_plans = await TreatmentPlan.find({ user_id, is_active: true });

    // update treatment plan progress
    for (const treatment_plan of treatment_plans) {
      const order_items = cart_items.filter(item => item.product_id === treatment_plan.product_id);
      const total_quantity = order_items.reduce((acc, item) => acc + item.quantity, 0);
      treatment_plan.purchased_count += total_quantity;
      if (treatment_plan.purchased_count >= treatment_plan.total_count) {
        treatment_plan.is_completed = true;
        treatment_plan.purchased_count = treatment_plan.total_count;
      }
      await treatment_plan.save();
    }

  } catch (error) {
    // Log error but don't fail the order creation process
    console.error('Error updating treatment plans:', error);
  }
};

/**
 * Helper function to initialize dosage tracking for eligible products in an order
 * @param {Object} order - The order object
 * @param {String} user_id - The user ID
 */
const initialize_dosage_tracking_for_order = async (order, user_id) => {
  try {
    // Get product details for all items in the order
    const product_ids = order.items.map(item => item.product);
    const products = await Product.find({ _id: { $in: product_ids } });
    
    // Find products with dosage reminders enabled
    const dosage_products = products.filter(product => product.enable_dosage_reminders);
    
    if (dosage_products.length === 0) {
      console.log(`No products with dosage reminders in order ${order.order_number}`);
      return;
    }
    
    console.log(`Found ${dosage_products.length} products with dosage reminders in order ${order.order_number}`);
    
    // Create dosage tracking for each eligible product
    for (const product of dosage_products) {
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
      let dosage_tracking = await DosageCheckin.findOne({ user: user_id });
      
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
        } else {
          console.log(`Dosage tracking already exists for product ${product.name.en} in order ${order.order_number}`);
          return; // Skip if already tracking this product-order
        }
      } else {
        // Create new dosage tracking object for user
        dosage_tracking = new DosageCheckin({
          user: user_id,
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
        console.log(`Created dosage tracking for product ${product.name.en} in order ${order.order_number}`);
      }
    }
  } catch (error) {
    // Log error but don't fail the order creation process
    console.error('Error creating dosage tracking:', error);
  }
};

/**
 * Helper function to initialize weight loss tracking for eligible products in an order
 * @param {Object} order - The order object
 * @param {String} user_id - The user ID
 */
const initialize_weight_loss_tracking_for_order = async (order, user_id) => {
  try {
    console.log(`Initializing weight loss tracking for order ${order.order_number}, user ${user_id}`);
    
    // Get product details for all items in the order
    const product_ids = order.items.map(item => item.product);
    console.log(`Products in order: ${JSON.stringify(product_ids)}`);
    
    const products = await Product.find({ _id: { $in: product_ids } });
    console.log(`Found ${products.length} products in database`);
    
    // Debug output of all products
    products.forEach(product => {
      console.log(`Product ${product._id}: supports_progress_tracking = ${product.supports_progress_tracking}, name = ${product.name?.en || 'unnamed'}`);
    });
    
    // Find products that support progress tracking (weight loss)
    const weight_loss_products = products.filter(product => product.supports_progress_tracking === true);
    
    if (weight_loss_products.length === 0) {
      console.log(`No products with weight loss tracking in order ${order.order_number}`);
      // Force creation of weight loss tracking for testing - REMOVE IN PRODUCTION
      console.log(`FORCING CREATION of weight loss tracking for testing purposes`);
      // Create new weight loss tracking for the user regardless of products
      let weight_loss_tracking = await WeightLossTracking.findOne({ user: user_id });
      
      if (!weight_loss_tracking) {
        weight_loss_tracking = new WeightLossTracking({
          user: user_id,
          entries: [],
          active: true
        });
        
        await weight_loss_tracking.save();
        console.log(`FORCED creation of weight loss tracking for user ${user_id}`);
      }
      return;
    }
    
    console.log(`Found ${weight_loss_products.length} products with weight loss tracking in order ${order.order_number}`);
    weight_loss_products.forEach(p => console.log(`- ${p.name?.en || 'unnamed'} (${p._id})`));
    
    // Check if user already has weight loss tracking enabled
    let weight_loss_tracking = await WeightLossTracking.findOne({ user: user_id });
    
    if (!weight_loss_tracking) {
      // Create new weight loss tracking for the user
      weight_loss_tracking = new WeightLossTracking({
        user: user_id,
        entries: [], // Initially empty, will be populated when user uploads images
        active: true
      });
      
      await weight_loss_tracking.save();
      console.log(`Created weight loss tracking for user ${user_id} based on order ${order.order_number}`);
    } else if (!weight_loss_tracking.active) {
      // If tracking exists but is inactive, reactivate it
      weight_loss_tracking.active = true;
      await weight_loss_tracking.save();
      console.log(`Reactivated weight loss tracking for user ${user_id} based on order ${order.order_number}`);
    } else {
      console.log(`Weight loss tracking already active for user ${user_id}`);
    }
  } catch (error) {
    // Log error but don't fail the order creation process
    console.error('Error creating weight loss tracking:', error);
  }
};

/**
 * @desc    Get all orders for a user
 * @route   GET /api/v1/orders
 * @access  Private
 */
exports.get_orders = async_handler(async (req, res) => {
  const user_id = req.user.id;
  
  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  
  // Build query
  const query_obj = { user: user_id };
  
  // Filter by status if provided
  if (req.query.status) {
    // Handle special case for 'ongoing' status (includes pending, processing, shipped)
    if (req.query.status === 'ongoing') {
      query_obj.status = { $in: ['pending', 'processing', 'shipped'] };
    } else {
      // Handle direct status filters (delivered, cancelled, etc.)
      query_obj.status = req.query.status;
    }
  }
  
  // Search by product name or order number if search query is provided
  if (req.query.search) {
    const search_query = req.query.search.trim();
    
    // Create an OR query for product name and order number
    query_obj.$or = [
      // Search by order number (case-insensitive partial match)
      { order_number: { $regex: search_query, $options: 'i' } },
      // Search by product name (case-insensitive partial match)
      { 'items.name': { $regex: search_query, $options: 'i' } }
    ];
  }
  
  // Get total count for pagination info
  const total = await Order.countDocuments(query_obj);
  
  // Get orders with pagination
  const orders = await Order.find(query_obj)
    .select('order_number items.name items.quantity items.image total status payment.status createdAt')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
  
  // Calculate pagination info
  const total_pages = Math.ceil(total / limit);
  const has_next_page = page < total_pages;
  const has_prev_page = page > 1;
  
  res.status(200).json({
    success: true,
    count: orders.length,
    pagination: {
      total,
      total_pages,
      current_page: page,
      has_next_page,
      has_prev_page,
      limit
    },
    data: orders
  });
});

/**
 * @desc    Get a single order by ID
 * @route   GET /api/v1/orders/:id
 * @access  Private
 */
exports.get_order = async_handler(async (req, res) => {
  const order_id = req.params.id;
  const user_id = req.user.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  // Find order
  const order = await Order.findById(order_id);

  if (!order) {
    return res.status(404).json({
      success: false,
      message: 'Order not found'
    });
  }

  // Check if the order belongs to the user or if the user is an admin
  if (order.user.toString() !== user_id && !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to access this order'
    });
  }

  res.status(200).json({
    success: true,
    data: order
  });
});

/**
 * @desc    Cancel an order
 * @route   PUT /api/v1/orders/:id/cancel
 * @access  Private
 */
exports.cancel_order = async_handler(async (req, res) => {
  const order_id = req.params.id;
  const user_id = req.user.id;
  const { reason } = req.body;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  // Find order
  const order = await Order.findById(order_id);

  if (!order) {
    return res.status(404).json({
      success: false,
      message: 'Order not found'
    });
  }

  // Check if the order belongs to the user or if the user is an admin
  if (order.user.toString() !== user_id && !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to cancel this order'
    });
  }

  // Check if the order can be cancelled
  if (order.status === 'delivered' || order.status === 'cancelled') {
    return res.status(400).json({
      success: false,
      message: `Order cannot be cancelled because it is already ${order.status}`
    });
  }

  // Start a transaction
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Update order status
    order.status = 'cancelled';
    order.cancelled_at = new Date();
    order.cancelled_reason = reason || 'Cancelled by user';
    
    // If payment was completed, set refund status to pending
    if (order.payment.status === 'completed') {
      order.refund_status = 'pending';
    }
    
    await order.save({ session });

    // Refund Hilop coins if they were used
    if (order.hilop_coins_used > 0) {
      const user = await User.findById(user_id);
      user.hilop_coins += order.hilop_coins_used;
      await user.save({ session });
    }

    // Commit the transaction
    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully',
      data: {
        order_id: order._id,
        order_number: order.order_number,
        status: order.status,
        refund_status: order.refund_status
      }
    });
  } catch (error) {
    // Abort transaction on error
    await session.abortTransaction();
    session.endSession();
    
    console.error('Order cancellation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error cancelling order',
      error: error.message
    });
  }
});

/**
 * @desc    Update order status (Admin only)
 * @route   PUT /api/v1/orders/:id/status
 * @access  Private/Admin
 */
exports.update_order_status = async_handler(async (req, res) => {
  const order_id = req.params.id;
  const { status, tracking_number, estimated_delivery_date, admin_notes } = req.body;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  // Find order
  const order = await Order.findById(order_id);

  if (!order) {
    return res.status(404).json({
      success: false,
      message: 'Order not found'
    });
  }

  // Check if the status is valid
  const valid_statuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (status && !valid_statuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid status'
    });
  }

  // Update order
  if (status) order.status = status;
  if (tracking_number) order.tracking_number = tracking_number;
  if (estimated_delivery_date) order.estimated_delivery_date = estimated_delivery_date;
  if (admin_notes) order.admin_notes = admin_notes;

  // If cancelling the order, set cancelled_at
  if (status === 'cancelled' && order.status !== 'cancelled') {
    order.cancelled_at = new Date();
    order.cancelled_reason = 'Cancelled by admin';
    
    // If payment was completed, set refund status to pending
    if (order.payment.status === 'completed') {
      order.refund_status = 'pending';
    }
  }

  await order.save();

  res.status(200).json({
    success: true,
    message: 'Order updated successfully',
    data: {
      order_id: order._id,
      order_number: order.order_number,
      status: order.status
    }
  });
});

/**
 * @desc    Track order shipping status
 * @route   GET /api/v1/orders/:id/track
 * @access  Private
 */
exports.track_order_shipping = async_handler(async (req, res) => {
  const order_id = req.params.id;
  const user_id = req.user.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  try {
    // Find order
    const order = await Order.findById(order_id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check if the order belongs to the user or if the user is an admin
    if (order.user.toString() !== user_id && !req.user.is_admin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this order'
      });
    }

    // Check if order has shipping information
    if (!order.shipping || !order.shipping.waybill) {
      return res.status(400).json({
        success: false,
        message: 'No shipping information available for this order'
      });
    }

    // Get tracking information from Delhivery
    const tracking_info = await delhiveryService.track_order(order.shipping.waybill);
    
    if (!tracking_info.success) {
      return res.status(500).json({
        success: false,
        message: 'Error retrieving tracking information',
        error: tracking_info.message || 'Unknown error'
      });
    }

    // Update order shipping status in our database if it has changed
    if (tracking_info.status && tracking_info.status !== order.shipping.status) {
      order.shipping.status = tracking_info.status;
      order.shipping.status_code = tracking_info.status_code || '';
      order.shipping.status_details = tracking_info.status_description || '';
      order.shipping.status_date = new Date();
      
      // Update order status based on shipping status
      if (tracking_info.status_code === 'DL') {
        order.status = 'delivered';
      } else if (tracking_info.status_code === 'OFD') {
        order.status = 'shipped';
      } else if (tracking_info.status_code === 'PKD' || tracking_info.status_code === 'DPC' || tracking_info.status_code === 'INT') {
        order.status = 'processing';
      }
      
      await order.save();
    }

    // Return tracking information
    res.status(200).json({
      success: true,
      data: {
        order_number: order.order_number,
        tracking_number: order.shipping.waybill,
        provider: order.shipping.provider,
        status: tracking_info.status || order.shipping.status,
        status_code: tracking_info.status_code || order.shipping.status_code,
        status_details: tracking_info.status_description || order.shipping.status_details,
        status_date: tracking_info.status_date || order.shipping.status_date,
        estimated_delivery_date: order.estimated_delivery_date,
        tracking_url: order.shipping.tracking_url || `https://track.delhivery.com/p/${order.shipping.waybill}`,
        checkpoints: tracking_info.checkpoints || [],
        last_location: tracking_info.last_location || ''
      }
    });
  } catch (error) {
    console.error('Order tracking error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error tracking order',
      error: error.message
    });
  }
});

/**
 * @desc    Download order invoice
 * @route   GET /api/v1/orders/:id/invoice
 * @access  Private
 */
exports.download_invoice = async_handler(async (req, res) => {
  const order_id = req.params.id;
  const user_id = req.user.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  try {
    // Find order with populated items and shipping address
    const order = await Order.findById(order_id)
      .populate({
        path: 'user',
        select: 'name email mobile_number addresses'
      });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check if the order belongs to the user or if the user is an admin
    if (order.user._id.toString() !== user_id && !req.user.is_admin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this order'
      });
    }

    // Check if order has items
    if (!order.items || order.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot generate invoice for an order with no items'
      });
    }

    // Determine if this is a mobile app request based on user agent
    const userAgent = req.headers['user-agent'] || '';
    const isMobileApp = userAgent.includes('okhttp') || 
                       userAgent.includes('Dart') || 
                       userAgent.includes('Flutter') || 
                       userAgent.includes('ReactNative');

    // Set appropriate response headers based on client
    res.setHeader('Content-Type', 'application/pdf');
    
    if (isMobileApp) {
      // For mobile apps, inline display might work better
      res.setHeader('Content-Disposition', `inline; filename="invoice-${order.order_number}.pdf"`);
    } else {
      // For web browsers, use attachment to force download
      res.setHeader('Content-Disposition', `attachment; filename="invoice-${order.order_number}.pdf"`);
    }

    // Add cache control headers to prevent caching issues
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
      // Generate the invoice and pipe it directly to the response
      await generateInvoice(order, res);
    } catch (error) {
      console.error('Invoice generation error:', error);
      // If headers haven't been sent yet, send an error response
      if (!res.headersSent) {
        return res.status(500).json({
          success: false,
          message: 'Error generating invoice',
          error: error.message
        });
      } else {
        // If headers were already sent, we can't send a JSON response
        // Try to end the response to prevent hanging
        try {
          res.end();
        } catch (endError) {
          console.error('Error ending response after invoice generation failure:', endError);
        }
      }
    }
  } catch (error) {
    console.error('Order invoice error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error processing invoice request',
      error: error.message
    });
  }
});
