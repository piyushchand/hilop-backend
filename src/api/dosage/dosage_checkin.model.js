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

// Main schema for dosage tracking
const dosage_checkin_schema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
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
  },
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
  }
}, {
  timestamps: true
});

// Create a compound index to ensure uniqueness for user-product-order combination
dosage_checkin_schema.index({ user: 1, product: 1, order: 1 }, { unique: true });

module.exports = mongoose.model('DosageCheckin', dosage_checkin_schema);
