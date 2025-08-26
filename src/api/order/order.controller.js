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
const refundService = require('../../../utils/refundService');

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
    
    await order_service.clear_user_cart(user_id, session);

    await session.commitTransaction();
    session.endSession();

    // Process post-order tasks
    await order_service.process_post_order_tasks(order, user_id);
     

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
    .select('order_number items.name items.price items.quantity items.image total subtotal hilop_coins_discount coupon_discount plan_discount plan status payment.status createdAt')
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
 * @desc    Cancel an order with Delhivery cancellation and refund processing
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
    const cancellation_result = {
      delhivery_cancelled: false,
      refund_processed: false,
      coins_restored: false,
      errors: []
    };

    // Step 1: Cancel Delhivery order if it has shipping information
    if (order.shipping && order.shipping.waybill) {
      try {
        console.log(`Cancelling Delhivery order with waybill: ${order.shipping.waybill}`);
        const delhivery_response = await delhiveryService.cancel_order(order.shipping.waybill);
        
        if (delhivery_response.success) {
          cancellation_result.delhivery_cancelled = true;
          // Update shipping status in order
          order.shipping.status = 'cancelled';
          order.shipping.status_date = new Date();
          order.shipping.cancellation_details = {
            cancelled_at: delhivery_response.cancellation_time,
            message: delhivery_response.message
          };
          console.log(`Delhivery order cancelled successfully: ${order.shipping.waybill}`);
        } else {
          cancellation_result.errors.push(`Delhivery cancellation failed: ${delhivery_response.message}`);
        }
      } catch (delhivery_error) {
        console.error('Delhivery cancellation error:', delhivery_error);
        cancellation_result.errors.push(`Delhivery cancellation error: ${delhivery_error.message}`);
      }
    } else {
      console.log('No Delhivery waybill found, skipping shipping cancellation');
    }

    // Step 2: Process refund for paid orders
    if (order.payment.status === 'completed' || order.hilop_coins_used > 0) {
      try {
        const refund_reason = reason || 'Order cancelled by user';
        const refund_response = await refundService.process_full_refund(order, refund_reason, session);
        
        if (refund_response.success) {
          cancellation_result.refund_processed = true;
          if (refund_response.coins_restored > 0) {
            cancellation_result.coins_restored = true;
          }
          console.log(`Refund processed successfully for order: ${order.order_number}`);
        } else {
          cancellation_result.errors.push(`Refund processing failed: ${refund_response.message}`);
          // Set refund status to failed if refund processing failed
          order.refund_status = 'failed';
        }
      } catch (refund_error) {
        console.error('Refund processing error:', refund_error);
        cancellation_result.errors.push(`Refund processing error: ${refund_error.message}`);
        order.refund_status = 'failed';
      }
    } else {
      // For COD orders or orders without payment, just restore coins if any
      if (order.hilop_coins_used > 0) {
        try {
          const coins_response = await refundService.restore_coins_only(order, session);
          if (coins_response.success) {
            cancellation_result.coins_restored = true;
          }
        } catch (coins_error) {
          console.error('Coins restoration error:', coins_error);
          cancellation_result.errors.push(`Coins restoration error: ${coins_error.message}`);
        }
      }
      order.refund_status = 'not_applicable';
    }

    // Step 3: Update order status
    order.status = 'cancelled';
    order.cancelled_at = new Date();
    order.cancelled_reason = reason || 'Cancelled by user';
    
    // Save the order with all updates
    await order.save({ session });

    // Commit the transaction
    await session.commitTransaction();
    session.endSession();

    // Prepare response
    const response_data = {
      order_id: order._id,
      order_number: order.order_number,
      status: order.status,
      cancelled_at: order.cancelled_at,
      refund_status: order.refund_status,
      cancellation_details: {
        delhivery_cancelled: cancellation_result.delhivery_cancelled,
        refund_processed: cancellation_result.refund_processed,
        coins_restored: cancellation_result.coins_restored
      }
    };

    // Include errors if any (but still return success if order was cancelled)
    if (cancellation_result.errors.length > 0) {
      response_data.warnings = cancellation_result.errors;
    }

    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully',
      data: response_data
    });

  } catch (error) {
    // Abort transaction on error
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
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
 * @desc    Get refund status for an order
 * @route   GET /api/v1/orders/:id/refund-status
 * @access  Private
 */
exports.get_refund_status = async_handler(async (req, res) => {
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

    // Get refund status using the refund service
    const refund_info = await refundService.get_refund_status(order_id);

    res.status(200).json({
      success: true,
      data: refund_info
    });
  } catch (error) {
    console.error('Get refund status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error retrieving refund status',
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
  const { status, estimated_delivery_date, admin_notes } = req.body;
  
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
      order.shipping.status = tracking_info.status || '';
      order.shipping.status_details = tracking_info.status_description || '';
      order.shipping.status_date = new Date();
      
      // Update order status based on shipping status
      if (tracking_info.status === 'DL') {
        order.status = 'delivered';
      } else if (tracking_info.status === 'Dispatched') {
        order.status = 'shipped';
      } else if (tracking_info.status === 'Manifested' || tracking_info.status === 'Not Picked' || 
                 tracking_info.status === 'In Transit' || tracking_info.status === 'Pending') {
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
        status_details: tracking_info.status_description || order.shipping.status_details,
        status_date: tracking_info.status_date || order.shipping.status_date,
        estimated_delivery_date: order.estimated_delivery_date,
        tracking_url: `https://www.delhivery.com/track-v2/package/${order.shipping.waybill}`,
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
 * @desc    Get all orders (Admin only)
 * @route   GET /api/v1/admin/orders
 * @access  Private/Admin
 */
exports.admin_get_orders = async_handler(async (req, res) => {
  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  
  // Build match stage for aggregation pipeline
  const match_stage = {};
  
  // Filter by status if provided
  if (req.query.status) {
    match_stage.status = req.query.status;
  }
  
  // Filter by payment status if provided
  if (req.query.payment_status) {
    match_stage['payment.status'] = req.query.payment_status;
  }
  
  // Filter by date range if provided
  if (req.query.start_date || req.query.end_date) {
    match_stage.createdAt = {};
    
    if (req.query.start_date) {
      // Convert start_date string to Date object
      const start_date = new Date(req.query.start_date);
      match_stage.createdAt.$gte = start_date;
    }
    
    if (req.query.end_date) {
      // Convert end_date string to Date object
      const end_date = new Date(req.query.end_date);
      match_stage.createdAt.$lte = end_date;
    }
  }
  
  // Create pipeline stages
  const pipeline = [
    // Lookup user information
    {
      $lookup: {
        from: 'users',
        localField: 'user',
        foreignField: '_id',
        as: 'user_info'
      }
    },
    // Unwind the user_info array (converts it from array to object)
    {
      $unwind: {
        path: '$user_info',
        preserveNullAndEmptyArrays: true
      }
    }
  ];
  
  // Filter by customer name if provided
  if (req.query.customer_name) {
    const customerNameQuery = req.query.customer_name.trim();
    pipeline.push({
      $match: {
        'user_info.name': { $regex: customerNameQuery, $options: 'i' }
      }
    });
  }
  
  // Filter by customer mobile number if provided
  if (req.query.customer_mobile) {
    const customerMobileQuery = req.query.customer_mobile.trim();
    pipeline.push({
      $match: {
        'user_info.mobile_number': { $regex: customerMobileQuery, $options: 'i' }
      }
    });
  }
  
  // Add search conditions if search query is provided
  if (req.query.search) {
    const search_query = req.query.search.trim();
    
    // Add search match stage after user lookup
    pipeline.push({
      $match: {
        $or: [
          // Search by order number
          { order_number: { $regex: search_query, $options: 'i' } },
          // Search by product name
          { 'items.name': { $regex: search_query, $options: 'i' } },
          // Search by customer name
          { 'user_info.name': { $regex: search_query, $options: 'i' } },
          // Search by customer email
          { 'user_info.email': { $regex: search_query, $options: 'i' } }
        ]
      }
    });
  }
  
  // Add the initial match stage (for filters) to the beginning of the pipeline
  if (Object.keys(match_stage).length > 0) {
    pipeline.unshift({ $match: match_stage });
  }
  
  // Add count stage to get total documents for pagination
  const countPipeline = [...pipeline];
  countPipeline.push({ $count: 'total' });
  
  // Execute count pipeline
  const countResult = await Order.aggregate(countPipeline);
  const total = countResult.length > 0 ? countResult[0].total : 0;
  
  // Handle sorting
  const sortStage = {};
  if (req.query.sort_field) {
    // Default sort order is ascending (1)
    const sortOrder = req.query.sort_order === 'desc' ? -1 : 1;
    
    // Handle special case for nested fields
    if (req.query.sort_field === 'user.name') {
      sortStage['user_info.name'] = sortOrder;
    } else if (req.query.sort_field === 'payment.status') {
      sortStage['payment.status'] = sortOrder;
    } else {
      sortStage[req.query.sort_field] = sortOrder;
    }
  } else {
    // Default sort by creation date (newest first)
    sortStage.createdAt = -1;
  }
  
  // Add pagination and projection stages to the main pipeline
  pipeline.push(
    // Sort based on sort parameters
    { $sort: sortStage },
    // Skip for pagination
    { $skip: skip },
    // Limit results
    { $limit: limit },
    // Project only needed fields
    {
      $project: {
        _id: 1,
        order_number: 1,
        items: 1,
        total: 1,
        status: 1,
        payment: 1,
        createdAt: 1,
        refund_status: 1,
        user: {
          _id: '$user_info._id',
          name: '$user_info.name',
          email: '$user_info.email',
          mobile_number: '$user_info.mobile_number'
        }
      }
    }
  );
  
  // Execute main pipeline
  const orders = await Order.aggregate(pipeline);
  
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
 * @desc    Get a single order by ID (Admin only)
 * @route   GET /api/v1/admin/orders/:id
 * @access  Private/Admin
 */
exports.admin_get_order = async_handler(async (req, res) => {
  const order_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  // Find order with populated user information
  const order = await Order.findById(order_id)
    .populate({
      path: 'user',
      select: 'name email mobile_number'
    });

  if (!order) {
    return res.status(404).json({
      success: false,
      message: 'Order not found'
    });
  }

  res.status(200).json({
    success: true,
    data: order
  });
});

/**
 * @desc    Delete an order (Admin only)
 * @route   DELETE /api/v1/orders/admin/:id
 * @access  Private/Admin
 */
exports.admin_delete_order = async_handler(async (req, res) => {
  const order_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  // Start a transaction
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Find the order
    const order = await Order.findById(order_id);
    
    if (!order) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }
    
    // Delete the order
    await Order.findByIdAndDelete(order_id, { session });

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: 'Order deleted successfully'
    });
  } catch (error) {
    // Check if the session is still active before attempting to abort
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    session.endSession();
    
    console.error('Order deletion error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting order',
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
      })
      .populate({
        path: 'items.product',
        select: 'name label price images'
      });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check if the order belongs to the user or if the user is an admin
    // Admin users can download any invoice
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

    // Set response headers for PDF content
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${order.order_number}.pdf"`);
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
      // Generate and stream the PDF invoice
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

/**
 * @desc    Edit order details (Admin only)
 * @route   PUT /api/v1/orders/admin/:id/edit
 * @access  Private/Admin
 */
exports.admin_edit_order = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const order_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  // Start a transaction
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Find the order
    const order = await Order.findById(order_id).session(session);
    
    if (!order) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Store original values for comparison
    const original_status = order.status;
    const original_total = order.total;
    const original_coins_used = order.hilop_coins_used;
    
    // Extract fields from request body
    const {
      status,
      payment,
      shipping_address,
      shipping,
      estimated_delivery_date,
      subtotal,
      shipping_fee,
      tax,
      hilop_coins_used,
      hilop_coins_discount,
      plan_discount,
      total,
      refund_status,
      shipment_details
    } = req.body;

    // Update order fields if provided
    if (status !== undefined) {
      order.status = status;
      
      // Handle status-specific logic
      if (status === 'cancelled' && original_status !== 'cancelled') {
        order.cancelled_at = new Date();
        order.cancelled_reason = 'Cancelled by admin';
        
        // If payment was completed, set refund status to pending
        if (order.payment.status === 'completed') {
          order.refund_status = 'pending';
        }
      }
    }

    // Update payment information
    if (payment) {
      if (payment.method !== undefined) {
        order.payment.method = payment.method;
      }
      if (payment.status !== undefined) {
        order.payment.status = payment.status;
      }
    }

    // Update shipping address and sync with Delhivery if changed
    let address_changed = false;
    const original_address = { ...order.shipping_address };
    
    if (shipping_address) {
      Object.keys(shipping_address).forEach(key => {
        if (shipping_address[key] !== undefined && shipping_address[key] !== order.shipping_address[key]) {
          order.shipping_address[key] = shipping_address[key];
          address_changed = true;
        }
      });
    }

    // Update shipping information (Delhivery status)
    if (shipping && shipping.status !== undefined) {
      if (!order.shipping) {
        order.shipping = {};
      }
      order.shipping.status = shipping.status;
      order.shipping.status_date = new Date();
      
      // If status is set to delivered, also update the main order status if it's not already delivered
      if (shipping.status === 'delivered' && order.status !== 'delivered') {
        order.status = 'delivered';
      }
    }

    // Update delivery information
    if (estimated_delivery_date !== undefined) {
      order.estimated_delivery_date = estimated_delivery_date;
    }

    // Update financial fields
    if (subtotal !== undefined) {
      order.subtotal = subtotal;
    }
    if (shipping_fee !== undefined) {
      order.shipping_fee = shipping_fee;
    }
    if (tax !== undefined) {
      order.tax = tax;
    }
    if (hilop_coins_used !== undefined) {
      order.hilop_coins_used = hilop_coins_used;
    }
    if (hilop_coins_discount !== undefined) {
      order.hilop_coins_discount = hilop_coins_discount;
    }
    if (plan_discount !== undefined) {
      order.plan_discount = plan_discount;
    }
    if (total !== undefined) {
      order.total = total;
    }

    // Update refund status
    if (refund_status !== undefined) {
      order.refund_status = refund_status;
    }

    // Update shipment details
    let shipment_changed = false;
    if (shipment_details) {
      if (!order.shipment_details) {
        order.shipment_details = {};
      }
      
      if (shipment_details.weight !== undefined) {
        const newWeight = parseFloat(shipment_details.weight) || 0;
        if (order.shipment_details.weight !== newWeight) {
          order.shipment_details.weight = newWeight;
          shipment_changed = true;
        }
      }
      
      if (shipment_details.length !== undefined) {
        const newLength = parseFloat(shipment_details.length) || 0;
        if (order.shipment_details.length !== newLength) {
          order.shipment_details.length = newLength;
          shipment_changed = true;
        }
      }
      
      if (shipment_details.width !== undefined) {
        const newWidth = parseFloat(shipment_details.width) || 0;
        if (order.shipment_details.width !== newWidth) {
          order.shipment_details.width = newWidth;
          shipment_changed = true;
        }
      }
      
      if (shipment_details.height !== undefined) {
        const newHeight = parseFloat(shipment_details.height) || 0;
        if (order.shipment_details.height !== newHeight) {
          order.shipment_details.height = newHeight;
          shipment_changed = true;
        }
      }
    }

    // Handle coin adjustments if coins used changed
    if (hilop_coins_used !== undefined && hilop_coins_used !== original_coins_used) {
      const coin_difference = hilop_coins_used - original_coins_used;
      
      // Update user's coin balance
      const user = await User.findById(order.user).session(session);
      if (user) {
        // If coins used increased, deduct more coins from user
        // If coins used decreased, refund coins to user
        user.hilop_coins -= coin_difference;
        
        // Ensure coins don't go negative
        if (user.hilop_coins < 0) {
          await session.abortTransaction();
          session.endSession();
          return res.status(400).json({
            success: false,
            message: 'Insufficient coins in user account for this adjustment'
          });
        }
        
        await user.save({ session });
      }
    }

    // Save the updated order
    await order.save({ session });

    await session.commitTransaction();
    session.endSession();

    // Update Delhivery order if shipping address or shipment details changed and order has waybill
    if ((address_changed || shipment_changed) && order.shipping.waybill) {
      try {
        console.log(`Updating Delhivery order for waybill: ${order.shipping.waybill}`);
        
        const delhivery_update_data = {
          waybill: order.shipping.waybill,
          name: order.shipping_address.name,
          phone: order.shipping_address.phone_number,
          add: order.shipping_address.address
        };
        
        // Add shipment dimensions if they exist
        if (order.shipment_details) {
          if (order.shipment_details.weight) {
            delhivery_update_data.weight = order.shipment_details.weight;
          }
          if (order.shipment_details.length) {
            delhivery_update_data.shipment_length = order.shipment_details.length;
          }
          if (order.shipment_details.width) {
            delhivery_update_data.shipment_width = order.shipment_details.width;
          }
          if (order.shipment_details.height) {
            delhivery_update_data.shipment_height = order.shipment_details.height;
          }
        }
        
        const delhivery_response = await delhiveryService.update_order(delhivery_update_data);
        
        if (delhivery_response && delhivery_response.success) {
          console.log(`Successfully updated Delhivery order: ${order.shipping.waybill}`);
        } else {
          console.error(`Failed to update Delhivery order: ${order.shipping.waybill}`, delhivery_response);
        }
      } catch (delhivery_error) {
        console.error('Error updating Delhivery order:', delhivery_error);
      }
    }

    // Populate the order for response
    const updated_order = await Order.findById(order_id)
      .populate('user', 'name email mobile_number')
      .populate('items.product', 'name images')
      .select('-__v');

    res.status(200).json({
      success: true,
      message: 'Order updated successfully',
      data: updated_order
    });
  } catch (error) {
    // Check if the session is still active before attempting to abort
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    session.endSession();
    
    console.error('Admin edit order error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating order',
      error: error.message
    });
  }
});
