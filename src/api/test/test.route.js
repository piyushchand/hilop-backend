/**
 * Test Routes
 * Simple routes for test management with multilingual support
 */
const express = require('express');
const { check } = require('express-validator');
const router = express.Router();
const test_controller = require('./test.controller');
const auth = require('../../../middleware/auth');
const admin = require('../../../middleware/admin');

// Admin route to create tests
router.post(
  '/',
  [
    auth,
    admin,
    [
      check('name', 'Test name is required').isObject(),
      check('name.en', 'Test name in English is required').not().isEmpty().trim(),
      check('name.hi', 'Test name in Hindi is required').not().isEmpty().trim(),
      check('description', 'Description must be an object').optional().isObject(),
      check('description.en', 'Description in English must be a string').optional().isString().trim(),
      check('description.hi', 'Description in Hindi must be a string').optional().isString().trim(),
      check('questions', 'Questions must be an array').isArray(),
      check('questions.*.text', 'Question text must be an object').isObject(),
      check('questions.*.text.en', 'Question text in English is required').not().isEmpty().trim(),
      check('questions.*.text.hi', 'Question text in Hindi is required').not().isEmpty().trim(),
      check('questions.*.options', 'At least 2 options are required').isArray({ min: 2 }),
      check('questions.*.options.*.text', 'Option text must be an object').isObject(),
      check('questions.*.options.*.text.en', 'Option text in English is required').not().isEmpty().trim(),
      check('questions.*.options.*.text.hi', 'Option text in Hindi is required').not().isEmpty().trim()
    ]
  ],
  test_controller.create_test
);

// Public route to get list of test topics (names only)
router.get('/topics', test_controller.get_topics);

// Public route to get questions for a specific test
router.get('/:id/questions', test_controller.get_test_questions);

// Route to submit test results
router.post(
  '/results',
  [
    auth,
    [
      check('test_id', 'Test ID is required').not().isEmpty(),
      check('answers', 'Answers are required').isArray(),
      check('answers.*.question_index', 'Question index is required').isNumeric(),
      check('answers.*.selected_option_index', 'Selected option index is required').isNumeric(),
      check('lang', 'Language must be either "en" or "hi"').optional().isIn(['en', 'hi'])
    ]
  ],
  test_controller.submit_test_results
);

module.exports = router;
