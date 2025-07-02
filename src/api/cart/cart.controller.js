/**
 * Cart Controller
 * Handles cart operations like add, update, remove items and get cart
 */
const { validationResult } = require('express-validator');
const Cart = require('./cart.model');
const Product = require('../product/product.model');
const User = require('../user/user.model');
const Plan = require('../plan/plan.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose');
const coin_service = require('../coin/coin_service');

/**
 * Calculate applicable plan discounts for products in cart
 * @param {Array} cart_items - Array of cart items with product details
 * @returns {Array} - Array of plans with calculated discounts
 */
const calculate_plan_discounts = async (cart_items) => {
  try {
    // Get all active plans sorted by months
    const plans = await Plan.find({ is_active: true }).sort('months');
    
    // Calculate eligible subtotal for each plan
    const plans_with_discounts = await Promise.all(plans.map(async (plan) => {
      let eligible_subtotal = 0;
      let eligible_items = [];
      
      // Calculate eligible subtotal for this plan
      cart_items.forEach(item => {
        if (item.duration_days > 0) {
          // Calculate how many items are needed for this plan's duration
          const product_months = item.duration_days / 30; // Convert days to months
          const quantity_needed = Math.ceil(plan.months / product_months);
          
          // Calculate subtotal for the required quantity (max 1 per month)
          const item_subtotal = item.price.final_price * quantity_needed;
          
          eligible_subtotal += item_subtotal;
          eligible_items.push({
            product_id: item.product_id,
            name: item.name,
            quantity_in_cart: item.quantity,
            quantity_needed: quantity_needed,
            quantity_used: quantity_needed,
            item_subtotal: item_subtotal
          });
        }
      });
      
      // Calculate discount amount
      let discount_amount = 0;
      if (eligible_subtotal > 0 && plan.discount > 0) {
        if (plan.discount_type === 'percentage') {
          discount_amount = eligible_subtotal * (plan.discount / 100);
        } else {
          discount_amount = Math.min(plan.discount, eligible_subtotal);
        }
        discount_amount = Math.round(discount_amount * 100) / 100; // Round to 2 decimal places
      }
      
      return {
        _id: plan._id,
        name: plan.name,
        months: plan.months,
        discount: plan.discount,
        discount_type: plan.discount_type,
        eligible_subtotal: Math.round(eligible_subtotal * 100) / 100,
        discount_amount: discount_amount,
        eligible_items: eligible_items
      };
    }));
    
    return plans_with_discounts;
  } catch (error) {
    console.error('Error calculating plan discounts:', error);
    return [];
  }
};

const { get_company_data } = require('../../../utils/companyService');

/**
 * @desc    Get user's purchased products
 * @route   GET /api/v1/cart/purchased-products
 * @access  Private
 */
exports.get_purchased_products = async_handler(async (req, res) => {
  // Get the current user with purchased products
  const user = await User.findById(req.user.id, 'purchased_products')
    .populate({
      path: 'purchased_products',
      select: 'name images',
      match: { is_active: true }
    });

  if (!user) {
    throw new ApiError('User not found', 404);
  }

  // Format the response to include only name and first image
  const purchased_products = user.purchased_products
    .filter(product => product) // Filter out any null/undefined products
    .map(product => ({
      _id: product._id,
      name: product.name,
      image: product.images && product.images.length > 0 ? product.images[0] : null
    }));

  res.status(200).json({
    success: true,
    count: purchased_products.length,
    data: purchased_products
  });
});

/**
 * @desc    Get user's cart with product details
 * @route   GET /api/v1/cart
 * @access  Private
 */
// In-memory plan cache
let cachedPlans = null;
let cachedPlansTimestamp = 0;
const PLAN_CACHE_DURATION_MS = 60 * 1000; // 60 seconds

async function getActivePlansCached() {
  const now = Date.now();
  if (cachedPlans && (now - cachedPlansTimestamp < PLAN_CACHE_DURATION_MS)) {
    return cachedPlans;
  }
  const plans = await Plan.find({ is_active: true }).sort('months').lean();
  cachedPlans = plans;
  cachedPlansTimestamp = now;
  return plans;
}

exports.get_cart = async_handler(async (req, res) => {
  console.time('get_cart_total');

  // Parallelize user and cart fetches, both with .lean()
  console.time('db_fetch');
  const [user, cart] = await Promise.all([
    User.findById(req.user.id).select('hilop_coins').lean(),
    Cart.findOne({ user: req.user.id }).populate('selected_plan').lean()
  ]);
  console.timeEnd('db_fetch');

  let cartDoc = cart;
  if (!cartDoc) {
    cartDoc = { user: req.user.id, items: [] };
  }

  // Batch fetch all product IDs in one go
  const productIds = cartDoc.items.map(item => item.product);
  console.time('products_fetch');
  const products = await Product.find({ _id: { $in: productIds } })
    .select('name images price category is_active duration_days')
    .lean();
  console.timeEnd('products_fetch');
  const productMap = {};
  products.forEach(p => { productMap[p._id.toString()] = p; });

  // Prepare cart items (in-memory, no more populate)
  const cart_items = cartDoc.items
    .map(item => {
      const product = productMap[item.product?.toString()];
      if (!product || !product.is_active) return null;
      const unit_price = product.price.final_price;
      const item_total = unit_price * item.quantity;
      return {
        product_id: product._id,
        name: product.name,
        price: product.price,
        images: product.images,
        category: product.category,
        quantity: item.quantity,
        item_total,
        duration_days: product.duration_days
      };
    })
    .filter(Boolean);

  const subtotal = cart_items.reduce((sum, item) => sum + item.item_total, 0);

  // Fetch plans using cache
  const plans = await getActivePlansCached();

  // Calculate plan discounts
  const plan_discounts = await calculate_plan_discounts(cart_items, plans);

  // Update available_coins from the user we already fetched
  const available_coins = user?.hilop_coins || 0;
  
  // Calculate plan discount if a plan is selected
  let plan_discount = 0;
  const selected_plan = cart.selected_plan;
  
  if (selected_plan && selected_plan.discount > 0) {
    // Calculate subtotal of only products that are eligible for plan discount (duration_days > 0)
    const eligible_subtotal = cart_items.reduce((sum, item) => {
      return item.duration_days > 0 ? sum + item.item_total : sum;
    }, 0);
    
    if (eligible_subtotal > 0) {
      if (selected_plan.discount_type === 'percentage') {
        plan_discount = eligible_subtotal * (selected_plan.discount / 100);
      } else {
        plan_discount = Math.min(selected_plan.discount, eligible_subtotal);
      }
      // Round to 2 decimal places
      plan_discount = Math.round(plan_discount * 100) / 100;
    }
  }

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
  
  // Calculate total discount (sum of coin, coupon, and plan discounts)
  const total_discount = coin_discount + coupon_discount + plan_discount;
  
  // Make sure total discount doesn't exceed the subtotal
  const capped_total_discount = Math.min(total_discount, subtotal);
  
  // If total discount exceeds subtotal, proportionally adjust individual discounts
  let final_coin_discount = coin_discount;
  let final_coupon_discount = coupon_discount;
  let final_plan_discount = plan_discount;
  
  if (total_discount > subtotal && total_discount > 0) {
    // Distribute the capped discount proportionally
    const total_discount_amount = coin_discount + coupon_discount + plan_discount;
    final_coin_discount = (coin_discount / total_discount_amount) * capped_total_discount;
    final_coupon_discount = (coupon_discount / total_discount_amount) * capped_total_discount;
    final_plan_discount = (plan_discount / total_discount_amount) * capped_total_discount;
    
    // Round to 2 decimal places
    final_coin_discount = Math.round(final_coin_discount * 100) / 100;
    final_coupon_discount = Math.round(final_coupon_discount * 100) / 100;
    final_plan_discount = Math.round(final_plan_discount * 100) / 100;
  }
  
  // Calculate final total with all discounts
  const total_price = Math.max(0, subtotal - final_coin_discount - final_coupon_discount - final_plan_discount);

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
      plan: cart.selected_plan,
      plan_discount: final_plan_discount,
      available_plans: plan_discounts,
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

  // Remove selected_plan if present
  if (cart.selected_plan) {
    cart.selected_plan = null;
    console.log('Plan removed due to product add/update');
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
  
  // If cart becomes empty, remove any applied plan and coupon
  if (cart.items.length === 0) {
    cart.selected_plan = null;
    cart.coupon = null;
    cart.use_coins = false;
    console.log('Cart is now empty, removed plan and coupon');
  }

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
  
  // Remove any applied plan and coupon when clearing the cart
  cart.selected_plan = null;
  cart.coupon = null;
  cart.use_coins = false;
  console.log('Cart cleared, removed plan and coupon');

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

  // Check if a coupon is already applied to the cart
  if (cart.coupon) {
    return res.status(400).json({
      success: false,
      message: 'Cannot apply subscription plan when a coupon is already applied. Please remove the coupon first.'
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
      if (item.product && item.product.duration_days > 0) {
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
