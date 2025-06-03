/**
 * Cart Controller
 * Handles cart operations like add, update, remove items and get cart
 */
const { validationResult } = require('express-validator');
const Cart = require('./cart.model');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose');
const coin_service = require('../coin/coin_service');

/**
 * @desc    Get user's cart with product details
 * @route   GET /api/v1/cart
 * @access  Private
 */
exports.get_cart = async_handler(async (req, res) => {
  // Find user's cart or create a new one if it doesn't exist
  let cart = await Cart.findOne({ user: req.user.id }).populate({
    path: 'items.product',
    select: 'name images price category is_active'
  });

  if (!cart) {
    cart = await Cart.create({
      user: req.user.id,
      items: []
    });
  }

  // Get user to check available coins
  const user = await User.findById(req.user.id).select('hilop_coins');
  const available_coins = user.hilop_coins || 0;

  // Calculate total price and handle inactive products
  let subtotal = 0;
  const cart_items = cart.items.map(item => {
    const product = item.product;
    
    // Skip inactive products
    if (!product || !product.is_active) {
      return null;
    }
    
    const item_price = product.price.final_price * item.quantity;
    subtotal += item_price;
    
    return {
      product_id: product._id,
      name: product.name,
      price: product.price,
      images: product.images,
      category: product.category,
      quantity: item.quantity,
      item_total: item_price
    };
  }).filter(item => item !== null);

  // Calculate discount from coins if enabled using the new coin range system
  let coin_discount_result = await coin_service.calculate_coin_discount(
    req.user.id,
    subtotal,
    cart.use_coins
  );
  
  const coins_used = coin_discount_result.coins_used;
  const coin_discount = coin_discount_result.discount_amount;
  const discount_percentage = coin_discount_result.discount_percentage;

  // Get coupon discount if a coupon is applied
  let coupon_discount = 0;
  if (cart.coupon) {
    coupon_discount = cart.coupon.discount_amount;
  }

  // Calculate final total with both coin and coupon discounts
  const total_price = Math.max(0, subtotal - coin_discount - coupon_discount);

  res.status(200).json({
    success: true,
    data: {
      items: cart_items,
      subtotal: subtotal,
      available_coins: available_coins,
      use_coins: cart.use_coins,
      coins_used: coins_used,
      coin_discount: coin_discount,
      discount_percentage: discount_percentage,
      coupon: cart.coupon,
      coupon_discount: coupon_discount,
      total_price: total_price,
      item_count: cart_items.length
    }
  });
});

/**
 * @desc    Add item to cart
 * @route   POST /api/v1/cart
 * @access  Private
 */
exports.add_to_cart = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { product_id, quantity } = req.body;
  
  // Check if product exists and is active
  const product = await Product.findOne({ _id: product_id, is_active: true });
  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found or is inactive'
    });
  }

  // Find user's cart or create a new one
  let cart = await Cart.findOne({ user: req.user.id });
  if (!cart) {
    cart = await Cart.create({
      user: req.user.id,
      items: []
    });
  }

  // Check if product already exists in cart
  const item_index = cart.items.findIndex(item => 
    item.product.toString() === product_id
  );

  if (item_index > -1) {
    // Update quantity if product already in cart
    cart.items[item_index].quantity += quantity;
  } else {
    // Add new item to cart
    cart.items.push({
      product: product_id,
      quantity: quantity
    });
  }

  // Save cart
  await cart.save();

  res.status(200).json({
    success: true,
    message: 'Item added to cart',
    data: {
      cart_item_count: cart.items.length
    }
  });
});

/**
 * @desc    Update cart item quantity
 * @route   PUT /api/v1/cart/:product_id
 * @access  Private
 */
exports.update_cart_item = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { product_id } = req.params;
  const { quantity } = req.body;

  // Find user's cart
  const cart = await Cart.findOne({ user: req.user.id });
  if (!cart) {
    return res.status(404).json({
      success: false,
      message: 'Cart not found'
    });
  }

  // Find item in cart
  const item_index = cart.items.findIndex(item => 
    item.product.toString() === product_id
  );

  if (item_index === -1) {
    return res.status(404).json({
      success: false,
      message: 'Item not found in cart'
    });
  }

  // Update quantity
  cart.items[item_index].quantity = quantity;

  // Save cart
  await cart.save();

  res.status(200).json({
    success: true,
    message: 'Cart item updated',
    data: {
      product_id,
      quantity
    }
  });
});

/**
 * @desc    Remove item from cart
 * @route   DELETE /api/v1/cart/:product_id
 * @access  Private
 */
exports.remove_from_cart = async_handler(async (req, res) => {
  const { product_id } = req.params;

  // Find user's cart
  const cart = await Cart.findOne({ user: req.user.id });
  if (!cart) {
    return res.status(404).json({
      success: false,
      message: 'Cart not found'
    });
  }

  // Remove item from cart
  cart.items = cart.items.filter(item => 
    item.product.toString() !== product_id
  );

  // Save cart
  await cart.save();

  res.status(200).json({
    success: true,
    message: 'Item removed from cart',
    data: {
      cart_item_count: cart.items.length
    }
  });
});

/**
 * @desc    Clear cart
 * @route   DELETE /api/v1/cart
 * @access  Private
 */
exports.clear_cart = async_handler(async (req, res) => {
  // Find user's cart
  const cart = await Cart.findOne({ user: req.user.id });
  if (!cart) {
    return res.status(404).json({
      success: false,
      message: 'Cart not found'
    });
  }

  // Clear cart items
  cart.items = [];

  // Save cart
  await cart.save();

  res.status(200).json({
    success: true,
    message: 'Cart cleared'
  });
});

/**
 * @desc    Toggle using Hilop coins for discount
 * @route   PUT /api/v1/cart/coins
 * @access  Private
 */
exports.toggle_use_coins = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { use_coins } = req.body;

  // Find user's cart
  let cart = await Cart.findOne({ user: req.user.id });
  if (!cart) {
    cart = await Cart.create({
      user: req.user.id,
      items: []
    });
  }

  // Update use_coins flag
  cart.use_coins = use_coins;

  // Save cart
  await cart.save();

  res.status(200).json({
    success: true,
    message: `Hilop coins ${use_coins ? 'enabled' : 'disabled'} for checkout`,
    data: {
      use_coins: cart.use_coins
    }
  });
});

/**
 * @desc    Get cart item count
 * @route   GET /api/v1/cart/count
 * @access  Private
 */
exports.get_cart_count = async_handler(async (req, res) => {
  // Find user's cart
  const cart = await Cart.findOne({ user: req.user.id }).populate({
    path: 'items.product',
    select: 'is_active'
  });

  // If no cart found, return count as 0
  if (!cart) {
    return res.status(200).json({
      success: true,
      data: {
        count: 0
      }
    });
  }

  // Filter out items with inactive products
  const active_items = cart.items.filter(item => 
    item.product && item.product.is_active
  );

  // Calculate total quantity of all items in cart
  const total_quantity = active_items.reduce((total, item) => {
    return total + item.quantity;
  }, 0);

  res.status(200).json({
    success: true,
    data: {
      count: total_quantity
    }
  });
});
