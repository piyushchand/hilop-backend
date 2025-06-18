/**
 * Test script for invoice download API
 * 
 * This script tests the invoice download API endpoint directly
 * It makes a request to the API and saves the response to a file
 */
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config();

// Connect to MongoDB to get a valid order and user
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/hilop';

// Import models
const Order = require('../src/api/order/order.model');
const User = require('../src/api/user/user.model');

// API base URL
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api/v1';

/**
 * Get JWT token for authentication
 * @param {Object} user - User object with email and password
 * @returns {Promise<string>} - JWT token
 */
async function getAuthToken(email, password) {
  try {
    const response = await axios.post(`${API_BASE_URL}/auth/login`, {
      email,
      password
    });
    
    return response.data.token;
  } catch (error) {
    console.error('Error getting auth token:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Download invoice for an order
 * @param {string} orderId - Order ID
 * @param {string} token - JWT token
 * @returns {Promise<Buffer>} - PDF buffer
 */
async function downloadInvoice(orderId, token) {
  try {
    const response = await axios.get(`${API_BASE_URL}/orders/${orderId}/invoice`, {
      headers: {
        'Authorization': `Bearer ${token}`
      },
      responseType: 'arraybuffer'
    });
    
    return response.data;
  } catch (error) {
    console.error('Error downloading invoice:', error.response?.data || error.message);
    throw error;
  }
}

/**
 * Test invoice download API
 */
async function testInvoiceAPI() {
  let connection = null;
  
  try {
    // Connect to MongoDB
    connection = await mongoose.connect(MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('MongoDB Connected');
    
    // Find an admin user for authentication
    const adminUser = await User.findOne({ is_admin: true });
    if (!adminUser) {
      console.error('No admin user found in the database');
      process.exit(1);
    }
    
    // Find a valid order
    const order = await Order.findOne();
    if (!order) {
      console.error('No orders found in the database');
      process.exit(1);
    }
    
    console.log(`Testing invoice download API for order: ${order.order_number}`);
    
    // Get auth token (using admin credentials for testing)
    const token = await getAuthToken(adminUser.email, 'admin123'); // Replace with actual admin password
    
    // Download invoice
    const pdfBuffer = await downloadInvoice(order._id, token);
    
    // Create output directory if it doesn't exist
    const outputDir = path.join(__dirname, 'test-output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir);
    }
    
    // Save PDF to file
    const outputPath = path.join(outputDir, `api-invoice-${order.order_number}.pdf`);
    fs.writeFileSync(outputPath, pdfBuffer);
    
    console.log(`Invoice downloaded and saved to: ${outputPath}`);
    console.log('API test completed successfully!');
    
  } catch (error) {
    console.error('Error testing invoice API:', error);
  } finally {
    // Disconnect from MongoDB
    if (connection) {
      try {
        await mongoose.disconnect();
      } catch (err) {
        console.error('Error disconnecting from MongoDB:', err);
      }
    }
    process.exit(0);
  }
}

// Run the test
testInvoiceAPI();
