/**
 * Product Controller
 * Handles product creation, update, retrieval and deletion
 */
const { validationResult } = require('express-validator');
const Product = require('./product.model');
const Review = require('../review/review.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose');

/**
 * Helper function to format product data based on language preference
 * @param {Object} product - The product object
 * @param {String} lang - Language preference ('en' or 'hi')
 * @returns {Object} - Formatted product object
 */
const format_product_for_language = (product, lang = null) => {
  const product_obj = product.toObject();
  const formatted_product = { ...product_obj };

  // If no specific language is requested, return data in both languages
  if (!lang) {
    return formatted_product;
  }

  // Format translatable string fields
  const string_fields = ['name', 'label', 'description', 'how_to_use', 'how_it_works'];
  string_fields.forEach(field => {
    if (product_obj[field] && product_obj[field][lang]) {
      formatted_product[field] = product_obj[field][lang];
    } else if (product_obj[field] && product_obj[field].en) {
      // Fallback to English if requested language not available
      formatted_product[field] = product_obj[field].en;
    }
  });

  // Format translatable array fields
  if (product_obj.description_tags && product_obj.description_tags[lang]) {
    formatted_product.description_tags = product_obj.description_tags[lang];
  } else if (product_obj.description_tags && product_obj.description_tags.en) {
    formatted_product.description_tags = product_obj.description_tags.en;
  }

  // Format nested translatable fields in arrays
  if (product_obj.why_choose_us && Array.isArray(product_obj.why_choose_us)) {
    formatted_product.why_choose_us = product_obj.why_choose_us.map(item => ({
      title: item.title && (item.title[lang] || item.title.en),
      description: item.description && (item.description[lang] || item.description.en)
    }));
  }

  if (product_obj.key_ingredients && Array.isArray(product_obj.key_ingredients)) {
    formatted_product.key_ingredients = product_obj.key_ingredients.map(item => ({
      image: item.image,
      title: item.title && (item.title[lang] || item.title.en),
      description: item.description && (item.description[lang] || item.description.en)
    }));
  }

  if (product_obj.faqs && Array.isArray(product_obj.faqs)) {
    formatted_product.faqs = product_obj.faqs.map(item => ({
      question: item.question && (item.question[lang] || item.question.en),
      answer: item.answer && (item.answer[lang] || item.answer.en)
    }));
  }

  return formatted_product;
};

/**
 * @desc    Create a new product
 * @route   POST /api/v1/products
 * @access  Private/Admin
 */
exports.create_product = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Extract product data from request body
  const {
    images,
    name,
    label,
    description,
    description_tags,
    how_to_use,
    why_choose_us,
    key_ingredients,
    how_it_works,
    price,
    category,
    faqs,
    duration_days,
    prescription
  } = req.body;

  // Create new product
  const product = await Product.create({
    images,
    name,
    label,
    description,
    description_tags,
    how_to_use,
    why_choose_us,
    key_ingredients,
    how_it_works,
    price,
    category,
    faqs,
    duration_days,
    prescription
  });

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: product
  });
});

/**
 * @desc    Update a product
 * @route   PUT /api/v1/products/:id
 * @access  Private/Admin
 */
exports.update_product = async_handler(async (req, res) => {
  // Check for validation errors
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const product_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(product_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID format'
    });
  }

  // Find product and update
  const product = await Product.findByIdAndUpdate(
    product_id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  );

  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  res.status(200).json({
    success: true,
    data: product
  });
});

/**
 * @desc    Delete a product and its reviews
 * @route   DELETE /api/v1/products/:id
 * @access  Private/Admin
 */
exports.delete_product = async_handler(async (req, res) => {
  const product_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(product_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID format'
    });
  }

  // Find the product
  const product = await Product.findById(product_id);

  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  // Delete all reviews associated with this product
  await Review.deleteMany({ product: product_id });

  // Delete the product
  await product.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Product and associated reviews deleted successfully'
  });
});

/**
 * @desc    Get all products with pagination
 * @route   GET /api/v1/products
 * @access  Public
 */
exports.get_products = async_handler(async (req, res) => {
  // Check for validation errors
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  // Get language preference (null if not specified)
  const lang = req.query.lang || null;

  // Parse pagination parameters
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  
  // Build query
  const query_obj = {};
  
  // Filter by active status
  if (req.query.active === 'true') {
    query_obj.is_active = true;
  } else if (req.query.active === 'false') {
    query_obj.is_active = false;
  } else if (req.query.show_inactive !== 'true') {
    // Default behavior: only show active products unless explicitly requested
    query_obj.is_active = true;
  }
  
  // Filter by category
  if (req.query.category) {
    query_obj.category = req.query.category;
  }
  
  // Get total count for pagination info
  const total = await Product.countDocuments(query_obj);
  
  // Get products with pagination
  const products = await Product.find(query_obj)
    .select('name price images label for is_active prescription category test_id duration_days')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // Format products for language
  const formatted_products = products.map(product => {
    const product_obj = product.toObject();
    
    // If no specific language is requested, return data in both languages
    if (!lang) {
      return product_obj;
    }
    
    // For list view, we only need to format the name and label fields
    if (product_obj.name) {
      product_obj.name = product_obj.name[lang] || product_obj.name.en;
    }
    if (product_obj.label) {
      product_obj.label = product_obj.label[lang] || product_obj.label.en;
    }
    if (product_obj.for) {
      product_obj.for = product_obj.for[lang] || product_obj.for.en;
    }
    return product_obj;
  });
  
  // Calculate pagination info
  const total_pages = Math.ceil(total / limit);
  const has_next_page = page < total_pages;
  const has_prev_page = page > 1;
  
  res.status(200).json({
    success: true,
    count: formatted_products.length,
    pagination: {
      total,
      total_pages,
      current_page: page,
      has_next_page,
      has_prev_page,
      limit
    },
    data: formatted_products
  });
});

/**
 * @desc    Get a single product by ID with review statistics and tests
 * @route   GET /api/v1/products/:id
 * @access  Public
 */
exports.get_product = async_handler(async (req, res) => {
  const product_id = req.params.id;
  
  // Get language preference (null if not specified)
  const lang = req.query.lang || null;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(product_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid product ID format'
    });
  }

  // Find product without populating test details
  const product = await Product.findById(product_id);

  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  // If product is inactive and not explicitly requested to see inactive products
  if (!product.is_active && req.query.show_inactive !== 'true') {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  // Get review statistics
  const review_stats = await Review.aggregate([
    { $match: { product: mongoose.Types.ObjectId.createFromHexString(product_id) } },
    { 
      $group: {
        _id: null,
        total_count: { $sum: 1 },
        average_rating: { $avg: '$rating' },
        rating_counts: {
          $push: '$rating'
        }
      }
    }
  ]);

  // Process rating counts by star
  let review_data = {
    total_count: 0,
    average_rating: 0,
    rating_distribution: {
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      '5': 0
    }
  };

  if (review_stats.length > 0) {
    const stats = review_stats[0];
    review_data.total_count = stats.total_count;
    review_data.average_rating = parseFloat(stats.average_rating.toFixed(1));
    
    // Count occurrences of each rating
    stats.rating_counts.forEach(rating => {
      review_data.rating_distribution[rating] += 1;
    });
  }

  // Format product for language
  const formatted_product = format_product_for_language(product, lang);

  // Keep test_id as is - no need to format or rename
  // The test_id will be included in the response if it exists

  res.status(200).json({
    success: true,
    data: {
      ...formatted_product,
      reviews: review_data
    }
  });
});
