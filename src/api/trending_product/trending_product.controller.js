/**
 * Trending Product controller
 * Handles API requests for trending products
 */
const TrendingProduct = require('./trending_product.model');
const Product = require('../product/product.model');
const mongoose = require('mongoose');
const { validationResult } = require('express-validator');

/**
 * Get all trending products
 * @public
 */
exports.list = async (req, res, next) => {
  try {
    const trending_products = await TrendingProduct.find({ is_active: true })
      .sort({ _id: 1 })
      .populate({
        path: 'product',
        select: 'name images for price category is_active'
      })
      .lean();
    
    res.json({
      success: true,
      data: trending_products,
      count: trending_products.length
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Create new trending product
 * @public
 */
// Accepts an array of product_ids, replaces the trending list in order
exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        success: false, 
        errors: errors.array() 
      });
    }
    const { product_ids } = req.body;
    if (!Array.isArray(product_ids) || product_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'product_ids must be a non-empty array'
      });
    }
    // Validate all product IDs exist
    const found_products = await Product.find({ _id: { $in: product_ids } }).select('_id');
    if (found_products.length !== product_ids.length) {
      return res.status(404).json({
        success: false,
        message: 'One or more products not found'
      });
    }
    // Clear old trending list
    await TrendingProduct.deleteMany({});
    // Insert new trending products in order
    const trending_docs = product_ids.map(pid => ({ product: pid, is_active: true }));
    const trending_products = await TrendingProduct.insertMany(trending_docs);
    res.status(201).json({
      success: true,
      data: trending_products,
      message: 'Trending products updated successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete trending product
 * @public
 */
exports.remove = async (req, res, next) => {
  try {
    const trending_product_id = req.params.id;
    
    if (!mongoose.Types.ObjectId.isValid(trending_product_id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid trending product ID'
      });
    }

    const trending_product = await TrendingProduct.findByIdAndDelete(trending_product_id);
    
    if (!trending_product) {
      return res.status(404).json({
        success: false,
        message: 'Trending product not found'
      });
    }

    res.json({
      success: true,
      message: 'Trending product removed successfully'
    });
  } catch (error) {
    next(error);
  }
};
