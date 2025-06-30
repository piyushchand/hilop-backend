/**
 * Coupon Controller
 * Handles coupon creation, update, retrieval, validation and deletion
 */
const { validationResult } = require('express-validator');
const Coupon = require('./coupon.model');
const Cart = require('../cart/cart.model');
const Product = require('../product/product.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose');

/**
 * @desc    Create a new coupon
 * @route   POST /api/v1/coupons
 * @access  Private/Admin
 */
exports.create_coupon = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Extract coupon data from request body
  const {
    code,
    description,
    discount_type,
    discount_value,
    min_purchase,
    max_discount,
    start_date,
    end_date,
    usage_limit,
    user_specific,
    eligible_users,
    category_specific,
    eligible_categories,
    product_specific,
    eligible_products
  } = req.body;

  // Check if coupon code already exists
  const existing_coupon = await Coupon.findOne({ code: code.toUpperCase() });
  if (existing_coupon) {
    return res.status(400).json({
      success: false,
      message: 'Coupon code already exists'
    });
  }

  // Create new coupon
  const coupon = await Coupon.create({
    code: code.toUpperCase(),
    description,
    discount_type,
    discount_value,
    min_purchase: min_purchase || 0,
    max_discount: max_discount || null,
    start_date: start_date || Date.now(),
    end_date,
    usage_limit: usage_limit || null,
    user_specific: user_specific || false,
    eligible_users: user_specific ? eligible_users : [],
    category_specific: category_specific || false,
    eligible_categories: category_specific ? eligible_categories : [],
    product_specific: product_specific || false,
    eligible_products: product_specific ? eligible_products : [],
    created_by: req.user.id
  });

  res.status(201).json({
    success: true,
    message: 'Coupon created successfully',
    data: coupon
  });
});

/**
 * @desc    Get all coupons with pagination
 * @route   GET /api/v1/coupons
 * @access  Private/Admin
 */
exports.get_coupons = async_handler(async (req, res) => {
  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  
  // Build query
  const query_obj = {};
  
  // Filter by active status
  if (req.query.active === 'true') {
    query_obj.is_active = true;
  } else if (req.query.active === 'false') {
    query_obj.is_active = false;
  }
  
  // Get total count for pagination info
  const total = await Coupon.countDocuments(query_obj);
  
  // Get coupons with pagination
  const coupons = await Coupon.find(query_obj)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
  
  // Calculate pagination info
  const total_pages = Math.ceil(total / limit);
  const has_next_page = page < total_pages;
  const has_prev_page = page > 1;
  
  res.status(200).json({
    success: true,
    count: coupons.length,
    pagination: {
      total,
      total_pages,
      current_page: page,
      has_next_page,
      has_prev_page,
      limit
    },
    data: coupons
  });
});

/**
 * @desc    Get a single coupon by ID
 * @route   GET /api/v1/coupons/:id
 * @access  Private/Admin
 */
exports.get_coupon = async_handler(async (req, res) => {
  const coupon_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(coupon_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid coupon ID format'
    });
  }

  // Find coupon
  const coupon = await Coupon.findById(coupon_id);

  if (!coupon) {
    return res.status(404).json({
      success: false,
      message: 'Coupon not found'
    });
  }

  res.status(200).json({
    success: true,
    data: coupon
  });
});

/**
 * @desc    Update a coupon
 * @route   PUT /api/v1/coupons/:id
 * @access  Private/Admin
 */
exports.update_coupon = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const coupon_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(coupon_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid coupon ID format'
    });
  }

  // Check if coupon exists
  let coupon = await Coupon.findById(coupon_id);
  if (!coupon) {
    return res.status(404).json({
      success: false,
      message: 'Coupon not found'
    });
  }

  // If code is being updated, check if it already exists
  if (req.body.code && req.body.code.toUpperCase() !== coupon.code) {
    const existing_coupon = await Coupon.findOne({ code: req.body.code.toUpperCase() });
    if (existing_coupon) {
      return res.status(400).json({
        success: false,
        message: 'Coupon code already exists'
      });
    }
    // Convert code to uppercase
    req.body.code = req.body.code.toUpperCase();
  }

  // Update coupon
  coupon = await Coupon.findByIdAndUpdate(coupon_id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    message: 'Coupon updated successfully',
    data: coupon
  });
});

/**
 * @desc    Delete a coupon
 * @route   DELETE /api/v1/coupons/:id
 * @access  Private/Admin
 */
exports.delete_coupon = async_handler(async (req, res) => {
  const coupon_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(coupon_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid coupon ID format'
    });
  }

  // Find coupon
  const coupon = await Coupon.findById(coupon_id);

  if (!coupon) {
    return res.status(404).json({
      success: false,
      message: 'Coupon not found'
    });
  }

  // Delete coupon
  await coupon.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Coupon deleted successfully',
    data: {}
  });
});

/**
 * @desc    Validate a coupon code for a user's cart
 * @route   POST /api/v1/coupons/validate
 * @access  Private
 */
exports.validate_coupon = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { code } = req.body;
  const user_id = req.user.id;

  // Find coupon
  const coupon = await Coupon.findOne({ code: code.toUpperCase() });

  // Check if coupon exists
  if (!coupon) {
    return res.status(404).json({
      success: false,
      message: 'Invalid coupon code'
    });
  }

  // Check if coupon is active
  if (!coupon.is_active) {
    return res.status(400).json({
      success: false,
      message: 'This coupon is inactive'
    });
  }

  // Check if coupon has expired
  const current_date = new Date();
  if (current_date < coupon.start_date || current_date > coupon.end_date) {
    return res.status(400).json({
      success: false,
      message: 'This coupon has expired or is not yet active'
    });
  }

  // Check if coupon has reached usage limit
  if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) {
    return res.status(400).json({
      success: false,
      message: 'This coupon has reached its usage limit'
    });
  }

  // Check if coupon is user-specific and if user is eligible
  if (coupon.user_specific && !coupon.eligible_users.includes(user_id)) {
    return res.status(400).json({
      success: false,
      message: 'You are not eligible to use this coupon'
    });
  }

  // Get user's cart
  const cart = await Cart.findOne({ user: user_id }).populate('items.product');
  if (!cart || cart.items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Your cart is empty'
    });
  }

  // Calculate cart subtotal
  let cart_subtotal = 0;
  let eligible_items_subtotal = 0;
  const eligible_items = [];
  const ineligible_items = [];

  for (const item of cart.items) {
    const item_total = item.quantity * item.product.price.final_price;
    cart_subtotal += item_total;

    let is_eligible = true;

    // Check if coupon is category-specific
    if (coupon.category_specific && item.product.category) {
      if (!coupon.eligible_categories.includes(item.product.category)) {
        is_eligible = false;
      }
    }

    // Check if coupon is product-specific
    if (coupon.product_specific) {
      if (!coupon.eligible_products.includes(item.product._id)) {
        is_eligible = false;
      }
    }

    if (is_eligible) {
      eligible_items_subtotal += item_total;
      eligible_items.push({
        product_id: item.product._id,
        name: item.product.name,
        quantity: item.quantity,
        price: item.product.price.final_price,
        total: item_total
      });
    } else {
      ineligible_items.push({
        product_id: item.product._id,
        name: item.product.name,
        quantity: item.quantity,
        price: item.product.price.final_price,
        total: item_total
      });
    }
  }

  // Check minimum purchase requirement
  if (eligible_items_subtotal < coupon.min_purchase) {
    return res.status(400).json({
      success: false,
      message: `Minimum purchase of ₹${coupon.min_purchase} required for eligible items to use this coupon`,
      data: {
        min_purchase: coupon.min_purchase,
        current_eligible_total: eligible_items_subtotal,
        amount_needed: coupon.min_purchase - eligible_items_subtotal
      }
    });
  }

  // Calculate discount amount
  let discount_amount = 0;
  if (coupon.discount_type === 'percentage') {
    discount_amount = (eligible_items_subtotal * coupon.discount_value) / 100;
    
    // Apply max discount cap if specified
    if (coupon.max_discount !== null && discount_amount > coupon.max_discount) {
      discount_amount = coupon.max_discount;
    }
  } else {
    // Fixed amount discount
    discount_amount = coupon.discount_value;
    
    // Ensure discount doesn't exceed eligible items subtotal
    if (discount_amount > eligible_items_subtotal) {
      discount_amount = eligible_items_subtotal;
    }
  }

  // Calculate final total
  const final_total = cart_subtotal - discount_amount;

  res.status(200).json({
    success: true,
    message: 'Coupon is valid',
    data: {
      coupon: {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        max_discount: coupon.max_discount
      },
      cart_summary: {
        subtotal: cart_subtotal,
        eligible_items_subtotal,
        discount_amount,
        final_total
      },
      eligible_items,
      ineligible_items
    }
  });
});

/**
 * @desc    Apply a coupon to a user's cart
 * @route   POST /api/v1/coupons/apply
 * @access  Private
 */
exports.apply_coupon = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { code } = req.body;
  const user_id = req.user.id;

   // Get user's cart
   const cart = await Cart.findOne({ user: user_id }).populate('items.product');
   if (!cart || cart.items.length === 0) {
     return res.status(400).json({
       success: false,
       message: 'Your cart is empty'
     });
   }

   if(cart.selected_plan) {
     return res.status(400).json({
       success: false,
       message: 'Cannot apply coupon when a subscription plan is already applied.'
     });
   }

  // Find coupon
  const coupon = await Coupon.findOne({ code: code.toUpperCase() });

  // Check if coupon exists
  if (!coupon) {
    return res.status(404).json({
      success: false,
      message: 'Invalid coupon code'
    });
  }

  // Check if coupon is active
  if (!coupon.is_active) {
    return res.status(400).json({
      success: false,
      message: 'This coupon is inactive'
    });
  }

  // Check if coupon has expired
  const current_date = new Date();
  if (current_date < coupon.start_date || current_date > coupon.end_date) {
    return res.status(400).json({
      success: false,
      message: 'This coupon has expired or is not yet active'
    });
  }

  // Check if coupon has reached usage limit
  if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) {
    return res.status(400).json({
      success: false,
      message: 'This coupon has reached its usage limit'
    });
  }

  // Check if coupon is user-specific and if user is eligible
  if (coupon.user_specific && !coupon.eligible_users.includes(user_id)) {
    return res.status(400).json({
      success: false,
      message: 'You are not eligible to use this coupon'
    });
  }

  // Calculate cart subtotal and check eligibility
  let cart_subtotal = 0;
  let eligible_items_subtotal = 0;

  for (const item of cart.items) {
    const item_total = item.quantity * item.product.price.final_price;
    cart_subtotal += item_total;

    let is_eligible = true;

    // Check if coupon is category-specific
    if (coupon.category_specific && item.product.category) {
      if (!coupon.eligible_categories.includes(item.product.category)) {
        is_eligible = false;
      }
    }

    // Check if coupon is product-specific
    if (coupon.product_specific) {
      if (!coupon.eligible_products.includes(item.product._id)) {
        is_eligible = false;
      }
    }

    if (is_eligible) {
      eligible_items_subtotal += item_total;
    }
  }

  // Check minimum purchase requirement
  if (eligible_items_subtotal < coupon.min_purchase) {
    return res.status(400).json({
      success: false,
      message: `Minimum purchase of ₹${coupon.min_purchase} required for eligible items to use this coupon`,
      data: {
        min_purchase: coupon.min_purchase,
        current_eligible_total: eligible_items_subtotal,
        amount_needed: coupon.min_purchase - eligible_items_subtotal
      }
    });
  }

  // Calculate discount amount
  let discount_amount = 0;
  if (coupon.discount_type === 'percentage') {
    discount_amount = (eligible_items_subtotal * coupon.discount_value) / 100;
    
    // Apply max discount cap if specified
    if (coupon.max_discount !== null && discount_amount > coupon.max_discount) {
      discount_amount = coupon.max_discount;
    }
  } else {
    // Fixed amount discount
    discount_amount = coupon.discount_value;
    
    // Ensure discount doesn't exceed eligible items subtotal
    if (discount_amount > eligible_items_subtotal) {
      discount_amount = eligible_items_subtotal;
    }
  }

  // Update cart with coupon information
  cart.coupon = {
    code: coupon.code,
    discount_type: coupon.discount_type,
    discount_value: coupon.discount_value,
    discount_amount: discount_amount
  };

  await cart.save();

  // Increment coupon usage count
  coupon.usage_count += 1;
  await coupon.save();

  // Calculate final total
  const final_total = cart_subtotal - discount_amount;

  res.status(200).json({
    success: true,
    message: 'Coupon applied successfully',
    data: {
      coupon: {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        discount_amount: discount_amount
      },
      cart_summary: {
        subtotal: cart_subtotal,
        eligible_items_subtotal,
        discount_amount,
        final_total
      }
    }
  });
});

/**
 * @desc    Remove a coupon from a user's cart
 * @route   DELETE /api/v1/coupons/remove
 * @access  Private
 */
exports.remove_coupon = async_handler(async (req, res) => {
  const user_id = req.user.id;

  // Get user's cart
  const cart = await Cart.findOne({ user: user_id });
  if (!cart) {
    return res.status(404).json({
      success: false,
      message: 'Cart not found'
    });
  }

  // Check if cart has a coupon
  if (!cart.coupon || !cart.coupon.code) {
    return res.status(400).json({
      success: false,
      message: 'No coupon applied to cart'
    });
  }

  // Store coupon code for response
  const removed_coupon = { ...cart.coupon };

  // Remove coupon from cart
  cart.coupon = undefined;
  await cart.save();

  res.status(200).json({
    success: true,
    message: 'Coupon removed successfully',
    data: {
      removed_coupon
    }
  });
});

/**
 * @desc    Get active coupons for a user
 * @route   GET /api/v1/coupons/active
 * @access  Private
 */
exports.get_active_coupons = async_handler(async (req, res) => {
  const user_id = req.user.id;
  const current_date = new Date();

  // Find all active coupons that are either public or specific to this user
  const coupons = await Coupon.find({
    is_active: true,
    start_date: { $lte: current_date },
    end_date: { $gte: current_date },
    $or: [
      { user_specific: false },
      { user_specific: true, eligible_users: user_id }
    ]
  }).select('code description discount_type discount_value min_purchase max_discount end_date');

  // Get user's cart to check applicability
  const cart = await Cart.findOne({ user: user_id }).populate('items.product');
  
  let applicable_coupons = [];
  let inapplicable_coupons = [];

  if (cart && cart.items.length > 0) {
    // Calculate cart subtotal
    let cart_subtotal = 0;
    const category_totals = {};
    const product_ids = [];

    for (const item of cart.items) {
      const item_total = item.quantity * item.product.price.final_price;
      cart_subtotal += item_total;
      
      // Track category totals
      if (item.product.category) {
        if (!category_totals[item.product.category]) {
          category_totals[item.product.category] = 0;
        }
        category_totals[item.product.category] += item_total;
      }
      
      // Track product IDs
      product_ids.push(item.product._id.toString());
    }

    // Check each coupon for applicability
    for (const coupon of coupons) {
      let is_applicable = true;
      let ineligible_reason = '';
      let eligible_items_subtotal = cart_subtotal;

      // Check if coupon has reached usage limit
      if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) {
        is_applicable = false;
        ineligible_reason = 'Usage limit reached';
      }

      // Check category-specific coupons
      if (is_applicable && coupon.category_specific) {
        eligible_items_subtotal = 0;
        for (const category of coupon.eligible_categories) {
          if (category_totals[category]) {
            eligible_items_subtotal += category_totals[category];
          }
        }
        
        if (eligible_items_subtotal === 0) {
          is_applicable = false;
          ineligible_reason = 'No eligible items in cart';
        }
      }

      // Check product-specific coupons
      if (is_applicable && coupon.product_specific) {
        eligible_items_subtotal = 0;
        let has_eligible_product = false;
        
        for (const product_id of coupon.eligible_products) {
          if (product_ids.includes(product_id.toString())) {
            has_eligible_product = true;
            // Calculate total for this product
            for (const item of cart.items) {
              if (item.product._id.toString() === product_id.toString()) {
                eligible_items_subtotal += item.quantity * item.product.price.final_price;
              }
            }
          }
        }
        
        if (!has_eligible_product) {
          is_applicable = false;
          ineligible_reason = 'No eligible products in cart';
        }
      }

      // Check minimum purchase requirement
      if (is_applicable && eligible_items_subtotal < coupon.min_purchase) {
        is_applicable = false;
        ineligible_reason = `Minimum purchase of ₹${coupon.min_purchase} required`;
      }

      // Calculate potential discount
      let discount_amount = 0;
      if (is_applicable) {
        if (coupon.discount_type === 'percentage') {
          discount_amount = (eligible_items_subtotal * coupon.discount_value) / 100;
          
          // Apply max discount cap if specified
          if (coupon.max_discount !== null && discount_amount > coupon.max_discount) {
            discount_amount = coupon.max_discount;
          }
        } else {
          // Fixed amount discount
          discount_amount = coupon.discount_value;
          
          // Ensure discount doesn't exceed eligible items subtotal
          if (discount_amount > eligible_items_subtotal) {
            discount_amount = eligible_items_subtotal;
          }
        }
      }

      const coupon_data = {
        _id: coupon._id,
        code: coupon.code,
        description: coupon.description,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
        min_purchase: coupon.min_purchase,
        max_discount: coupon.max_discount,
        end_date: coupon.end_date
      };

      if (is_applicable) {
        applicable_coupons.push({
          ...coupon_data,
          potential_discount: discount_amount
        });
      } else {
        inapplicable_coupons.push({
          ...coupon_data,
          ineligible_reason
        });
      }
    }

    // Sort applicable coupons by discount amount (highest first)
    applicable_coupons.sort((a, b) => b.potential_discount - a.potential_discount);
  } else {
    // If cart is empty, all coupons are inapplicable
    inapplicable_coupons = coupons.map(coupon => ({
      _id: coupon._id,
      code: coupon.code,
      description: coupon.description,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      min_purchase: coupon.min_purchase,
      max_discount: coupon.max_discount,
      end_date: coupon.end_date,
      ineligible_reason: 'Cart is empty'
    }));
  }

  res.status(200).json({
    success: true,
    count: applicable_coupons.length + inapplicable_coupons.length,
    data: {
      applicable_coupons,
      inapplicable_coupons
    }
  });
});
