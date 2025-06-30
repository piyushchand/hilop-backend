/**
 * Cart Routes
 * Routes for cart operations
 */
const express = require('express');
const { check } = require('express-validator');
const { 
  get_cart,
  add_to_cart,
  update_cart_item,
  remove_from_cart,
  clear_cart,
  toggle_use_coins,
  apply_cart_plan,
  get_cart_count,
  get_purchased_products
} = require('./cart.controller');
const { protect } = require('../../../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);

// Routes
router.get('/purchased-products', get_purchased_products);

router.route('/')
  .get(get_cart)
  .post([
    check('product_id')
      .not().isEmpty()
      .withMessage('Product ID is required')
      .isMongoId()
      .withMessage('Invalid product ID format'),
    check('quantity')
      .not().isEmpty()
      .withMessage('Quantity is required')
      .isInt({ min: 1 })
      .withMessage('Quantity must be at least 1')
  ], add_to_cart)
  .delete(clear_cart);

router.route('/count')
  .get(get_cart_count);

router.route('/coins')
  .put([
    check('use_coins')
      .isBoolean()
      .withMessage('use_coins must be a boolean value')
  ], toggle_use_coins);

router.route('/plan')
  .put([
    check('plan_id')
      .optional({ nullable: true })
      .isMongoId()
      .withMessage('Invalid plan ID format')
  ], apply_cart_plan);

router.route('/:product_id')
  .put([
    check('quantity')
      .not().isEmpty()
      .withMessage('Quantity is required')
      .isInt({ min: 1 })
      .withMessage('Quantity must be at least 1')
  ], update_cart_item)
  .delete(remove_from_cart);

module.exports = router;
