/**
 * Payment Model
 * Handles payment transactions for the Hilop application
 */

const mongoose = require('mongoose');

const payment_schema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    order_id: {
      type: String,
      required: true,
      unique: true
    },
    payment_id: {
      type: String,
      sparse: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    status: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'refunded', 'failed'],
      default: 'created'
    },
    method: {
      type: String,
      enum: ['card', 'netbanking', 'wallet', 'upi', 'emi', 'other'],
      default: 'other'
    },
    receipt_id: {
      type: String
    },
    notes: {
      type: Object,
      default: {}
    },
    items: [{
      product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product'
      },
      quantity: {
        type: Number,
        default: 1
      },
      price: {
        type: Number
      }
    }],
    shipping_address: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Address'
    },
    coins_used: {
      type: Number,
      default: 0,
      min: 0
    },
    coupon: {
      code: {
        type: String,
        trim: true
      },
      discount_type: {
        type: String,
        enum: ['percentage', 'fixed']
      },
      discount_value: {
        type: Number
      },
      discount_amount: {
        type: Number
      }
    },
    coupon_discount: {
      type: Number,
      default: 0,
      min: 0
    },
    plan: {
      _id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Plan'
      },
      name: {
        type: String,
        trim: true
      },
      months: {
        type: Number
      },
      discount: {
        type: Number
      },
      discount_type: {
        type: String,
        enum: ['percentage', 'fixed']
      }
    },
    plan_discount: {
      type: Number,
      default: 0,
      min: 0
    },
    payment_response: {
      type: Object
    }
  },
  { timestamps: true }
);

// Index for efficient querying
payment_schema.index({ user: 1, status: 1 });
payment_schema.index({ order_id: 1 });
payment_schema.index({ payment_id: 1 });

const Payment = mongoose.model('Payment', payment_schema);

module.exports = Payment;
