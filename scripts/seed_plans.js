/**
 * Seed script for plan data
 * Creates default duration plans with discounts
 */
require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const Plan = require('../src/api/plan/plan.model');

// Get MongoDB URI from environment or use a default
const mongo_uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/hilop_db';

// Define seedPlans function
const seed_plans = async () => {
  try {
    // Clear existing plans
    await Plan.deleteMany({});
    console.log('Cleared existing plans');

    // Create default plans
    const plans = [
      {
        name: '1 Month',
        months: 1,
        discount: 0,
        discount_type: 'percentage',
        is_active: true
      },
      {
        name: '2 Months',
        months: 2,
        discount: 10,
        discount_type: 'percentage',
        is_active: true
      },
      {
        name: '3 Months',
        months: 3,
        discount: 15,
        discount_type: 'percentage',
        is_active: true
      },
      {
        name: '6 Months',
        months: 6,
        discount: 20,
        discount_type: 'percentage',
        is_active: true
      }
    ];

    await Plan.insertMany(plans);
    console.log('Default plans added successfully');
    
    process.exit(0);
  } catch (error) {
    console.error('Error seeding plan data:', error);
    process.exit(1);
  }
};

// Connect to MongoDB
mongoose.connect(mongo_uri, {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('MongoDB Connected');
  seed_plans();
}).catch(err => {
  console.error('Error connecting to MongoDB:', err);
  process.exit(1);
});
