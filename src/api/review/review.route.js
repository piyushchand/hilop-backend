/**
 * Review Routes
 * Routes for review operations
 */
const express = require('express');
const router = express.Router();
const review_controller = require('./review.controller');
const { create_review_validation, pagination_validation } = require('./review.validator');
const { protect } = require('../../../middleware/auth');

// Get paginated list of reviews (public)
router.get('/', pagination_validation, review_controller.get_reviews);

// Create a new review (protected)
router.post('/', protect, create_review_validation, review_controller.create_review);

module.exports = router;
