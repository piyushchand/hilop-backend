/**
 * Medication Reminder model schema
 * Defines the structure for medication reminders in the database
 */
const mongoose = require('mongoose');

// Reminder time schema (sub-document)
const ReminderTimeSchema = new mongoose.Schema({
  time: {
    type: String,
    required: [true, 'Reminder time is required'],
    validate: {
      validator: function(v) {
        return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
      },
      message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
    }
  },
  enabled: {
    type: Boolean,
    default: true
  },
  last_notification_sent: {
    type: Date
  }
}, { _id: false });

// Medication Reminder Schema
const ReminderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required']
  },
  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: [true, 'Order ID is required']
  },
  product_name: {
    type: String,
    required: [true, 'Product name is required']
  },
  morning_reminder: {
    type: ReminderTimeSchema
  },
  afternoon_reminder: {
    type: ReminderTimeSchema
  },
  night_reminder: {
    type: ReminderTimeSchema
  },
  start_date: {
    type: Date,
    required: [true, 'Start date is required'],
    default: Date.now
  },
  end_date: {
    type: Date
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Create compound index for user and product to efficiently query reminders
ReminderSchema.index({ user: 1, product: 1 });

module.exports = mongoose.model('Reminder', ReminderSchema);
