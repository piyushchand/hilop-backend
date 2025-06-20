/**
 * Product Upload Controller
 * Handles product-specific image uploads to AWS S3
 */
const asyncHandler = require('../../../middleware/async');
const { S3Client, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const multer = require('multer');
const multerS3 = require('multer-s3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const mongoose = require('mongoose');

// Load environment variables
const s3_config = {
  region: process.env.AWS_REGION || 'ap-south-1',
  bucket: process.env.AWS_S3_BUCKET_NAME
};

// Create S3 client
const s3_client = new S3Client({
  region: s3_config.region,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

// File type validation - only allow images
const file_filter = (req, file, cb) => {
  const allowed_mime_types = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  
  if (allowed_mime_types.includes(file.mimetype)) {
    cb(null, true);
  } else {
    return cb(new Error('Invalid file type. Only JPEG, PNG, GIF, and WEBP files are allowed.'), false);
  }
};

// Configure multer for S3 upload to product-specific folder
const product_upload_config = (product_id) => multer({
  storage: multerS3({
    s3: s3_client,
    bucket: s3_config.bucket,
    metadata: function (req, file, cb) {
      cb(null, { fieldName: file.fieldname });
    },
    key: function (req, file, cb) {
      // Use the product_id to create a product-specific folder
      const product_folder = `product/${product_id}`;
      const file_name = `${uuidv4()}${path.extname(file.originalname)}`;
      const key = `${product_folder}/${file_name}`;
      
      // Store the key in the request for later use
      if (!req.uploaded_files) {
        req.uploaded_files = [];
      }
      
      req.uploaded_files.push({
        key: key,
        original_name: file.originalname,
        mime_type: file.mimetype,
        size: file.size,
        url: `https://${s3_config.bucket}.s3.${s3_config.region}.amazonaws.com/${key}`
      });
      
      cb(null, key);
    }
  }),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit for product images
  },
  fileFilter: file_filter
});

/**
 * Middleware to validate product ID
 */
const validate_product_id = (req, res, next) => {
  const { product_id } = req.params;
  
  if (!product_id || !mongoose.Types.ObjectId.isValid(product_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID format'
    });
  }
  
  next();
};

/**
 * @desc    Upload product images to S3 in product-specific folder
 * @route   POST /api/v1/products/:product_id/images
 * @access  Private/Admin
 */
exports.upload_product_images = asyncHandler(async (req, res) => {
  const { product_id } = req.params;
  
  // Create upload middleware for this specific product
  const upload = product_upload_config(product_id).array('images', 10); // Allow up to 10 images
  
  // Process the upload
  upload(req, res, function(err) {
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
    
    // Check if files were uploaded
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No files uploaded'
      });
    }
    
    // Return the uploaded files data
    const files_data = req.uploaded_files.map(file => ({
      key: file.key,
      url: file.url,
      original_name: file.original_name,
      mime_type: file.mime_type,
      size: file.size
    }));
    
    res.status(200).json({
      success: true,
      count: files_data.length,
      data: files_data
    });
  });
});

// Export the middleware
exports.validate_product_id = validate_product_id;
