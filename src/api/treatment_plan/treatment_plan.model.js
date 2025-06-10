const mongoose = require('mongoose');

/**
 * Treatment Plan Schema
 * Tracks recommended products, dosage schedule, and purchase progress
 */
const treatment_plan_schema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  product_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  test_result_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'TestResult',
    required: true
  },
  total_count: {
    type: Number,
    required: true,
    min: 1
  },
  purchased_count: {
    type: Number,
    default: 0
  },
  image_url: {
    type: String,
    default: null
  },
  dosage_schedule: {
    type: String,
    default: null  // Format: "1-0-1" (morning-afternoon-evening)
  },
  is_completed: {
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
}, {
  timestamps: {
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  }
});

// Pre-save middleware to check if the plan is completed
treatment_plan_schema.pre('save', function(next) {
  if (this.purchased_count >= this.total_count) {
    this.is_completed = true;
  }
  next();
});

module.exports = mongoose.model('TreatmentPlan', treatment_plan_schema);
