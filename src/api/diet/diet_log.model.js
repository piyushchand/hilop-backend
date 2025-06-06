const mongoose = require('mongoose');

// Define schema for tracking each diet item consumed
const ConsumedItemSchema = new mongoose.Schema({
  meal_time_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'MealTime'
  },
  diet_item_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'DietItem'
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  calories: {
    type: Number,
    required: true,
    min: 0
  },
  is_checked: {
    type: Boolean,
    default: false
  },
  checked_at: {
    type: Date,
    default: null
  },
  image: {
    type: String,
    default: ''
  },
  best_choice: {
    type: Boolean,
    default: false
  }
}, { timestamps: false });

// Schema for meal time sections in the log
const MealTimeLogSchema = new mongoose.Schema({
  meal_time_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'MealTime'
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  total_consumed_calories: {
    type: Number,
    default: 0
  },
  max_calories: {
    type: Number,
    required: true
  },
  items: [ConsumedItemSchema]
});

// Main diet log schema to track daily diet
const DietLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    required: true,
    default: function() {
      const today = new Date();
      return new Date(today.getFullYear(), today.getMonth(), today.getDate());
    }
  },
  total_calories: {
    type: Number,
    default: 0
  },
  daily_target: {
    type: Number,
    default: 1200
  },
  meal_times: [MealTimeLogSchema]
}, { timestamps: true });

// Create compound index for faster querying of user's logs by date
DietLogSchema.index({ user: 1, date: -1 });

const DietLog = mongoose.model('DietLog', DietLogSchema);

module.exports = DietLog;
