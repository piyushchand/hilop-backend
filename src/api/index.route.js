/**
 * API Routes Index
 * Combines all API routes
 */
const express = require('express');
const router = express.Router();

// Import route modules
const auth_routes = require('./auth/auth.route');
const user_routes = require('./user/user.route');
const product_routes = require('./product/product.route');
const review_routes = require('./review/review.route');
const upload_routes = require('./upload/upload.route');
const test_routes = require('./test/test.route');

// Mount routes
router.use('/auth', auth_routes);
router.use('/user', user_routes);
router.use('/products', product_routes);
router.use('/reviews', review_routes);
router.use('/upload', upload_routes);
router.use('/test', test_routes);

// Health check route
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'API is running',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
