const mongoose = require('mongoose');

// Define diet item schema
const DietItemSchema = new mongoose.Schema({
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
  image: {
    type: String,
    default: ''
  },
  best_choice: {
    type: Boolean,
    default: false
  }
});

// Define meal time schema
const MealTimeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  max_calories: {
    type: Number,
    required: true,
    min: 0
  },
  options: [DietItemSchema]
});

// Main diet plan schema - Single document approach
const DietPlanSchema = new mongoose.Schema({
  daily_calories_target: {
    type: Number,
    default: 1200
  },
  meal_times: [MealTimeSchema]
}, { timestamps: true });

const DietPlan = mongoose.model('DietPlan', DietPlanSchema);

module.exports = DietPlan;
