/**
 * Trending Product routes
 * Defines API endpoints for trending products
 */
const express = require('express');
const { body } = require('express-validator');
const controller = require('./trending_product.controller');
const { protect, authorize } = require('../../../middleware/auth');

const router = express.Router();

/**
 * @api {get} /api/v1/trending-products Get all trending products
 * @apiDescription Get a list of all trending products
 * @apiName GetTrendingProducts
 * @apiGroup TrendingProduct
 * @apiSuccess {Object[]} data List of trending products
 * @apiSuccess {Number} count Total number of trending products
 */
router.get('/', controller.list);

/**
 * @api {post} /api/v1/trending-products Create trending product
 * @apiDescription Add a product to trending products
 * @apiName CreateTrendingProduct
 * @apiGroup TrendingProduct
 * @apiPermission admin
 */
/**
 * @api {post} /api/v1/trending-products Set trending products
 * @apiDescription Replace the trending products list with the given array (order matters)
 * @apiName SetTrendingProducts
 * @apiGroup TrendingProduct
 * @apiPermission admin
 * @apiParam {Array} product_ids Array of product ObjectIds in trending order
 */
router.post(
  '/',
  protect,
  authorize('admin'),
  [
    body('product_ids')
      .isArray({ min: 1 })
      .withMessage('product_ids must be a non-empty array'),
    body('product_ids.*')
      .isMongoId()
      .withMessage('Each product_id must be a valid MongoDB ObjectId')
  ],
  controller.create
);


/**
 * @api {delete} /api/v1/trending-products/:id Delete trending product
 * @apiDescription Remove a product from trending products
 * @apiName DeleteTrendingProduct
 * @apiGroup TrendingProduct
 * @apiPermission admin
 */
router.delete(
  '/:id',
  protect,
  authorize('admin'),
  controller.remove
);

module.exports = router;
