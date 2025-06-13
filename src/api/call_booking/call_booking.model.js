const mongoose = require('mongoose');

const CallBookingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false // Optional, as non-registered users can also book calls
  },
  name: {
    type: String,
    trim: true
  },
  phone_number: {
    type: String,
    trim: true,
    // Remove '+' sign if present
    set: (value) => value && value.replace(/^\+/, '')
  },

  booking_date: {
    type: Date,
    required: [true, 'Please provide a booking date']
  },
  time_slot: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TimeSlot',
    required: [true, 'Please provide a time slot']
  },
  is_resolved: {
    type: Boolean,
    default: false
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
