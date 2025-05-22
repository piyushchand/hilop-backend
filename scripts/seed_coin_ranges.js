/**
 * Seed Coin Ranges
 * Script to initialize the coin ranges in the database
 */
const mongoose = require('mongoose');
const CoinRange = require('../src/api/coin/coin_range.model');
const config = require('../config/config');

// Connect to MongoDB
const connect_db = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1);
  }
};

const seed_coin_ranges = async () => {
  try {
    // Clear existing coin ranges
    await CoinRange.deleteMany({});
    console.log('Existing coin ranges cleared');
    
    // Create new coin ranges
    const coin_ranges = [
      {
        min_coins: 0,
        max_coins: 499,
        discount_percentage: 0,
        is_active: true
      },
      {
        min_coins: 500,
        max_coins: 1499,
        discount_percentage: 5,
        is_active: true
      },
      {
        min_coins: 1500,
        max_coins: 2000,
        discount_percentage: 10,
        is_active: true
      }
    ];
    
    await CoinRange.insertMany(coin_ranges);
    console.log('Coin ranges seeded successfully');
    
    return true;
  } catch (error) {
    console.error('Error seeding coin ranges:', error);
    return false;
  }
};

// Run the seeding process
const run = async () => {
  // Load environment variables
  require('dotenv').config();
  
  // Connect to database
  const conn = await connect_db();
  
  // Seed coin ranges
  const result = await seed_coin_ranges();
  
  // Disconnect from database
  await mongoose.disconnect();
  console.log('Database connection closed');
  
  // Exit with appropriate code
  process.exit(result ? 0 : 1);
};

run();
