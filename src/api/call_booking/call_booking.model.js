const mongoose = require('mongoose');

const CallBookingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false // Optional, as non-registered users can also book calls
  },
  name: {
    type: String,
    required: [true, 'Please provide your name'],
    trim: true
  },
  phone_number: {
    type: String,
    required: [true, 'Please provide your phone number'],
    trim: true,
    // Remove '+' sign if present
    set: (value) => value.replace(/^\+/, '')
  },
  description: {
    type: String,
    required: [true, 'Please provide a description of your issue or query'],
    trim: true
  },
  status: {
    type: String,
    enum: ['pending', 'contacted', 'resolved'],
    default: 'pending'
  },
  is_resolved: {
    type: Boolean,
    default: false
  },
  admin_notes: {
    type: String,
    default: ''
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

// Update the timestamp before saving
CallBookingSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

module.exports = mongoose.model('CallBooking', CallBookingSchema);
