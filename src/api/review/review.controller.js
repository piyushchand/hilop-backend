/**
 * Review Controller
 * Handles review creation and retrieval operations
 */
const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const Review = require('./review.model');
const User = require('../user/user.model');
const async_handler = require('../../../middleware/async');

/**
 * @desc    Create a new review
 * @route   POST /api/v1/reviews
 * @access  Private
 */
exports.create_review = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { rating, description, product } = req.body;

  // Create new review
  const review = await Review.create({
    user: req.user.id,
    product,
    rating,
    description
  });

  res.status(201).json({
    success: true,
    message: 'Review submitted successfully',
    data: review
  });
});

/**
 * @desc    Get paginated list of reviews
 * @route   GET /api/v1/reviews
 * @access  Public
 */
exports.get_reviews = async_handler(async (req, res) => {
  // Parse pagination parameters
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  
  // Build query
  const query_conditions = {};
  
  // Add product filter if provided
  if (req.query.product) {
    query_conditions.product = req.query.product;
  }
  
  // Add featured filter if provided
  if (req.query.featured === 'true') {
    query_conditions.is_featured = true;
  } else if (req.query.featured === 'false') {
    query_conditions.is_featured = false;
  }

  // Get total count for pagination info
  const total = await Review.countDocuments(query_conditions);
  
  // Get reviews with pagination
  const reviews = await Review.find(query_conditions)
    .populate('user', 'name')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
  
  // Calculate rating statistics
  const ratings = await Review.aggregate([
    { $match: query_conditions },
    { 
      $group: {
        _id: null,
        average_rating: { $avg: '$rating' },
        rating_distribution: {
          $push: '$rating'
        }
      }
    }
  ]);
  
  // Process rating data
  const rating_stats = {
    average_rating: 0,
    rating_counts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  };
  
  if (ratings.length > 0) {
    rating_stats.average_rating = parseFloat(ratings[0].average_rating.toFixed(1));
    ratings[0].rating_distribution.forEach(rating => {
      rating_stats.rating_counts[rating] += 1;
    });
  }
  
  // Calculate pagination info
  const total_pages = Math.ceil(total / limit);
  const has_next_page = page < total_pages;
  const has_prev_page = page > 1;
  
  res.status(200).json({
    success: true,
    count: reviews.length,
    pagination: {
      total,
      total_pages,
      current_page: page,
      has_next_page,
      has_prev_page,
      limit
    },
    ratings: rating_stats,
    data: reviews
  });
});

/**
 * @desc    Check if user can review a product
 * @route   GET /api/v1/reviews/can-review/:product_id
 * @access  Private
 */
exports.can_review_product = async_handler(async (req, res) => {
  const { product_id } = req.params;
  
  // Get current user with purchased products
  const user = await User.findById(req.user.id).select('purchased_products');
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }
  
  // Check if product is in user's purchased products
  const can_review = user.purchased_products.some(
    (purchased_product) => purchased_product.toString() === product_id
  );
  
  res.status(200).json({
    success: true,
    data: {
      can_review
    }
  });
});
