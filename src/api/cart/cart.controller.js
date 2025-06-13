/**
 * Cart Controller
 * Handles cart operations like add, update, remove items and get cart
 */
const { validationResult } = require('express-validator');
const Cart = require('./cart.model');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const Plan = require('../plan/plan.model');
const Order = require('../order/order.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose');
const coin_service = require('../coin/coin_service');
const { get_company_data } = require('../../../utils/companyService');

/**
 * @desc    Get user's cart with product details
 * @route   GET /api/v1/cart
 * @access  Private
 */
exports.get_cart = async_handler(async (req, res) => {
  // Find recently purchased products that are about to run out
  const today = new Date();
  const company_data = await get_company_data();
  const threshold_days = company_data.product?.auto_add_threshold_days || 15;
  const threshold_date = new Date();
  threshold_date.setDate(today.getDate() + threshold_days); // Default to 15 days if not configured
  
  // First, find user's most recent completed orders
  const recent_orders = await Order.find({
    user: req.user.id,
    status: 'delivered',
    createdAt: { $lt: new Date(Date.now() - threshold_days * 24 * 60 * 60 * 1000) } // More than threshold days old
  })
  .sort({ createdAt: -1 })
  .populate({
    path: 'items.product',
    select: 'name images price category is_active duration_days'
  });
  
  // Extract products that are about to expire (within threshold days)
  const about_to_expire = [];
  const products_to_add = new Map();
  const product_expiry_map = new Map(); // Map to track product expiration dates with quantities
  
  if (recent_orders && recent_orders.length > 0) {
    // First, gather all product expiry information across all orders
    recent_orders.forEach(order => {
      order.items.forEach(item => {
        if (item.product && item.product.duration_days) {
          const product_id = item.product._id.toString();
          const purchase_date = order.createdAt;
          const quantity = item.quantity || 1; // Default to 1 if quantity is not available
          
          // Calculate total duration based on quantity (e.g., 2 products with 30 days = 60 days)
          const total_duration = item.product.duration_days * quantity;
          
          // Calculate expiry date based on total duration
          const expiry_date = new Date(purchase_date);
          expiry_date.setDate(expiry_date.getDate() + total_duration);
          
          // Check if we already have an expiry date for this product from another order
          if (product_expiry_map.has(product_id)) {
            const existing_expiry = product_expiry_map.get(product_id);
            // Only update if this expiry date is later than what we already have
            if (expiry_date > existing_expiry) {
              product_expiry_map.set(product_id, expiry_date);
            }
          } else {
            product_expiry_map.set(product_id, expiry_date);
          }
        }
      });
    });
    
    // Now check all product expiry dates against the threshold
    for (const [product_id, expiry_date] of product_expiry_map.entries()) {
      const days_until_expiry = Math.ceil((expiry_date - today) / (24 * 60 * 60 * 1000));
      
      if (days_until_expiry > 0 && days_until_expiry <= threshold_days) {
        // Find the product in one of the orders to get its details
        for (const order of recent_orders) {
          for (const item of order.items) {
            if (item.product && item.product._id.toString() === product_id) {
              // This product is about to run out, add to list if not already there
              if (!products_to_add.has(product_id)) {
                products_to_add.set(product_id, {
                  product: item.product,
                  quantity: 1,
                  days_left: days_until_expiry
                });
                
                about_to_expire.push({
                  product_id: item.product._id,
                  name: item.product.name,
                  days_left: days_until_expiry
                });
                
                break; // Found what we needed, no need to continue this inner loop
              }
            }
          }
          
          // If we've added this product, no need to check other orders
          if (products_to_add.has(product_id)) break;
        }
      }
    }
  }
  
  // Find user's cart or create a new one if it doesn't exist
  let cart = await Cart.findOne({ user: req.user.id })
    .populate({
      path: 'items.product',
      select: 'name images price category is_active duration_days'
    })
    .populate({
      path: 'selected_plan',
      select: 'name months discount discount_type'
    });

  if (!cart) {
    cart = await Cart.create({
      user: req.user.id,
      items: []
    });
  }

  // Check which products to automatically add to cart
  let cart_modified = false;
  const added_products = [];
  
  // Only add products if they're not already in the cart
  if (products_to_add.size > 0) {
    const existing_product_ids = cart.items.map(item => 
      item.product._id ? item.product._id.toString() : item.product.toString()
    );
    
    for (const [product_id, product_info] of products_to_add.entries()) {
      if (!existing_product_ids.includes(product_id)) {
        // Add this product to cart automatically
        cart.items.push({
          product: product_id,
          quantity: 1
        });
        
        added_products.push({
          product_id: product_id,
          name: product_info.product.name,
          days_left: product_info.days_left
        });
        
        cart_modified = true;
      }
    }
  }
  
  // Save the cart if we added any products
  if (cart_modified) {
    await cart.save();
    
    // Re-fetch cart with populated fields
    cart = await Cart.findOne({ user: req.user.id })
      .populate({
        path: 'items.product',
        select: 'name images price category is_active duration_days'
      })
      .populate({
        path: 'selected_plan',
        select: 'name months discount discount_type'
      });
  }

  // Get user to check available coins
  const user = await User.findById(req.user.id).select('hilop_coins');
  const available_coins = user.hilop_coins || 0;

  // Calculate total price and handle inactive products
  let subtotal = 0;
  // Get cart-level selected plan if exists
  const selected_plan = cart.selected_plan;
  let plan_info = null;
  
  if (selected_plan) {
    plan_info = {
      id: selected_plan._id,
      name: selected_plan.name,
      months: selected_plan.months,
      discount: selected_plan.discount,
      discount_type: selected_plan.discount_type
    };
  }
  
  const cart_items = cart.items.map(item => {
    const product = item.product;
    
    // Skip inactive products
    if (!product || !product.is_active) {
      return null;
    }
    
    let unit_price = product.price.final_price;
    let months_quantity = item.quantity;
    let item_price = unit_price * item.quantity;
    
    // Apply plan discount if a plan is selected at cart level
    if (selected_plan) {
      // Calculate discounted price based on plan
      if (selected_plan.discount > 0) {
        if (selected_plan.discount_type === 'percentage') {
          unit_price = unit_price * (1 - (selected_plan.discount / 100));
        } else {
          unit_price = Math.max(0, unit_price - selected_plan.discount);
        }
      }
      
      // Calculate total price considering plan months
      months_quantity = selected_plan.months * item.quantity;
      item_price = unit_price * months_quantity;
    }
    
    subtotal += item_price;
    
    return {
      product_id: product._id,
      name: product.name,
      price: product.price,
      discounted_unit_price: unit_price,
      images: product.images,
      category: product.category,
      quantity: item.quantity,
      months_quantity: months_quantity,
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
      selected_plan: plan_info,
      total_price: total_price,
      item_count: cart_items.length,
      auto_added_products: added_products.length > 0 ? added_products : null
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
  
  // Verify product exists and is active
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
  const { quantity, plan_id } = req.body;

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
  
  // If quantity changed and there's a plan applied to the cart, remove the plan
  if (cart.selected_plan) {
    cart.selected_plan = null;
    console.log('Plan removed due to quantity change');
  }

  // Save cart
  await cart.save();

  // Get updated item with populated plan
  const updated_cart = await Cart.findOne({ user: req.user.id })
    .populate({
      path: 'items.product',
      select: 'name price'
    });
    
  const updated_item = updated_cart.items.find(item => 
    item.product._id.toString() === product_id
  );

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
 * @desc    Apply plan to the entire cart
 * @route   PUT /api/v1/cart/plan
 * @access  Private
 */
exports.apply_cart_plan = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { plan_id } = req.body;

  // Find user's cart and populate product information
  let cart = await Cart.findOne({ user: req.user.id }).populate({
    path: 'items.product',
    select: 'duration_days'
  });
  
  if (!cart) {
    return res.status(404).json({
      success: false,
      message: 'Cart not found'
    });
  }
  
  // Store original quantities to report changes
  const originalQuantities = {};
  cart.items.forEach(item => {
    originalQuantities[item.product._id] = item.quantity;
  });
  
  // If plan_id is null, remove the plan
  if (plan_id === null) {
    cart.selected_plan = null;
  } else {
    // Verify plan exists and is active
    const plan = await Plan.findOne({ _id: plan_id, is_active: true });
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found or is inactive'
      });
    }
    
    cart.selected_plan = plan_id;
    
    // Adjust quantities based on plan months and product duration
    cart.items.forEach(item => {
      if (item.product && item.product.duration_days) {
        // Calculate how many months the current quantity represents
        const productMonthQuantity = item.product.duration_days / 30;
        
        // Calculate new quantity based on plan months
        // Example: If product lasts 30 days (1 month) and plan is 2 months,
        // we need 2 of this product
        const newQuantity = Math.max(1, Math.ceil(plan.months / productMonthQuantity));
        
        // Update the quantity
        item.quantity = newQuantity;
      }
    });
  }

  // Save cart
  await cart.save();
  
  // Get updated cart with populated plan and products
  const updated_cart = await Cart.findOne({ user: req.user.id })
    .populate({
      path: 'selected_plan',
      select: 'name months discount discount_type'
    })
    .populate({
      path: 'items.product',
      select: 'name'
    });
  
  // Create a list of quantity changes
  const quantityChanges = [];
  if (plan_id !== null) {
    updated_cart.items.forEach(item => {
      const original = originalQuantities[item.product._id];
      if (original !== item.quantity) {
        quantityChanges.push({
          product_id: item.product._id,
          product_name: item.product.name,
          original_quantity: original,
          new_quantity: item.quantity
        });
      }
    });
  }
  
  res.status(200).json({
    success: true,
    message: plan_id ? 'Plan applied to cart' : 'Plan removed from cart',
    data: {
      selected_plan: updated_cart.selected_plan,
      quantity_changes: quantityChanges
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
