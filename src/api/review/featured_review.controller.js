/**
 * Featured Review Controller
 * Manages operations for featured reviews
 */
const mongoose = require('mongoose');
const async_handler = require('../../../middleware/async');
const Review = require('./review.model');

/**
 * @desc    Set a review as featured
 * @route   PUT /api/v1/reviews/:id/feature
 * @access  Admin
 */
exports.feature_review = async_handler(async (req, res) => {
  const review_id = req.params.id;
  
  // Check if valid ObjectId
  if (!mongoose.Types.ObjectId.isValid(review_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid review ID format'
    });
  }
  
  // Find the review
  const review = await Review.findById(review_id);
  
  // Check if review exists
  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found'
    });
  }
  
  // Update review to featured
  review.is_featured = true;
  await review.save();
  
  res.status(200).json({
    success: true,
    message: 'Review set as featured',
    data: review
  });
});

/**
 * @desc    Remove featured status from a review
 * @route   PUT /api/v1/reviews/:id/unfeature
 * @access  Admin
 */
exports.unfeature_review = async_handler(async (req, res) => {
  const review_id = req.params.id;
  
  // Check if valid ObjectId
  if (!mongoose.Types.ObjectId.isValid(review_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid review ID format'
    });
  }
  
  // Find the review
  const review = await Review.findById(review_id);
  
  // Check if review exists
  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found'
    });
  }
  
  // Update review to unfeatured
  review.is_featured = false;
  await review.save();
  
  res.status(200).json({
    success: true,
    message: 'Review removed from featured',
    data: review
  });
});

/**
 * @desc    Get all featured reviews
 * @route   GET /api/v1/reviews/featured
 * @access  Public
 */
exports.get_featured_reviews = async_handler(async (req, res) => {
  // Parse pagination parameters
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  
  const query_conditions = { is_featured: true };
  
  // Add product filter if provided
  if (req.query.product) {
    query_conditions.product = req.query.product;
  }
  
  // Get total count for pagination info
  const total = await Review.countDocuments(query_conditions);
  
  // Get featured reviews with pagination
  const featured_reviews = await Review.find(query_conditions)
    .populate('user', 'name')
    .populate('product', 'name')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
  
  // Calculate pagination info
  const total_pages = Math.ceil(total / limit);
  const has_next_page = page < total_pages;
  const has_prev_page = page > 1;
  
  res.status(200).json({
    success: true,
    count: featured_reviews.length,
    pagination: {
      total,
      total_pages,
      current_page: page,
      has_next_page,
      has_prev_page,
      limit
    },
    data: featured_reviews
  });
});
