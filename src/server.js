/**
 * Server Entry Point
 * Bootstraps the Express application
 */
const dotenv = require('dotenv');
dotenv.config({ path: '../.env' });
// Load environment variables
// dotenv.config();

const app = require('./app');
const connect_db = require('../config/database');
const config = require('../config/config');
const firebase = require('../config/firebase');
const initialize_reminder_cron = require('../scripts/reminder_cron');

// Connect to MongoDB
connect_db();

// Start server
const port = config.port;
const server = app.listen(port, () => {
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${port}`);
  
  // Initialize Firebase Admin SDK
  firebase.initialize_firebase();
  
  // Start medication reminder cron job
  initialize_reminder_cron();
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.error(`Error: ${err.message}`);
  // Close server & exit process
  server.close(() => process.exit(1));
});
