const { validationResult } = require('express-validator');
const Test = require('./test.model');
const Product = require('../product/product.model');
const asyncHandler = require('../../../middleware/async');
const mongoose = require('mongoose');

/**
 * Helper function to format test data based on language preference
 * @param {Object} test - The test object
 * @param {String} lang - Language preference ('en' or 'hi')
 * @returns {Object} - Formatted test object
 */
const format_test_for_language = (test, lang = null) => {
  const test_obj = test.toObject();
  const formatted_test = { ...test_obj };

  // If no specific language is requested, return data in both languages
  if (!lang) {
    return formatted_test;
  }

  // Format title based on language
  if (lang === 'en') {
    formatted_test.title = test_obj.title_en;
    delete formatted_test.title_en;
    delete formatted_test.title_hi;
  } else if (lang === 'hi') {
    formatted_test.title = test_obj.title_hi;
    delete formatted_test.title_en;
    delete formatted_test.title_hi;
  }

  // Format questions and answers
  if (formatted_test.questions && Array.isArray(formatted_test.questions)) {
    formatted_test.questions = formatted_test.questions.map(question => {
      const formatted_question = {
        _id: question._id,
        text: lang === 'en' ? question.text_en : question.text_hi
      };

      // Format answers
      if (question.answers && Array.isArray(question.answers)) {
        formatted_question.answers = question.answers.map(answer => ({
          _id: answer._id,
          text: lang === 'en' ? answer.text_en : answer.text_hi
        }));
      }

      return formatted_question;
    });
  }

  return formatted_test;
};

/**
 * @desc    Create a new test
 * @route   POST /api/v1/tests
 * @access  Private
 */
exports.create_test = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Check if product exists
  const product = await Product.findById(req.body.product_id);
  if (!product) {
    return res.status(404).json({
      success: false,
      message: 'Product not found'
    });
  }

  // Check if product already has a test
  if (product.test_id) {
    return res.status(400).json({
      success: false,
      message: 'Product already has a test associated with it'
    });
  }

  // Create new test
  const test = await Test.create(req.body);

  // Set test ID in product
  await Product.findByIdAndUpdate(
    req.body.product_id,
    { test_id: test._id },
    { new: true }
  );

  // Return response
  res.status(201).json({
    success: true,
    message: 'Test created successfully',
    data: test
  });
});

/**
 * @desc    Get all tests (only titles and IDs)
 * @route   GET /api/v1/tests
 * @access  Public
 */
exports.get_tests = asyncHandler(async (req, res) => {
  // Get language preference (null if not specified)
  const lang = req.query.lang || null;
  
  // Get all tests but only return titles and _id
  const tests = await Test.find().select('title_en title_hi created_at');
  
  // Format tests for language if specified
  const formatted_tests = lang ? tests.map(test => {
    return {
      _id: test._id,
      title: lang === 'en' ? test.title_en : test.title_hi,
      created_at: test.created_at
    };
  }) : tests;

  // Return response
  res.status(200).json({
    success: true,
    count: formatted_tests.length,
    data: formatted_tests
  });
});

/**
 * @desc    Get single test by ID with full details
 * @route   GET /api/v1/tests/:id
 * @access  Public
 */
exports.get_test = asyncHandler(async (req, res) => {
  // Get language preference (null if not specified)
  const lang = req.query.lang || null;
  
  // Find test by ID
  const test = await Test.findById(req.params.id);

  // Check if test exists
  if (!test) {
    return res.status(404).json({
      success: false,
      message: 'Test not found'
    });
  }
  
  // Format test for language if specified
  const formatted_test = lang ? format_test_for_language(test, lang) : test;

  // Return response
  res.status(200).json({
    success: true,
    data: formatted_test
  });
});

/**
 * @desc    Update a test
 * @route   PUT /api/v1/tests/:id
 * @access  Private
 */
exports.update_test = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  // Find and update test
  let test = await Test.findById(req.params.id);

  // Check if test exists
  if (!test) {
    return res.status(404).json({
      success: false,
      message: 'Test not found'
    });
  }

  // If product_id is being updated, handle the change
  if (req.body.product_id && test.product_id.toString() !== req.body.product_id) {
    // Check if new product exists
    const new_product = await Product.findById(req.body.product_id);
    if (!new_product) {
      return res.status(404).json({
        success: false,
        message: 'New product not found'
      });
    }
    
    // Check if new product already has a test
    if (new_product.test_id) {
      return res.status(400).json({
        success: false,
        message: 'New product already has a test associated with it'
      });
    }

    // Remove test from old product
    await Product.findByIdAndUpdate(
      test.product_id,
      { test_id: null }
    );

    // Set test for new product
    await Product.findByIdAndUpdate(
      req.body.product_id,
      { test_id: test._id }
    );
  }

  // Update test
  test = await Test.findByIdAndUpdate(
    req.params.id, 
    req.body, 
    { 
      new: true, 
      runValidators: true 
    }
  );

  // Return response
  res.status(200).json({
    success: true,
    message: 'Test updated successfully',
    data: test
  });
});

/**
 * @desc    Delete a test
 * @route   DELETE /api/v1/tests/:id
 * @access  Private
 */
exports.delete_test = asyncHandler(async (req, res) => {
  // Find test by ID
  const test = await Test.findById(req.params.id);

  // Check if test exists
  if (!test) {
    return res.status(404).json({
      success: false,
      message: 'Test not found'
    });
  }

  // Remove test from product
  await Product.findByIdAndUpdate(
    test.product_id,
    { test_id: null }
  );

  // Delete test
  await test.deleteOne();

  // Return response
  res.status(200).json({
    success: true,
    message: 'Test deleted successfully',
    data: {}
  });
});
