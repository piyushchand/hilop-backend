/**
 * Weight Loss Tracking Model
 * Stores user weight loss tracking data with images
 */
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// Schema for individual tracking entries
const tracking_entry_schema = new Schema({
  image_url: {
    type: String,
    required: true
  },
  uploaded_at: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

// Main weight loss tracking schema
const weight_loss_tracking_schema = new Schema({
  user: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  entries: [tracking_entry_schema],
  active: {
    type: Boolean,
    default: true
  }
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Add index for faster queries
weight_loss_tracking_schema.index({ user: 1 });

// Virtual for entry count
weight_loss_tracking_schema.virtual('entry_count').get(function() {
  return this.entries.length;
});

// Create the model
const WeightLossTracking = mongoose.model('WeightLossTracking', weight_loss_tracking_schema);

module.exports = WeightLossTracking;
