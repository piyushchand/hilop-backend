/**
 * Test Controller
 * Simplified controller for test management with multilingual support
 */
const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const Test = require('./test.model');
const TestResult = require('./test_result.model');

/**
 * @desc    Create a new test
 * @route   POST /api/v1/test
 * @access  Admin
 */
exports.create_test = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { name, description, questions } = req.body;

    // Add default values to questions if not provided
    const processed_questions = questions.map((question, index) => ({
      text: question.text,
      options: question.options,
      order: question.order || index,
      is_active: question.is_active !== undefined ? question.is_active : true
    }));

    const test = await Test.create({
      name,
      description,
      questions: processed_questions,
      is_active: true
    });

    res.status(201).json({
      success: true,
      data: test
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get list of test topics (names only)
 * @route   GET /api/v1/test/topics
 * @access  Public
 */
exports.get_topics = async (req, res, next) => {
  try {
    // Get language preference from query, default to English
    const lang = req.query.lang && ['en', 'hi'].includes(req.query.lang) ? req.query.lang : 'en';
    
    // Build query
    const query = { is_active: true };
    
    // Search functionality
    if (req.query.search) {
      query.$text = { $search: req.query.search };
    }

    // Project only the name field in the requested language
    const projection = {};
    projection[`name.${lang}`] = 1;

    const tests = await Test.find(query, projection).sort({ createdAt: -1 });

    // Format response to have a flat name property
    const formatted_tests = tests.map(test => ({
      _id: test._id,
      name: test.name[lang]
    }));

    res.status(200).json({
      success: true,
      data: formatted_tests
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get questions for a specific test
 * @route   GET /api/v1/test/:id/questions
 * @access  Public
 */
exports.get_test_questions = async (req, res, next) => {
  try {
    const test_id = req.params.id;
    // Get language preference from query, default to English
    const lang = req.query.lang && ['en', 'hi'].includes(req.query.lang) ? req.query.lang : 'en';

    if (!mongoose.Types.ObjectId.isValid(test_id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid test ID format'
      });
    }

    const test = await Test.findById(test_id);

    if (!test) {
      return res.status(404).json({
        success: false,
        error: 'Test not found'
      });
    }

    if (!test.is_active) {
      return res.status(400).json({
        success: false,
        error: 'This test is currently not available'
      });
    }

    // Format response to have flat properties in the requested language
    const formatted_questions = test.questions.map(question => ({
      _id: question._id,
      text: question.text[lang],
      options: question.options.map(option => ({
        text: option.text[lang]
      })),
      order: question.order
    }));

    res.status(200).json({
      success: true,
      data: {
        _id: test._id,
        name: test.name[lang],
        description: test.description ? test.description[lang] : '',
        questions: formatted_questions
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Submit test results
 * @route   POST /api/v1/test/results
 * @access  Private
 */
exports.submit_test_results = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { test_id, answers, lang } = req.body;
    const user_id = req.user.id;
    // Get language preference, default to English
    const language = lang && ['en', 'hi'].includes(lang) ? lang : 'en';

    if (!mongoose.Types.ObjectId.isValid(test_id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid test ID format'
      });
    }

    // Check if test exists
    const test = await Test.findById(test_id);
    if (!test) {
      return res.status(404).json({
        success: false,
        error: 'Test not found'
      });
    }

    // Format answers to store question and selected option objects
    const formatted_answers = answers.map(answer => {
      const { question_index, selected_option_index } = answer;
      
      // Check if question index is valid
      if (question_index < 0 || question_index >= test.questions.length) {
        throw new Error(`Invalid question index: ${question_index}`);
      }
      
      const question = test.questions[question_index];
      
      // Check if option index is valid
      if (selected_option_index < 0 || selected_option_index >= question.options.length) {
        throw new Error(`Invalid option index for question ${question_index}`);
      }
      
      const selected_option = question.options[selected_option_index];
      
      return {
        question: {
          text: question.text[language],
          options: question.options.map(option => ({
            text: option.text[language]
          }))
        },
        selected_option: {
          text: selected_option.text[language]
        }
      };
    });

    // Create test result
    const test_result = await TestResult.create({
      user: user_id,
      test: test_id,
      answers: formatted_answers,
      completed: true
    });

    res.status(201).json({
      success: true,
      data: {
        test_result_id: test_result._id,
        test: {
          _id: test.id,
          name: test.name[language]
        },
        completed: true
      }
    });
  } catch (error) {
    next(error);
  }
};
