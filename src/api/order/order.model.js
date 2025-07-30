/**
 * Order model schema
 * Defines the structure for order data in the database
 */
const mongoose = require('mongoose');

// Order Item Schema (sub-document)
const OrderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required']
  },
  name: {
    type: String,
    required: [true, 'Product name is required']
  },
  image: {
    type: String,
    default: ''
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [1, 'Quantity must be at least 1']
  },
  price: {
    type: Number,
    required: [true, 'Price is required'],
    min: [0, 'Price cannot be negative']
  },
  total: {
    type: Number,
    required: [true, 'Total is required'],
    min: [0, 'Total cannot be negative']
  }
}, { _id: false });

// Address Schema (sub-document)
const OrderAddressSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required']
  },
  phone_number: {
    type: String,
    required: [true, 'Phone number is required']
  },
  address: {
    type: String,
    required: [true, 'Address is required']
  },
  landmark: {
    type: String
  },
  city: {
    type: String,
    required: [true, 'City is required']
  },
  zipcode: {
    type: String,
    required: [true, 'Zipcode is required']
  },
  state: {
    type: String,
    required: [true, 'State is required']
  },
  country: {
    type: String,
    required: [true, 'Country is required']
  }
}, { _id: false });

// Payment Schema (sub-document)
const PaymentSchema = new mongoose.Schema({
  payment_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Payment'
  },
  method: {
    type: String,
    enum: ['razorpay', 'cod'],
    required: [true, 'Payment method is required']
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  razorpay_payment_id: {
    type: String
  },
  razorpay_order_id: {
    type: String
  },
  razorpay_signature: {
    type: String
  }
}, { _id: false });

// Coupon Schema (sub-document)
const OrderCouponSchema = new mongoose.Schema({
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

// Order Schema
const OrderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  order_number: {
    type: String,
    required: true,
    unique: true
  },
  items: {
    type: [OrderItemSchema],
    required: [true, 'Order items are required'],
    validate: {
      validator: function(items) {
        return items.length > 0;
      },
      message: 'At least one item is required'
    }
  },
  shipping_address: {
    type: OrderAddressSchema,
    required: [true, 'Shipping address is required']
  },
  payment: {
    type: PaymentSchema,
    required: [true, 'Payment information is required']
  },
  subtotal: {
    type: Number,
    required: [true, 'Subtotal is required'],
    min: [0, 'Subtotal cannot be negative']
  },
  shipping_fee: {
    type: Number,
    default: 0,
    min: [0, 'Shipping fee cannot be negative']
  },
  tax: {
    type: Number,
    default: 0,
    min: [0, 'Tax cannot be negative']
  },
  hilop_coins_used: {
    type: Number,
    default: 0,
    min: [0, 'Hilop coins used cannot be negative']
  },
  hilop_coins_discount: {
    type: Number,
    default: 0,
    min: [0, 'Hilop coins discount cannot be negative']
  },
  coin_discount_percentage: {
    type: Number,
    default: 0,
    min: [0, 'Coin discount percentage cannot be negative'],
    max: [100, 'Coin discount percentage cannot exceed 100']
  },
  coupon: {
    type: OrderCouponSchema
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
    min: [0, 'Plan discount cannot be negative']
  },
  total: {
    type: Number,
    required: [true, 'Total is required'],
    min: [0, 'Total cannot be negative']
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
    default: 'pending'
  },
  notes: {
    type: String
  },
  estimated_delivery_date: {
    type: Date
  },
  cancelled_at: {
    type: Date
  },
  shipping: {
    provider: {
      type: String,
      enum: ['delhivery', 'other'],
      default: 'delhivery'
    },
    waybill: {
      type: String
    },
    status: {
      type: String,
      default: 'pending'
    },
    status_code: {
      type: String
    },
    status_details: {
      type: String
    },
    status_date: {
      type: Date
    },
    tracking_url: {
      type: String
    }
  },
  cancelled_reason: {
    type: String
  },
  refund_status: {
    type: String,
    enum: ['not_applicable', 'pending', 'completed', 'failed'],
    default: 'not_applicable'
  },
  admin_notes: {
    type: String
  },
  waybill: {
    type: String
  },
  shipment_details: {
    weight: {
      type: Number,
      min: [0, 'Weight cannot be negative']
    },
    length: {
      type: Number,
      min: [0, 'Length cannot be negative']
    },
    width: {
      type: Number,
      min: [0, 'Width cannot be negative']
    },
    height: {
      type: Number,
      min: [0, 'Height cannot be negative']
    }
  }
}, {
  timestamps: true
});

// Generate a unique order number
OrderSchema.pre('save', async function(next) {
  if (this.isNew) {
    const date = new Date();
    const year = date.getFullYear().toString().substr(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    
    // Get the current year-month prefix
    const prefix = `HIL-${year}${month}-`;
    
    // Find the highest order number with the current prefix
    const highestOrder = await mongoose.model('Order')
      .findOne({ order_number: new RegExp(`^${prefix}`) })
      .sort({ order_number: -1 })
      .select('order_number');
    
    let nextCount = 1;
    
    // If we found an existing order with this prefix, extract its count and increment
    if (highestOrder) {
      const lastCountStr = highestOrder.order_number.split('-')[2];
      const lastCount = parseInt(lastCountStr, 10);
      if (!isNaN(lastCount)) {
        nextCount = lastCount + 1;
      }
    }
    
    // Generate the new order number with padded count
    this.order_number = `${prefix}${nextCount.toString().padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Order', OrderSchema);
