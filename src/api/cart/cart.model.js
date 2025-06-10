/**
 * Cart model schema
 * Defines the structure for shopping cart data in the database
 */
const mongoose = require('mongoose');

// Cart Item Schema (sub-document)
const CartItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required']
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [1, 'Quantity must be at least 1']
  },
  treatment_plan_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TreatmentPlan',
    default: null
  }
}, { _id: false });

// Coupon Schema (sub-document)
const CouponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    trim: true,
    uppercase: true
  },
  discount_type: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: true
  },
  discount_value: {
    type: Number,
    required: true
  },
  discount_amount: {
    type: Number,
    required: true
  }
}, { _id: false });

// Cart Schema
const CartSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    unique: true
  },
  items: {
    type: [CartItemSchema],
    default: []
  },
  use_coins: {
    type: Boolean,
    default: false
  },
  coupon: {
    type: CouponSchema,
    default: null
  },
  selected_plan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Plan',
    default: null
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

// Update the 'updated_at' field before saving
CartSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

module.exports = mongoose.model('Cart', CartSchema);
