/**
 * Weight Loss Tracking Controller
 * Handles weight loss tracking operations
 */
const WeightLossTracking = require('./weight_loss_tracking.model');
const Order = require('../order/order.model');
const Product = require('../product/product.model');
const { PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { s3_client, s3_config } = require('../../../config/s3');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const async_handler = require('../../../middleware/async');

// Configure multer for memory storage (files will be in buffer)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
}).single('image');

/**
 * Upload middleware for handling file uploads
 */
const upload_middleware = (req, res, next) => {
  upload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ 
        success: false, 
        message: `Upload error: ${err.message}` 
      });
    } else if (err) {
      return res.status(400).json({ 
        success: false, 
        message: err.message 
      });
    }
    next();
  });
};



/**
 * Add a new tracking entry with image
 * @route POST /api/v1/weight-loss-tracking
 * @access Private
 */
const add_entry = async_handler(async (req, res) => {
  const user_id = req.user.id;
  
  // Validate image
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Image is required'
    });
  }
  
  // Find user's tracking record or create a new one
  let tracking = await WeightLossTracking.findOne({ user: user_id });
  
  if (!tracking) {
    // Create new tracking record if it doesn't exist
    tracking = await WeightLossTracking.create({
      user: user_id,
      entries: []
    });
  } else if (!tracking.active) {
    // Reactivate if it exists but is inactive
    tracking.active = true;
    await tracking.save();
  }
  
  // Upload image to S3
  const file = req.file;
  const timestamp = Date.now();
  const file_extension = path.extname(file.originalname);
  const key = `weight-loss-tracking/${user_id}/${timestamp}${file_extension}`;
  
  const params = {
    Bucket: s3_config.bucket,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype
  };
  
  try {
    // Upload to S3
    const command = new PutObjectCommand(params);
    await s3_client.send(command);
    
    // Create image URL
    const image_url = `https://${s3_config.bucket}.s3.${s3_config.region}.amazonaws.com/${key}`;
    
    // Add entry to tracking record
    const new_entry = {
      image_url,
      uploaded_at: new Date()
    };
    
    tracking.entries.push(new_entry);
    await tracking.save();
    
    res.status(201).json({
      success: true,
      message: 'Tracking entry added successfully',
      data: new_entry
    });
  } catch (error) {
    console.error('Error uploading to S3:', error);
    res.status(500).json({
      success: false,
      message: 'Error uploading image',
      error: error.message
    });
  }
});

/**
 * Get all tracking entries for a user
 * @route GET /api/v1/weight-loss-tracking
 * @access Private
 */
const get_tracking = async_handler(async (req, res) => {
  const user_id = req.user.id;
  
  const tracking = await WeightLossTracking.findOne({ user: user_id });
  
  if (!tracking) {
    return res.status(404).json({
      success: false,
      message: 'Weight loss tracking not found for this user'
    });
  }
  
  res.status(200).json({
    success: true,
    data: tracking
  });
});

/**
 * Delete a tracking entry
 * @route DELETE /api/v1/weight-loss-tracking/entries/:entry_id
 * @access Private
 */
const delete_entry = async_handler(async (req, res) => {
  const user_id = req.user.id;
  const { entry_id } = req.params;
  
  // Find user's tracking record
  const tracking = await WeightLossTracking.findOne({ user: user_id });
  
  if (!tracking) {
    return res.status(404).json({
      success: false,
      message: 'Weight loss tracking not found for this user'
    });
  }
  
  // Find the entry
  const entry = tracking.entries.id(entry_id);
  
  if (!entry) {
    return res.status(404).json({
      success: false,
      message: 'Entry not found'
    });
  }
  
  // Extract S3 key from the image URL
  const url = new URL(entry.image_url);
  const key = url.pathname.substring(1); // Remove leading slash
  
  try {
    // Delete from S3
    const params = {
      Bucket: s3_config.bucket,
      Key: key
    };
    
    const command = new DeleteObjectCommand(params);
    await s3_client.send(command);
    
    // Remove entry from tracking record
    tracking.entries.pull({ _id: entry_id });
    await tracking.save();
    
    res.status(200).json({
      success: true,
      message: 'Entry deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting from S3:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting entry',
      error: error.message
    });
  }
});

/**
 * Check if user has purchased and received weight loss products
 * @route GET /api/v1/weight-loss-tracking/eligibility
 * @access Private
 */
const check_eligibility = async_handler(async (req, res) => {
  const user_id = req.user.id;
  
  // Find orders that have been delivered to the user
  const delivered_orders = await Order.find({
    user: user_id,
    status: 'delivered',
    'payment.status': 'completed'
  }).populate({
    path: 'items.product',
    select: 'supports_progress_tracking name'
  });
  
  // Check if any of the delivered orders contain weight loss products
  let eligible = false;
  let eligible_products = [];
  
  for (const order of delivered_orders) {
    for (const item of order.items) {
      // Skip if product reference is null or undefined
      if (!item.product) continue;
      
      // Check if this product supports progress tracking
      if (item.product.supports_progress_tracking) {
        eligible = true;
        eligible_products.push({
          product_id: item.product._id,
          product_name: item.product.name,
          order_number: order.order_number,
          order_date: order.createdAt
        });
      }
    }
  }
  
  res.status(200).json({
    success: true,
    eligible: eligible,
    eligible_products: eligible_products
  });
});

module.exports = {
  upload_middleware,
  add_entry,
  get_tracking,
  delete_entry,
  check_eligibility
};
