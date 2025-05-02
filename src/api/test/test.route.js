const express = require('express');
const { check } = require('express-validator');
const { 
  create_test, 
  get_tests, 
  get_test, 
  update_test, 
  delete_test 
} = require('./test.controller');
const { protect } = require('../../../middleware/auth');

const router = express.Router();

// Validation rules for creating and updating tests
const test_validation = [
  check('title_en')
    .not().isEmpty()
    .withMessage('Test title in English is required')
    .isLength({ max: 100 })
    .withMessage('Test title in English cannot be more than 100 characters'),
  check('title_hi')
    .not().isEmpty()
    .withMessage('Test title in Hindi is required')
    .isLength({ max: 100 })
    .withMessage('Test title in Hindi cannot be more than 100 characters'),
  check('questions')
    .isArray({ min: 1 })
    .withMessage('At least one question is required'),
  check('questions.*.text_en')
    .not().isEmpty()
    .withMessage('Question text in English is required'),
  check('questions.*.text_hi')
    .not().isEmpty()
    .withMessage('Question text in Hindi is required'),
  check('questions.*.answers')
    .isArray({ min: 1 })
    .withMessage('At least one answer is required for each question'),
  check('questions.*.answers.*.text_en')
    .not().isEmpty()
    .withMessage('Answer text in English is required'),
  check('questions.*.answers.*.text_hi')
    .not().isEmpty()
    .withMessage('Answer text in Hindi is required')
];

// Routes
router.route('/')
  .get(get_tests)
  .post(protect, test_validation, create_test);

router.route('/:id')
  .get(get_test)
  .put(protect, test_validation, update_test)
  .delete(protect, delete_test);

module.exports = router;
