const { validationResult } = require('express-validator');
const Company = require('./company.model');
const asyncHandler = require('../../../middleware/async');

/**
 * @desc    Get company information
 * @route   GET /api/v1/company
 * @access  Public
 */
exports.get_company = asyncHandler(async (req, res) => {
  // Get company info - since we'll have only one company record, get the first one
  const company = await Company.findOne().sort('-created_at');

  if (!company) {
    return res.status(404).json({
      success: false,
      message: 'Company information not found'
    });
  }

  res.status(200).json({
    success: true,
    data: company
  });
});

/**
 * @desc    Create or update company information
 * @route   PUT /api/v1/company
 * @access  Admin
 */
exports.update_company = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const company_data = req.body;

  // Find existing company record or create new one
  let company = await Company.findOne();

  if (company) {
    // Update existing company
    company = await Company.findByIdAndUpdate(
      company._id,
      company_data,
      { new: true, runValidators: true }
    );
  } else {
    // Create new company record
    company = await Company.create(company_data);
  }

  res.status(200).json({
    success: true,
    message: 'Company information updated successfully',
    data: company
  });
});

/**
 * @desc    Get company details by ID
 * @route   GET /api/v1/company/:id
 * @access  Admin
 */
exports.get_company_by_id = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);

  if (!company) {
    return res.status(404).json({
      success: false,
      message: 'Company not found'
    });
  }

  res.status(200).json({
    success: true,
    data: company
  });
});

/**
 * @desc    Create new company
 * @route   POST /api/v1/company
 * @access  Admin
 */
exports.create_company = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  // Check if a company already exists
  const existing_company = await Company.findOne();
  if (existing_company) {
    return res.status(400).json({
      success: false,
      message: 'Company information already exists. Use PUT method to update.'
    });
  }

  // Create company
  const company = await Company.create(req.body);

  res.status(201).json({
    success: true,
    message: 'Company created successfully',
    data: company
  });
});

/**
 * @desc    Delete company
 * @route   DELETE /api/v1/company/:id
 * @access  Admin
 */
exports.delete_company = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);

  if (!company) {
    return res.status(404).json({
      success: false,
      message: 'Company not found'
    });
  }

  await company.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Company deleted successfully',
    data: {}
  });
});


