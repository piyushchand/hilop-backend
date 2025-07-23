/**
 * Shipping Controller
 * Handles shipping label generation and pickup requests
 */
const mongoose = require('mongoose');
const async_handler = require('../../../middleware/async');
const delhiveryService = require('../../../utils/delhiveryService');
const Order = require('../order/order.model');
const { validationResult } = require('express-validator');

/**
 * @desc    Generate shipping label for an order
 * @route   GET /api/v1/shipping/label/:order_id
 * @access  Private/Admin
 */
exports.generate_shipping_label = async_handler(async (req, res) => {
  const order_id = req.params.order_id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(order_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order ID format'
    });
  }

  try {
    // Find the order
    const order = await Order.findById(order_id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check if the order has a waybill
    if (!order.shipping || !order.shipping.waybill) {
      return res.status(400).json({
        success: false,
        message: 'Order does not have a waybill assigned'
      });
    }

    // Generate shipping label using Delhivery service
    const label_response = await delhiveryService.generate_label(order.shipping.waybill);
    
    if (!label_response.success) {
      return res.status(400).json({
        success: false,
        message: 'Failed to generate shipping label',
        error: label_response.message
      });
    }

    // Update order with label information if not already present
    if (!order.shipping.label_url) {
      order.shipping.label_url = label_response.pdf_download_link;
      order.shipping.label_generated_at = new Date();
      await order.save();
    }

    res.status(200).json({
      success: true,
      message: 'Shipping label generated successfully',
      data: {
        order_id: order._id,
        order_number: order.order_number,
        waybill: order.shipping.waybill,
        wbn: label_response.wbn, // Waybill number from Delhivery response
        pdf_download_link: label_response.pdf_download_link, // S3 download URL
        pdf_encoding: label_response.pdf_encoding, // Base64 encoded PDF data
        packages_found: label_response.packages_found,
        label_generated_at: label_response.label_created_at
      }
    });
  } catch (error) {
    console.error('Shipping label generation error:', error);
    res.status(500).json({
      success: false,
      message: 'Error generating shipping label',
      error: error.message
    });
  }
});

/**
 * @desc    Create pickup request for orders
 * @route   POST /api/v1/shipping/pickup
 * @access  Private/Admin
 */
exports.create_pickup_request = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { order_ids, pickup_date, pickup_time, pickup_location } = req.body;
  
  // Validate order_ids
  if (!order_ids || !Array.isArray(order_ids) || order_ids.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'At least one order ID is required'
    });
  }
  
  // Validate pickup_date
  if (!pickup_date) {
    return res.status(400).json({
      success: false,
      message: 'Pickup date is required (format: YYYY-MM-DD)'
    });
  }
  
  // Validate pickup_date format
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(pickup_date)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid pickup date format. Use YYYY-MM-DD format'
    });
  }
  
  // Validate pickup_time format if provided
  if (pickup_time) {
    const timeRegex = /^\d{2}:\d{2}-\d{2}:\d{2}$/;
    if (!timeRegex.test(pickup_time)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pickup time format. Use HH:MM-HH:MM format (e.g., 14:00-18:00)'
      });
    }
  }

  try {
    // Validate all order IDs are valid MongoDB ObjectIds
    const invalid_ids = order_ids.filter(id => !mongoose.Types.ObjectId.isValid(id));
    if (invalid_ids.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID format',
        invalid_ids
      });
    }

    // Find all orders
    const orders = await Order.find({ _id: { $in: order_ids } });
    
    // Check if all orders were found
    if (orders.length !== order_ids.length) {
      const found_ids = orders.map(order => order._id.toString());
      const missing_ids = order_ids.filter(id => !found_ids.includes(id));
      
      return res.status(404).json({
        success: false,
        message: 'Some orders were not found',
        missing_ids
      });
    }

    // Check if all orders have waybills
    const orders_without_waybill = orders.filter(order => !order.shipping || !order.shipping.waybill);
    if (orders_without_waybill.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Some orders do not have waybills assigned',
        orders_without_waybill: orders_without_waybill.map(order => ({
          order_id: order._id,
          order_number: order.order_number
        }))
      });
    }

    // Extract waybills from orders
    const waybills = orders.map(order => order.shipping.waybill);

    // Create pickup request data
    const pickup_data = {
      waybills,
      pickup_date,
      pickup_time,
      pickup_location
    };

    // Create pickup request using Delhivery service
    const pickup_response = await delhiveryService.create_pickup(pickup_data);
    
    if (!pickup_response.success) {
      return res.status(400).json({
        success: false,
        message: 'Failed to create pickup request',
        error: pickup_response.message
      });
    }

    // Update all orders with pickup information
    await Promise.all(orders.map(async (order) => {
      order.shipping.pickup_id = pickup_response.pickup_id;
      order.shipping.pickup_scheduled_at = new Date();
      order.shipping.pickup_date = pickup_response.pickup_date;
      order.shipping.pickup_time = pickup_response.pickup_time;
      order.shipping.pickup_status = pickup_response.status;
      return order.save();
    }));

    res.status(200).json({
      success: true,
      message: 'Pickup request created successfully',
      data: {
        pickup_id: pickup_response.pickup_id,
        order_count: orders.length,
        orders: orders.map(order => ({
          order_id: order._id,
          order_number: order.order_number,
          waybill: order.shipping.waybill
        })),
        pickup_date: pickup_response.pickup_date,
        pickup_time: pickup_response.pickup_time,
        status: pickup_response.status
      }
    });
  } catch (error) {
    console.error('Pickup request error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating pickup request',
      error: error.message
    });
  }
});
