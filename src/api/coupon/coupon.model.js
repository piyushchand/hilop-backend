/**
 * Coupon model schema
 * Defines the structure for coupon data in the database
 */
const mongoose = require('mongoose');

const CouponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: [true, 'Coupon code is required'],
    unique: true,
    trim: true,
    uppercase: true
  },
  description: {
    type: String,
    trim: true
  },
  discount_type: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: [true, 'Discount type is required']
  },
  discount_value: {
    type: Number,
    required: [true, 'Discount value is required'],
    min: [0, 'Discount value cannot be negative']
  },
  min_purchase: {
    type: Number,
    default: 0,
    min: [0, 'Minimum purchase amount cannot be negative']
  },
  max_discount: {
    type: Number,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true
  },
  start_date: {
    type: Date,
    default: Date.now
  },
  end_date: {
    type: Date,
    required: [true, 'End date is required']
  },
  usage_limit: {
    type: Number,
    default: null
  },
  usage_count: {
    type: Number,
    default: 0
  },
  user_specific: {
    type: Boolean,
    default: false
  },
  eligible_users: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  category_specific: {
    type: Boolean,
    default: false
  },
  eligible_categories: [{
    type: String
  }],
  product_specific: {
    type: Boolean,
    default: false
  },
  eligible_products: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  }],
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

// Add index for efficient querying
CouponSchema.index({ code: 1 });
CouponSchema.index({ is_active: 1 });
CouponSchema.index({ start_date: 1, end_date: 1 });

module.exports = mongoose.model('Coupon', CouponSchema);
