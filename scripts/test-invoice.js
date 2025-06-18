/**
 * Test script for invoice download functionality
 * 
 * This script tests the invoice generator directly without going through the API
 * to verify that PDF generation works correctly with various order data scenarios
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { generateInvoice } = require('../utils/invoiceGenerator');
require('dotenv').config();

// Connect to MongoDB - using direct connection string for testing
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/hilop';

mongoose.connect(MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('MongoDB Connected'))
.catch(err => {
  console.error('MongoDB connection error:', err);
  process.exit(1);
});

// Import Order model
const Order = require('../src/api/order/order.model');

/**
 * Test invoice generation with a real order
 */
async function testInvoiceGeneration() {
  try {
    // Find a real order from the database
    const order = await Order.findOne()
      .populate({
        path: 'user',
        select: 'name email mobile_number addresses'
      });
    
    if (!order) {
      console.error('No orders found in the database');
      process.exit(1);
    }
    
    console.log(`Testing invoice generation for order: ${order.order_number}`);
    
    // Create output directory if it doesn't exist
    const outputDir = path.join(__dirname, 'test-output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir);
    }
    
    // Create a write stream for the PDF
    const outputPath = path.join(outputDir, `invoice-${order.order_number}.pdf`);
    const writeStream = fs.createWriteStream(outputPath);
    
    // Generate the invoice
    await generateInvoice(order, writeStream);
    
    console.log(`Invoice generated successfully: ${outputPath}`);
    
    // Test with a modified order to simulate edge cases
    console.log('Testing with edge cases...');
    
    // Create a copy of the order with missing/invalid data
    const edgeCaseOrder = JSON.parse(JSON.stringify(order));
    
    // Remove shipping address
    edgeCaseOrder.shipping_address = null;
    
    // Set some fields to invalid values
    edgeCaseOrder.subtotal = 'invalid';
    edgeCaseOrder.items[0].price = NaN;
    if (edgeCaseOrder.items.length > 1) {
      delete edgeCaseOrder.items[1].total;
    }
    
    // Create a write stream for the edge case PDF
    const edgeCaseOutputPath = path.join(outputDir, `invoice-edge-case.pdf`);
    const edgeCaseWriteStream = fs.createWriteStream(edgeCaseOutputPath);
    
    // Generate the invoice for edge case
    await generateInvoice(edgeCaseOrder, edgeCaseWriteStream);
    
    console.log(`Edge case invoice generated successfully: ${edgeCaseOutputPath}`);
    
    console.log('All tests completed successfully!');
  } catch (error) {
    console.error('Error testing invoice generation:', error);
  } finally {
    // Disconnect from MongoDB
    try {
      await mongoose.disconnect();
    } catch (err) {
      console.error('Error disconnecting from MongoDB:', err);
    }
    process.exit(0);
  }
}

// Run the test
testInvoiceGeneration();
