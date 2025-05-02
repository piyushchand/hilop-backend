const { validationResult } = require('express-validator');
const Test = require('./test.model');
const asyncHandler = require('../../../middleware/async');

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

  // Create new test
  const test = await Test.create(req.body);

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
  // Get all tests but only return titles and _id
  const tests = await Test.find().select('title_en title_hi created_at');

  // Return response
  res.status(200).json({
    success: true,
    count: tests.length,
    data: tests
  });
});

/**
 * @desc    Get single test by ID with full details
 * @route   GET /api/v1/tests/:id
 * @access  Public
 */
exports.get_test = asyncHandler(async (req, res) => {
  // Find test by ID
  const test = await Test.findById(req.params.id);

  // Check if test exists
  if (!test) {
    return res.status(404).json({
      success: false,
      message: 'Test not found'
    });
  }

  // Return response
  res.status(200).json({
    success: true,
    data: test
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

  // Delete test
  await test.deleteOne();

  // Return response
  res.status(200).json({
    success: true,
    message: 'Test deleted successfully',
    data: {}
  });
});
