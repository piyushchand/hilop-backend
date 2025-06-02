/**
 * Dosage Check-in Model
 * Tracks user dosage check-ins for medication reminders
 */
const mongoose = require('mongoose');

// Define the schema for individual check-ins
const check_in_schema = new mongoose.Schema({
  date: {
    type: Date,
    required: true
  },
  time_of_day: {
    type: String,
    enum: ['morning', 'afternoon', 'night'],
    required: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  checked_in: {
    type: Boolean,
    default: false
  },
  checked_in_at: {
    type: Date,
    default: null
  }
}, { _id: true });

// Define reminder settings schema
const reminder_settings_schema = new mongoose.Schema({
  enabled: {
    type: Boolean,
    default: false
  },
  morning_time: {
    type: String,
    default: '09:00'
  },
  afternoon_time: {
    type: String,
    default: '14:00'
  },
  night_time: {
    type: String,
    default: '21:00'
  }
});

// Define product tracking schema to track multiple products
const product_tracking_schema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true
  },
  start_date: {
    type: Date,
    required: true
  },
  end_date: {
    type: Date,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true
  }
});

// Main schema for dosage tracking - one object per user
const dosage_checkin_schema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  products: [product_tracking_schema],
  check_ins: [check_in_schema],
  reminder_settings: {
    enabled: {
      type: Boolean,
      default: false
    },
    morning_time: {
      type: String,
      default: '09:00'
    },
    afternoon_time: {
      type: String,
      default: '14:00'
    },
    night_time: {
      type: String,
      default: '21:00'
    }
  },
  last_reminder_sent: {
    type: Date,
    default: null
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Create a unique index on user to ensure one dosage object per user
dosage_checkin_schema.index({ user: 1 }, { unique: true });

module.exports = mongoose.model('DosageCheckin', dosage_checkin_schema);
