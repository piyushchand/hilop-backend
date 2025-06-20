/**
 * Product Routes
 * Routes for product management operations
 */
const express = require('express');
const router = express.Router();
const product_controller = require('./product.controller');
const product_upload = require('./product.upload');
const { 
  create_product_validation, 
  update_product_validation,
  pagination_validation
} = require('./product.validator');
const { protect } = require('../../../middleware/auth');

// Admin middleware to check if user is an admin
const admin = (req, res, next) => {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Access denied: Admin privileges required'
    });
  }
  next();
};

// Public routes
router.get('/', pagination_validation, product_controller.get_products);
router.get('/:id', product_controller.get_product);

// Protected admin routes
router.post('/', protect, admin, create_product_validation, product_controller.create_product);
router.put('/:id', protect, admin, update_product_validation, product_controller.update_product);
router.delete('/:id', protect, admin, product_controller.delete_product);

// Product image upload route
router.post('/:product_id/images', protect, admin, product_upload.validate_product_id, product_upload.upload_product_images);

module.exports = router;
