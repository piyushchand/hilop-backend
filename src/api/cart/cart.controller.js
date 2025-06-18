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
  // Get the current user with purchased products
  const current_user = await User.findById(req.user.id).populate({
    path: 'purchased_products',
    select: 'name images price category is_active duration_days'
  });

  // Products to add to cart
  const products_to_add = new Map();
  const added_products = [];

  // Get is_initial_load parameter from request query
  const is_initial_load = req.query.is_initial_load === 'true';

  // Find user's cart or create a new one if it doesn't exist
  let cart = await Cart.findOne({ user: req.user.id })
    .populate({
      path: 'items.product',
      select: 'name images price category is_active duration_days'
    })
    .populate('selected_plan');
    
  if (!cart) {
    cart = new Cart({ user: req.user.id, items: [] });
  }
  
  // Create a set of existing product IDs in the cart for quick lookup
  const existing_product_ids = new Set();
  cart.items.forEach(item => {
    if (item.product) {
      let id;
      if (typeof item.product === 'object' && item.product._id) {
        id = item.product._id.toString();
      } else if (item.product instanceof mongoose.Types.ObjectId) {
        id = item.product.toString();
      } else {
        id = String(item.product);
      }
      existing_product_ids.add(id);
    }
  });

  // Check if user has purchased products to add to cart and is_initial_load is true
  if (is_initial_load && current_user.purchased_products && current_user.purchased_products.length > 0) {
    // Add each purchased product to products_to_add map only if not already in cart
    current_user.purchased_products.forEach(product => {
      if (product && product.is_active) {
        const product_id = product._id.toString();
        
        // Only add to products_to_add if not already in the cart
        if (!existing_product_ids.has(product_id)) {
          // Add to products_to_add with quantity 1
          products_to_add.set(product_id, {
            product: product,
            quantity: 1
          });
          
          added_products.push({
            product_id: product_id,
            name: product.name
          });
        }
      }
    });
  }

  // Keep track of whether we modify the cart
  let cart_modified = false;
  
  // Add purchased products to the cart if not already there
  if (products_to_add.size > 0) {
    
    for (const [product_id, product_info] of products_to_add.entries()) {
      // Only add the product if it's not already in the cart
      if (!existing_product_ids.has(product_id)) {
        cart.items.push({
          product: product_id,
          quantity: 1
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

  // Update available_coins from the user we already fetched
  const available_coins = current_user?.hilop_coins || 0;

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
      if (product.duration_days) {
        // Product duration in months (30 days = 1 month)
        const product_duration_months = product.duration_days / 30;
        months_quantity = selected_plan.months;
        item_price = unit_price * item.quantity;
      } else {
        months_quantity = selected_plan.months;
        item_price = unit_price * item.quantity;
      }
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

  // Calculate discount from coins if enabled using the coin service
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
    // Calculate coupon discount based on original subtotal
    if (cart.coupon.discount_type === 'percentage') {
      // Apply percentage discount to the full subtotal
      coupon_discount = subtotal * (cart.coupon.discount_value / 100);
    } else {
      // For fixed amount discounts, use the discount value
      coupon_discount = cart.coupon.discount_value;
    }
    
    // Round the coupon discount to 2 decimal places
    coupon_discount = Math.round(coupon_discount * 100) / 100;
    
    // Cap the coupon discount to not exceed the subtotal
    coupon_discount = Math.min(coupon_discount, subtotal);
    
    // Update the stored discount amount to reflect the current calculation
    cart.coupon.discount_amount = coupon_discount;
    
    // Save the updated coupon discount to the database
    await Cart.updateOne({ _id: cart._id }, {
      'coupon.discount_amount': coupon_discount
    });
  }
  
  // Calculate total discount (sum of coin and coupon discounts)
  const total_discount = coin_discount + coupon_discount;
  
  // Make sure total discount doesn't exceed the subtotal
  const capped_total_discount = Math.min(total_discount, subtotal);
  
  // If total discount exceeds subtotal, proportionally adjust individual discounts
  let final_coin_discount = coin_discount;
  let final_coupon_discount = coupon_discount;
  
  if (total_discount > subtotal && total_discount > 0) {
    // Distribute the capped discount proportionally
    final_coin_discount = capped_total_discount * (coin_discount / total_discount);
    final_coupon_discount = capped_total_discount * (coupon_discount / total_discount);
    
    // Round to 2 decimal places
    final_coin_discount = Math.round(final_coin_discount * 100) / 100;
    final_coupon_discount = Math.round(final_coupon_discount * 100) / 100;
  }
  
  // Calculate final total with both coin and coupon discounts
  const total_price = Math.max(0, subtotal - final_coin_discount - final_coupon_discount);

  res.status(200).json({
    success: true,
    data: {
      items: cart_items,
      subtotal: subtotal,
      available_coins: available_coins,
      use_coins: cart.use_coins,
      coins_used: coins_used,
      coin_discount: final_coin_discount,
      discount_percentage: discount_percentage,
      coupon: cart.coupon,
      coupon_discount: final_coupon_discount,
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

  const { product_id, quantity, treatment_plan_id } = req.body;

  // Verify product exists and is active
  const product = await Product.findOne({ _id: product_id, is_active: true });
  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found or is no longer available'
    });
  }

  // Find user's cart or create a new one
  let cart = await Cart.findOne({ user: req.user.id });
  if (!cart) {
    cart = new Cart({ user: req.user.id, items: [] });
  }

  // Get user with purchased products
  const user = await User.findById(req.user.id);
  
  // Check if product is already in user's purchased products
  const already_purchased = user.purchased_products.some(p => p.toString() === product_id);
  
  // Only add to purchased products if not already there
  if (!already_purchased) {
    user.purchased_products.push(product_id);
    await user.save();
  }

  // Check if product already exists in cart - use a more robust check
  const existing_item_index = cart.items.findIndex(item => {
    // Handle both string IDs and ObjectId references
    const itemProductId = item.product instanceof mongoose.Types.ObjectId || typeof item.product === 'object' 
      ? item.product.toString() 
      : item.product;
    
    return itemProductId === product_id;
  });

  if (existing_item_index > -1) {
    // Update quantity if product already in cart
    cart.items[existing_item_index].quantity = quantity;
    if (treatment_plan_id) {
      cart.items[existing_item_index].treatment_plan_id = treatment_plan_id;
    }
  } else {
    // Add new product to cart
    cart.items.push({
      product: product_id,
      quantity: quantity,
      treatment_plan_id: treatment_plan_id || null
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
