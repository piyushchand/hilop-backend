/**
 * Prescription model schema
 * Defines the structure for prescription data in the database
 */
const mongoose = require('mongoose');

// Prescription Item Schema (sub-document)
const PrescriptionItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required']
  },
  name: {
    type: String,
    required: [true, 'Product name is required']
  },
  dosage_instruction: {
    en: { type: String },
    hi: { type: String }
  },
  take_in_morning: {
    type: Boolean,
    default: false
  },
  morning_time: {
    type: String,
    default: "08:00"
  },
  take_in_afternoon: {
    type: Boolean,
    default: false
  },
  afternoon_time: {
    type: String,
    default: "13:00"
  },
  take_in_night: {
    type: Boolean,
    default: false
  },
  night_time: {
    type: String,
    default: "20:00"
  }
}, { _id: false });

// Prescription Schema
const PrescriptionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: [true, 'Order ID is required'],
    unique: true
  },
  order_number: {
    type: String
  },
  order_date: {
    type: Date,
    required: [true, 'Order date is required']
  },
  items: {
    type: [PrescriptionItemSchema],
    required: [true, 'Prescription items are required'],
    validate: {
      validator: function(items) {
        return items.length > 0;
      },
      message: 'At least one item is required'
    }
  },
  notes: {
    type: String
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Prescription', PrescriptionSchema);
