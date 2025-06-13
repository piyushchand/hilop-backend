const { validationResult } = require('express-validator');
const TestResult = require('./test_result.model');
const Test = require('../test/test.model');
const Product = require('../product/product.model');
const Cart = require('../cart/cart.model');
const TreatmentPlan = require('../treatment_plan/treatment_plan.model');
const asyncHandler = require('../../../middleware/async');
const mongoose = require('mongoose');

/**
 * @desc    Start a new test or get existing in-progress test
 * @route   POST /api/v1/test-results/start
 * @access  Private
 */
exports.start_test = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { test_id } = req.body;
  const user_id = req.user.id;

  // Check if test exists
  const test = await Test.findById(test_id);
  if (!test) {
    return res.status(404).json({
      success: false,
      message: 'Test not found'
    });
  }

  // Check if user already has an in-progress test
  let test_result = await TestResult.findOne({
    user_id,
    test_id,
    is_completed: false
  });

  // If no in-progress test, create a new one
  if (!test_result) {
    test_result = await TestResult.create({
      user_id,
      test_id,
      answers: []
    });
  }

  res.status(200).json({
    success: true,
    message: 'Test started successfully',
    data: test_result
  });
});

/**
 * @desc    Save a user's answer to a question
 * @route   POST /api/v1/test-results/answer
 * @access  Private
 */
exports.save_answer = asyncHandler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { test_id, question_id, answer_id, height, weight } = req.body;
  const user_id = req.user.id;

  // Check if test exists
  const test = await Test.findById(test_id);
  if (!test) {
    return res.status(404).json({
      success: false,
      message: 'Test not found'
    });
  }

  // Find the question and answer in the test
  const question = test.questions.id(question_id);
  if (!question) {
    return res.status(404).json({
      success: false,
      message: 'Question not found in this test'
    });
  }

  // If this is a BMI question, validate height and weight
  if (question.is_bmi_question) {
    if (!height || !weight) {
      return res.status(400).json({
        success: false,
        message: 'Height and weight are required for BMI questions'
      });
    }
    
    if (height <= 0 || weight <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Height and weight must be positive numbers'
      });
    }
  }

  const answer = question.answers.id(answer_id);
  if (!answer) {
    return res.status(404).json({
      success: false,
      message: 'Answer not found for this question'
    });
  }

  // Get or create test result
  let test_result = await TestResult.findOne({
    user_id,
    test_id,
    is_completed: false
  });

  if (!test_result) {
    test_result = await TestResult.create({
      user_id,
      test_id,
      answers: []
    });
  }

  // Check if this question has already been answered
  const existing_answer_index = test_result.answers.findIndex(
    a => a.question_id.toString() === question_id
  );

  // Get the question and answer text (for admin readability)
  const question_text = question.text_en; // Using English for simplicity
  const answer_text = answer.text_en;

  // Create the new answer object
  const new_answer = {
    question_id,
    question_text,
    answer_id,
    answer_text
  };

  // Update or add the answer
  if (existing_answer_index !== -1) {
    // Replace existing answer
    test_result.answers[existing_answer_index] = new_answer;
  } else {
    // Add new answer
    test_result.answers.push(new_answer);
  }

  // If this is a BMI question, save height and weight
  if (question.is_bmi_question) {
    test_result.bmi_data.height = height;
    test_result.bmi_data.weight = weight;
    
    // Calculate BMI: weight (kg) / (height (m) ^ 2)
    // Convert height from cm to m
    const height_in_meters = height / 100;
    const bmi = weight / (height_in_meters * height_in_meters);
    test_result.bmi_data.bmi_value = parseFloat(bmi.toFixed(2));
  }

  // Check if all questions have been answered
  if (test_result.answers.length === test.questions.length) {
    test_result.is_completed = true;
    test_result.completed_at = Date.now();
  }

  // Save the updated test result
  await test_result.save();

  res.status(200).json({
    success: true,
    message: 'Answer saved successfully',
    data: {
      test_result_id: test_result._id,
      is_completed: test_result.is_completed,
      answers_count: test_result.answers.length,
      total_questions: test.questions.length,
      bmi_data: test_result.bmi_data
    }
  });
});

/**
 * @desc    Complete a test
 * @route   PUT /api/v1/test-results/:id/complete
 * @access  Private
 */
exports.complete_test = asyncHandler(async (req, res) => {
  const user_id = req.user.id;
  const test_result_id = req.params.id;

  // Validate ObjectId format to prevent CastError
  if (!mongoose.Types.ObjectId.isValid(test_result_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid test result ID format'
    });
  }

  // Find the test result
  const test_result = await TestResult.findOne({
    _id: test_result_id,
    user_id
  });

  if (!test_result) {
    return res.status(404).json({
      success: false,
      message: 'Test result not found'
    });
  }

  // Mark as completed
  test_result.is_completed = true;
  test_result.completed_at = Date.now();
  await test_result.save();

  // Find and add recommended products to cart
  let recommended_products = [];
  let bmi_value = null;
  
  // Get BMI value if available (will be used for BMI-based recommendations if applicable)
  if (test_result.bmi_data && test_result.bmi_data.bmi_value) {
    bmi_value = test_result.bmi_data.bmi_value;
  }
  
  // Find products associated with this test
  const test_specific_products = await Product.find({
    test_id: test_result.test_id,
    is_active: true
  }).select('name image_urls bmi_recommendations take_in_morning take_in_night');
    
    // If we have products with matching BMI ranges, create treatment plans and add one product to the cart
  if (test_specific_products.length > 0) {
    // Get or create user's cart
    let cart = await Cart.findOne({ user: user_id });
    if (!cart) {
      cart = new Cart({ user: user_id, items: [] });
    }
    
    // Process each product
    for (const product of test_specific_products) {
      let total_count = 1; // Default treatment plan quantity
      let recommendation_type = 'test_specific';
      
      // If product has BMI recommendations and we have BMI data, check for matches
      if (bmi_value && product.bmi_recommendations && product.bmi_recommendations.length > 0) {
        const matching_range = product.bmi_recommendations.find(
          range => bmi_value >= range.min && bmi_value <= range.max
        );
        
        if (matching_range) {
          total_count = matching_range.count;
          recommendation_type = 'bmi_based';
        }
      }
      
      // Get the product image URL (first one if available)
      const image_url = product.image_urls && product.image_urls.length > 0 ? product.image_urls[0] : null;
      
      // Determine dosage schedule based on product timing preferences and total_count
      let dosage_schedule;
      
      // If product has specific timing preferences, use them
      if (product.take_in_morning && product.take_in_night) {
        dosage_schedule = '1-0-1';  // Morning and night dosage
      } else if (product.take_in_morning && !product.take_in_night) {
        dosage_schedule = '1-0-0';  // Morning only
      } else if (!product.take_in_morning && product.take_in_night) {
        dosage_schedule = '0-0-1';  // Night only
      } else {
        // Fallback to total_count based logic if no specific timing preferences
        dosage_schedule = total_count <= 1 ? '1' : total_count <= 2 ? '1-0-1' : '1-1-1';
      }
      
      // Create a treatment plan for this product
      const treatment_plan = await TreatmentPlan.create({
        user_id,
        product_id: product._id,
        test_result_id: test_result._id,
        total_count,
        image_url,
        dosage_schedule
      });
      
      // Add to recommended products list for response
      recommended_products.push({
        _id: product._id,
        name: product.name,
        treatment_plan_id: treatment_plan._id,
        total_count,
        purchased_count: 0,
        dosage_schedule,
        recommendation_type
      });
      
      // Add only one of the product to the cart regardless of the total count needed
      // Check if product already exists in cart
      const existing_item_index = cart.items.findIndex(
        item => item.product.toString() === product._id.toString()
      );
      
      if (existing_item_index !== -1) {
        // Update quantity if product already in cart (increment by 1)
        cart.items[existing_item_index].quantity += 1;
      } else {
        // Add new product to cart with quantity 1
        cart.items.push({
          product: product._id,
          quantity: 1,
          treatment_plan_id: treatment_plan._id  // Reference to the treatment plan
        });
      }
    }
    
    // Save the cart with the new items
    await cart.save();
  }

  // Get treatment plans with populated product details
  const treatment_plans = await TreatmentPlan.find({ user_id, test_result_id: test_result._id })
    .populate('product_id', 'name images');
    
  // Map treatment plans to include only product name, image, and total months
  const simplified_treatment_plans = treatment_plans.map(plan => ({
    product_name: plan.product_id.name,
    product_image: plan.product_id.images && plan.product_id.images.length > 0 ? plan.product_id.images[0] : null,
    total_months: plan.total_count
  }));

  res.status(200).json({
    success: true,
    message: 'Test marked as completed',
    data: {
      test_result_id: test_result._id,
      is_completed: test_result.is_completed,
      answers_count: test_result.answers.length,
      bmi_value: test_result.bmi_data?.bmi_value || null,
      recommended_products: recommended_products,
      treatment_plans: simplified_treatment_plans
    }
  });
});

/**
 * @desc    Get all test results for a user
 * @route   GET /api/v1/test-results
 * @access  Private
 */
exports.get_user_test_results = asyncHandler(async (req, res) => {
  const user_id = req.user.id;

  // Get all test results for the user
  const test_results = await TestResult.find({ user_id })
    .populate('test_id', 'title_en title_hi')
    .sort('-created_at');

  res.status(200).json({
    success: true,
    count: test_results.length,
    data: test_results
  });
});

/**
 * @desc    Get a single test result by ID
 * @route   GET /api/v1/test-results/:id
 * @access  Private
 */
exports.get_test_result = asyncHandler(async (req, res) => {
  const user_id = req.user.id;
  const test_result_id = req.params.id;

  // Validate ObjectId format to prevent CastError
  if (!mongoose.Types.ObjectId.isValid(test_result_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid test result ID format'
    });
  }

  // Find the test result
  const test_result = await TestResult.findOne({
    _id: test_result_id,
    user_id
  }).populate('test_id', 'title_en title_hi questions');

  if (!test_result) {
    return res.status(404).json({
      success: false,
      message: 'Test result not found'
    });
  }

  res.status(200).json({
    success: true,
    data: test_result
  });
});

/**
 * @desc    Get all test results (admin only)
 * @route   GET /api/v1/test-results/admin
 * @access  Admin
 */
exports.get_all_test_results = asyncHandler(async (req, res) => {
  // Get all test results
  const test_results = await TestResult.find()
    .populate('user_id', 'name email')
    .populate('test_id', 'title_en title_hi')
    .sort('-created_at');

  res.status(200).json({
    success: true,
    count: test_results.length,
    data: test_results
  });
});

/**
 * @desc    Delete incomplete test results for a user
 * @route   DELETE /api/v1/test-results/incomplete
 * @access  Private
 */
exports.delete_incomplete_test_results = asyncHandler(async (req, res) => {
  const user_id = req.user.id;
  
  // Find and delete all incomplete test results for the user
  const result = await TestResult.deleteMany({
    user_id,
    is_completed: false
  });
  
  res.status(200).json({
    success: true,
    message: 'Incomplete test results deleted successfully',
    data: {
      deleted_count: result.deletedCount
    }
  });
});
