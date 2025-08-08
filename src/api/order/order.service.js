/**
 * Order Service
 * Unified service for order processing, used by both order.controller and payment.controller
 */
const mongoose = require('mongoose');
const Order = require('./order.model');
const Cart = require('../cart/cart.model');
const User = require('../user/user.model');
const Address = require('../address/address.model');
const Product = require('../product/product.model');
const TreatmentPlan = require('../treatment_plan/treatment_plan.model');
const Prescription = require('../prescription/prescription.model');
const DosageCheckin = require('../dosage/dosage_checkin.model');
const WeightLossTracking = require('../weight_loss_tracking/weight_loss_tracking.model');
const coin_service = require('../coin/coin_service');
const reminder_service = require('../reminder/reminder.service');
const delhiveryService = require('../../../utils/delhiveryService');
const { DELHIVERY_WAREHOUSE } = require('../../../config/delhiveryConfig');

/**
 * Main function to process order creation after payment
 * Used by both order.controller and payment.controller
 * 
 * @param {Object} params - Parameters for order creation
 * @param {String} params.user_id - User ID
 * @param {Object} params.cart - User's cart (populated with product details)
 * @param {Object} params.address - Shipping address object
 * @param {Object} params.payment_info - Payment information (optional, for online payments)
 * @param {Number} params.coins_used - Number of coins used
 * @param {Object} params.coupon - Coupon applied (optional)
 * @param {Number} params.coupon_discount - Coupon discount amount
 * @param {String} params.notes - Order notes (optional)
 * @param {Object} params.session - Mongoose session for transactions (optional)
 * @returns {Object} - Created order
 */
exports.process_order = async (params) => {
  const { 
    user_id, 
    cart, 
    address, 
    payment_info = null, 
    coins_used = 0, 
    coupon = null, 
    coupon_discount = 0, 
    plan = null,
    plan_discount = 0,
    notes = '',
    session = null
  } = params;

  try {
    // Calculate order totals
    let subtotal = 0;
    const order_items = [];
    const products = [];

    // Process each cart item
    for (const item of cart.items) {
      const product = item.product;
      
      // Check if product is active
      if (!product.is_active) {
        throw new Error(`Product "${product.name.en}" is no longer available`);
      }

      const item_price = product.price.final_price;
      const item_total = item_price * item.quantity;
      subtotal += item_total;

      // Add to order items
      order_items.push({
        product: product._id,
        name: product.name.en,
        // Get the first image from the product images array or empty string if no images
        image: product.images && product.images.length > 0 ? product.images[0] : '',
        quantity: item.quantity,
        price: item_price,
        total: item_total
      });

      // Store product for later use
      products.push(product);
    }

    // Set default values
    const shipping_fee = 0; // Can be calculated based on business logic
    const tax = 0; // Can be calculated based on business logic
    let total = subtotal + shipping_fee + tax;
    
    // Apply Hilop coins discount if enabled using the coin range system
    let coin_discount_result = await coin_service.calculate_coin_discount(
      user_id,
      total,
      coins_used > 0 // Use coins if coins_used is greater than 0
    );
    
    const hilop_coins_used = coin_discount_result.coins_used;
    const hilop_coins_discount = coin_discount_result.discount_amount;
    const coin_discount_percentage = coin_discount_result.discount_percentage;
    total -= hilop_coins_discount;

    // Apply coupon discount if available
    if (coupon && coupon.code) {
      total -= coupon_discount;
    }
    
    // Apply plan discount if available
    if (plan_discount > 0) {
      total -= plan_discount;
    }

    // Generate a unique order number
    const date = new Date();
    const year = date.getFullYear().toString().substr(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const count = await Order.countDocuments() + 1;
    const order_number = `HIL-${year}${month}-${count.toString().padStart(5, '0')}`;

    // Create order object with required fields
    const orderData = {
      user: user_id,
      order_number: order_number,
      items: order_items,
      shipping_address: {
        name: address.name,
        phone_number: address.phone_number,
        address: address.address,
        landmark: address.landmark || '',
        city: address.city,
        zipcode: address.zipcode,
        state: address.state,
        country: address.country
      },
      payment: payment_info || {
        method: 'cod',
        status: 'pending'
      },
      subtotal,
      shipping_fee,
      tax,
      hilop_coins_used,
      hilop_coins_discount,
      coin_discount_percentage,
      coupon_discount,
      plan_discount,
      total,
      notes
    };
    
    // Only add coupon if it has all required fields to pass validation
    if (coupon && coupon.code && coupon.discount_type && 
        typeof coupon.discount_value === 'number' && 
        typeof coupon.discount_amount === 'number') {
      orderData.coupon = coupon;
    }
    
    // Add plan information if available
    if (plan) {
      orderData.plan = {
        _id: plan._id,
        name: plan.name,
        months: plan.months,
        discount: plan.discount,
        discount_type: plan.discount_type
      };
    }
    
    const order = new Order(orderData);

    await order.save({ session });

    // Create Delhivery shipping order
    await create_shipping_order(order, address, products, session);

    // Deduct Hilop coins if used
    if (hilop_coins_used > 0) {
      await User.findByIdAndUpdate(
        user_id,
        { $inc: { hilop_coins: -hilop_coins_used } },
        { session }
      );
    }

    // --- Referral Reward Logic ---
    // Credit referrer if this is the user's first order and they were referred
    const user = await User.findById(user_id);
    if (user && user.referred_by) {
      // Check if this is the user's first order
      const order_count = await Order.countDocuments({ user: user_id });
      if (order_count === 1) {
        // Get referrer
        const referrer = await User.findOne({ referral_code: user.referred_by });
        if (referrer) {
          // Get company referral reward
          const Company = require('../company/company.model');
          const company = await Company.findOne();
          const referral_coin_reward = company && company.coins && company.coins.referral_coin_reward ? company.coins.referral_coin_reward : 25;
          // Credit coins to referrer (respect max balance)
          await coin_service.credit_coins(referrer._id, referral_coin_reward, 'Referral reward', session);
          // Optionally, log the referral reward
          console.log(`Credited ${referral_coin_reward} Hilop coins to referrer ${referrer._id} for referring user ${user_id}`);
        }
      }
    }
    // --- End Referral Reward Logic ---

    return order;
  } catch (error) {
    console.error('Order processing error:', error);
    throw error;
  }
};

/**
 * Create shipping order with Delhivery
 * 
 * @param {Object} order - Order object
 * @param {Object} address - Shipping address object
 * @param {Array} products - Array of products in the order
 * @param {Object} session - Mongoose session for transactions (optional)
 */
async function create_shipping_order(order, address, products, session) {
  try {
    console.log('Creating Delhivery shipping order...');
    
    // Calculate shipment weight and dimensions based on products
    const calculatedWeight = products.reduce((sum, product) => {
      const product_weight = product.weight || 0.5; // Default to 0.5 kg if weight not specified
      return sum + product_weight;
    }, 0);
    
    const calculatedDimensions = {
      length: products.reduce((max, product) => {
        return Math.max(max, product.dimensions?.length || 10);
      }, 10),
      width: products.reduce((max, product) => {
        return Math.max(max, product.dimensions?.width || 10);
      }, 10),
      height: products.reduce((max, product) => {
        return Math.max(max, product.dimensions?.height || 10);
      }, 10)
    };
    
    // Save calculated shipment details to order
    await Order.findByIdAndUpdate(
      order._id,
      {
        'shipment_details.weight': calculatedWeight * 1000, // Convert kg to grams for consistency
        'shipment_details.length': calculatedDimensions.length,
        'shipment_details.width': calculatedDimensions.width,
        'shipment_details.height': calculatedDimensions.height
      },
      { session }
    );
    
    console.log(`Calculated shipment details - Weight: ${calculatedWeight}kg, Dimensions: ${calculatedDimensions.length}x${calculatedDimensions.width}x${calculatedDimensions.height}cm`);
    
    // First check serviceability of the delivery pincode
    const serviceability = await delhiveryService.check_serviceability(address.zipcode);
    
    if (!serviceability.success || !serviceability.delivery_codes[address.zipcode]?.is_serviceable) {
      console.log(`Pincode ${address.zipcode} is not serviceable by Delhivery`);
      // We'll continue with order creation but note that shipping might be an issue
    } else {
      // Format order data for Delhivery (COD only)
      const delhiveryOrderData = {
        order_id: order.order_number,
        waybill: null, // Will be generated by Delhivery
        payment_method: order.payment.method === 'cod' ? 'COD' : 'Prepaid',
        total_amount: order.total.toString(),
        cod_amount: order.payment.method === 'cod' ? order.total.toString() : '0',
        name: address.name,
        address: address.address,
        landmark: address.landmark || '',
        city: address.city,
        state: address.state,
        country: address.country,
        pin: address.zipcode,
        phone: address.phone_number,
        // Use pre-calculated weight and dimensions
        shipment_weight: calculatedWeight.toString(),
        // Use pre-calculated dimensions
        shipment_dimensions: {
          length: calculatedDimensions.length.toString(),
          breadth: calculatedDimensions.width.toString(),
          height: calculatedDimensions.height.toString()
        },
        products: order.items.map(product => ({
          name: product.name || 'Product',
          quantity: product.quantity,
          sku: product._id?.toString() || product.sku || 'N/A'
        })),
        // Warehouse pickup details
        pickup_location: DELHIVERY_WAREHOUSE.NAME,
        pickup_address: DELHIVERY_WAREHOUSE.ADDRESS,
        pickup_city: DELHIVERY_WAREHOUSE.CITY,
        pickup_state: DELHIVERY_WAREHOUSE.STATE,
        pickup_country: DELHIVERY_WAREHOUSE.COUNTRY,
        pickup_pin: DELHIVERY_WAREHOUSE.PIN,
        pickup_phone: DELHIVERY_WAREHOUSE.PHONE
      };
      
      // Create shipping order with Delhivery
      const delhiveryResponse = await delhiveryService.create_order(delhiveryOrderData);
      
      if (delhiveryResponse.success) {
        const waybill = delhiveryResponse.waybill;
        const tracking_url = `https://track.delhivery.com/p/${waybill}`;
        
        // Update order with shipping details
        await Order.findByIdAndUpdate(
          order._id,
          {
            'shipping.provider': 'delhivery',
            'shipping.waybill': waybill,
            'shipping.tracking_url': tracking_url,
            'shipping.status': 'created',
            'shipping.status_details': 'Shipping order created',
            'shipping.status_date': new Date(),
            'waybill': waybill // Also save waybill at root level for easy access
          },
          { session }
        );
        
        console.log(`Delhivery shipping order created successfully. Waybill: ${waybill}`);
      } else {
        console.error('Failed to create Delhivery shipping order:', delhiveryResponse);
        // Continue with order creation even if shipping creation fails
      }
    }
  } catch (shippingError) {
    console.error('Error creating shipping order with Delhivery:', shippingError);
    // Don't fail the order if shipping creation fails, just log the error
  }
}

/**
 * Process post-order tasks
 * 
 * @param {Object} order - Order object
 * @param {String} user_id - User ID
 */
exports.process_post_order_tasks = async (order, user_id) => {
  try {
    // Create medication reminders for eligible products in the order
    await reminder_service.create_reminders_from_order(order, user_id);
    
    // Update treatment plan progress
    await update_treatment_plan_progress(order.items, user_id);
    
    // Create prescription records for products that require it
    await create_prescriptions_for_order(order, user_id);
    
    // Initialize dosage tracking for products that require it
    await initialize_dosage_tracking_for_order(order, user_id);
    
    // Initialize weight loss tracking if applicable
    await initialize_weight_loss_tracking_for_order(order, user_id);
    
    // Update user's purchased products list
    await update_user_purchased_products(order, user_id);
    
    console.log(`Post-order tasks completed for order ${order.order_number}`);
  } catch (error) {
    console.error('Error processing post-order tasks:', error);
  }
};

/**
 * Update treatment plan progress based on order items
 * 
 * @param {Array} items - Order items
 * @param {String} user_id - User ID
 */
async function update_treatment_plan_progress(items, user_id) {
  try {
    // Get active treatment plans for user
    const treatment_plans = await TreatmentPlan.find({ 
      user_id, 
      is_completed: false 
    });
    
    // Update treatment plan progress for EXISTING plans only
    for (const treatment_plan of treatment_plans) {
      // Find items in the order that match the treatment plan product
      const matching_items = items.filter(item => 
        item.product.toString() === treatment_plan.product_id.toString()
      );
      
      // Calculate total quantity of matching products
      const total_quantity = matching_items.reduce((sum, item) => 
        sum + item.quantity, 0
      );
      
      if (total_quantity > 0) {
        // Update treatment plan with purchased quantity
        treatment_plan.purchased_count += total_quantity;
        
        // Check if treatment plan is completed
        if (treatment_plan.purchased_count >= treatment_plan.total_count) {
          treatment_plan.is_completed = true;
          treatment_plan.purchased_count = treatment_plan.total_count;
        }
        
        await treatment_plan.save();
        console.log(`Updated treatment plan for product ${treatment_plan.product_id} with ${total_quantity} new units`);
      }
    }
    
    // Important: We do NOT create new treatment plans for products that don't have one
    // Treatment plans should only be created through the test result flow
  } catch (error) {
    console.error('Error updating treatment plan progress:', error);
  }
}

/**
 * Create prescription records for products that require it
 * 
 * @param {Object} order - Order object
 * @param {String} user_id - User ID
 */
async function create_prescriptions_for_order(order, user_id) {
  try {
    // Get product IDs from order items
    const product_ids = order.items.map(item => item.product);
    
    // Get products that require prescription
    const products = await Product.find({
      _id: { $in: product_ids },
      prescription: true
    });
    
    if (products.length > 0) {
      // Create prescription record
      const prescription = new Prescription({
        user: user_id,
        order: order._id,
        order_number: order.order_number,
        order_date: order.createdAt || new Date(),
        items: products.map(product => ({
          product: product._id,
          name: {
            en: product.name?.en || product.name || '',
            hi: product.name?.hi || ''
          },
          dosage_instruction: product.how_to_use,
          take_in_morning: product.take_in_morning,
          morning_time: product.default_morning_time,
          take_in_afternoon: product.take_in_afternoon,
          afternoon_time: product.default_afternoon_time,
          take_in_night: product.take_in_night,
          night_time: product.default_night_time,
        }))
      });
      
      await prescription.save();
      console.log(`Prescription created for order ${order.order_number}`);
    }
  } catch (error) {
    console.error('Error creating prescriptions for order:', error);
  }
}

/**
 * Initialize dosage tracking for products that require it
 * 
 * @param {Object} order - Order object
 * @param {String} user_id - User ID
 */
async function initialize_dosage_tracking_for_order(order, user_id) {
  try {
    // Get product IDs from order items
    const product_ids = order.items.map(item => item.product);
    
    // Get products that require dosage tracking
    const products = await Product.find({
      _id: { $in: product_ids },
      enable_dosage_reminders: true
    });
    
    if (products.length > 0) {
      // Find or create a dosage tracking document for this user
      let dosage_tracking = await DosageCheckin.findOne({ user: user_id });
      
      if (!dosage_tracking) {
        // Create a new dosage tracking document for this user
        dosage_tracking = new DosageCheckin({
          user: user_id,
          products: [],
          check_ins: [],
          is_active: true
        });
      }
      
      // Create today and tomorrow dates for check-ins
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      // Process each product that requires dosage tracking
      for (const product of products) {
        // Find the order item for this product
        const order_item = order.items.find(item => 
          item.product.toString() === product._id.toString()
        );
        
        if (order_item) {
          // Check if this product is already being tracked
          const existing_product = dosage_tracking.products.find(
            p => p.product.toString() === product._id.toString()
          );
          
          if (!existing_product) {
            // Add product to tracking
            dosage_tracking.products.push({
              product: product._id,
              order: order._id,
              start_date: today,
              is_active: true
            });
            
            // Create check-ins for today and tomorrow based on product settings
            const times_of_day = ['morning', 'afternoon', 'night'];
            const dosage_schedule = product.dosage_schedule || 'daily';
            
            // Create check-ins for today
            times_of_day.forEach(time => {
              dosage_tracking.check_ins.push({
                date: new Date(today),
                time_of_day: time,
                product: product._id,
                checked_in: false
              });
            });
            
            // Create check-ins for tomorrow
            times_of_day.forEach(time => {
              dosage_tracking.check_ins.push({
                date: new Date(tomorrow),
                time_of_day: time,
                product: product._id,
                checked_in: false
              });
            });
            
            console.log(`Dosage tracking initialized for product ${product.name.en} in order ${order.order_number}`);
          }
        }
      }
      
      // Save the updated dosage tracking document
      await dosage_tracking.save();
    }
  } catch (error) {
    console.error('Error initializing dosage tracking for order:', error);
  }
}

/**
 * Initialize weight loss tracking if applicable
 * 
 * @param {Object} order - Order object
 * @param {String} user_id - User ID
 */
async function initialize_weight_loss_tracking_for_order(order, user_id) {
  try {
    // Get product IDs from order items
    const product_ids = order.items.map(item => item.product);
    
    // Get products that support weight loss tracking
    const products = await Product.find({
      _id: { $in: product_ids },
      supports_weight_loss_tracking: true
    });
    
    if (products.length > 0) {
      // Check if user already has an active weight loss tracking
      const existing_tracking = await WeightLossTracking.findOne({
        user: user_id,
        status: 'active'
      });
      
      if (!existing_tracking) {
        // Create a new weight loss tracking record with only required fields
        const weight_tracking = new WeightLossTracking({
          user: user_id,
          entries: [], // Empty array initially
          active: true
        });
        
        await weight_tracking.save();
        console.log(`Weight loss tracking initialized for user ${user_id} from order ${order.order_number}`);
      } else {
        console.log(`User ${user_id} already has an active weight loss tracking program`);
      }
    }
  } catch (error) {
    console.error('Error initializing weight loss tracking for order:', error);
  }
}

/**
 * Update user's purchased products list based on order items
 * 
 * @param {Object} order - Order object
 * @param {String} user_id - User ID
 */
async function update_user_purchased_products(order, user_id) {
  try {
    // Get the user
    const user = await User.findById(user_id);
    
    if (!user) {
      console.error(`User ${user_id} not found for updating purchased products`);
      return;
    }
    
    // Get product IDs from order items
    const product_ids = order.items.map(item => item.product);
    
    // Track which products were newly added
    const newly_added = [];
    
    // Add each product to purchased_products if not already there
    for (const product_id of product_ids) {
      // Check if product is already in user's purchased products
      const already_purchased = user.purchased_products.some(
        p => p.toString() === product_id.toString()
      );
      
      // Only add to purchased products if not already there
      if (!already_purchased) {
        user.purchased_products.push(product_id);
        newly_added.push(product_id);
      }
    }
    
    // Save user if any products were added
    if (newly_added.length > 0) {
      await user.save();
      console.log(`Added ${newly_added.length} products to user ${user_id}'s purchased products list`);
    }
  } catch (error) {
    console.error('Error updating user purchased products:', error);
  }
}

/**
 * Clear user's cart after successful order
 * 
 * @param {String} user_id - User ID
 * @param {Object} session - Mongoose session for transactions (optional)
 */
exports.clear_user_cart = async (user_id, session = null) => {
  try {
    await Cart.findOneAndUpdate(
      { user: user_id },
      { 
        $set: { 
          items: [], 
          coupon: null, 
          use_coins: false, 
          selected_plan: null 
        } 
      },
      { session }
    );
    console.log(`Cart cleared for user ${user_id}`);
  } catch (error) {
    console.error('Error clearing user cart:', error);
    throw error;
  }
};
