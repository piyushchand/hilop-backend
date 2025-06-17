/**
 * Review Routes
 * Routes for review operations
 */
const express = require('express');
const router = express.Router();
const review_controller = require('./review.controller');
const featured_review_controller = require('./featured_review.controller');
const { create_review_validation, pagination_validation, product_filter_validation } = require('./review.validator');
const { protect, authorize } = require('../../../middleware/auth');

// Get paginated list of reviews (public)
router.get('/', pagination_validation, review_controller.get_reviews);

// Get featured reviews (public)
router.get('/featured', pagination_validation, product_filter_validation, featured_review_controller.get_featured_reviews);

// Check if user can review a product (protected)
router.get('/can-review/:product_id', protect, review_controller.can_review_product);

// Create a new review (protected)
router.post('/', protect, create_review_validation, review_controller.create_review);

// Set a review as featured (admin only)
router.put('/:id/feature', protect, authorize('admin'), featured_review_controller.feature_review);

// Remove featured status from a review (admin only)
router.put('/:id/unfeature', protect, authorize('admin'), featured_review_controller.unfeature_review);

module.exports = router;
