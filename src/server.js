/**
 * Server Entry Point
 * Bootstraps the Express application
 */
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

const app = require('./app');
const connect_db = require('../config/database');
const config = require('../config/config');

// Connect to MongoDB
connect_db();

// Start server
const port = config.port;
const server = app.listen(port, () => {
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${port}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.error(`Error: ${err.message}`);
  // Close server & exit process
  server.close(() => process.exit(1));
});
