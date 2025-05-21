const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const error_handler = require('../middleware/error');
const upload_error_handler = require('../middleware/upload_error');
const raw_body_middleware = require('../middleware/raw_body');
const config = require('../config/config');

// Create Express app
const app = express();

// Raw body middleware for webhooks
app.use(raw_body_middleware);

// Body parser
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Enable CORS
app.use(cors(config.cors_options));

// Set security headers
app.use(helmet());

// Dev logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Handle upload errors
app.use(upload_error_handler);

// Mount routes
const api_routes = require('./api/index.route');
app.use('/api/v1', api_routes);

// Static folder
app.use(express.static('public'));

// Handle 404 routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

// Error handling middleware
app.use(error_handler);

module.exports = app;
