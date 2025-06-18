const mongoose = require('mongoose');

const TimeSlotSchema = new mongoose.Schema({
  time: {
    type: String, // Format: "HH:MM AM/PM" (e.g., "02:30 PM")
    required: [true, 'Please provide a time for the slot'],
    trim: true
  },
  is_default_enabled: {
    type: Boolean,
    default: false, // By default all slots are disabled
    description: 'If true, this time slot is available every day by default'
  },
  enabled_dates: [{
    // Specific dates when this time slot is enabled
    date: {
      type: Date,
      required: true
    }
  }],
  booked_dates: [{
    // Specific dates when this time slot is booked
    date: {
      type: Date,
      required: true
    },
    booking_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CallBooking',
      required: true
    }
  }],
  created_by: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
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
TimeSlotSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

// Method to check if a timeslot is available on a specific date
TimeSlotSchema.methods.is_available_on_date = function(date) {
  // Convert to date-only string for comparison (YYYY-MM-DD)
  const date_string = new Date(date).toISOString().split('T')[0];
  
  // Check if there's a specific date enabled for this time slot
  const date_enabled = this.enabled_dates.some(
    enabled_date => new Date(enabled_date.date).toISOString().split('T')[0] === date_string
  );
  
  // Check if the slot is already booked for this date
  const is_booked = this.booked_dates.some(
    booked_date => new Date(booked_date.date).toISOString().split('T')[0] === date_string
  );
  
  // Slot is available if: it's enabled (either specifically or by default) AND not already booked
  return (date_enabled || this.is_default_enabled) && !is_booked;
};

module.exports = mongoose.model('TimeSlot', TimeSlotSchema);
