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
const order_service = require('./order.service');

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

    // Process the order using the unified order service
    // Prepare parameters for order processing
    const orderParams = {
      user_id,
      cart,
      address,
      payment_info: {
        method: 'cod',
        status: 'pending'
      },
      coins_used: cart.use_coins ? user.hilop_coins : 0,
      coupon: cart.coupon,
      coupon_discount: cart.coupon ? cart.coupon.discount_amount : 0,
      notes,
      session
    };

    // Process the order using the unified service
    const order = await order_service.process_order(orderParams);
    
    // Add purchased products to user's purchased_products array
    const product_ids = order.items.map(item => item.product);
    await User.findByIdAndUpdate(
      user_id,
      { $addToSet: { purchased_products: { $each: product_ids } } },
      { session }
    );
    
    // Clear the user's cart
    await order_service.clear_user_cart(user_id, session);
    // Shipping order creation is now handled by the order service
    // No need to deduct coins or clear cart as these are handled by the order service

    // All database operations within the transaction are complete
    // Now we'll commit the transaction
    await session.commitTransaction();
    session.endSession();

    // Post-transaction operations are now handled by the order service
    // This includes:
    // - Creating medication reminders
    // - Updating treatment plan progress
    // - Creating prescriptions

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
    .select('order_number items.name items.price items.quantity items.image total status payment.status createdAt')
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
