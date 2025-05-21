const express = require('express');
const { check } = require('express-validator');
const { 
  start_test,
  save_answer,
  complete_test,
  get_user_test_results,
  get_test_result,
  get_all_test_results,
  delete_incomplete_test_results
} = require('./test_result.controller');
const { protect, authorize } = require('../../../middleware/auth');

const router = express.Router();

// Validation for starting a test
const start_test_validation = [
  check('test_id')
    .not().isEmpty()
    .withMessage('Test ID is required')
    .isMongoId()
    .withMessage('Invalid Test ID format')
];

// Validation for saving an answer
const save_answer_validation = [
  check('test_id')
    .not().isEmpty()
    .withMessage('Test ID is required')
    .isMongoId()
    .withMessage('Invalid Test ID format'),
  check('question_id')
    .not().isEmpty()
    .withMessage('Question ID is required')
    .isMongoId()
    .withMessage('Invalid Question ID format'),
  check('answer_id')
    .not().isEmpty()
    .withMessage('Answer ID is required')
    .isMongoId()
    .withMessage('Invalid Answer ID format'),
  check('height')
    .optional()
    .isNumeric()
    .withMessage('Height must be a number'),
  check('weight')
    .optional()
    .isNumeric()
    .withMessage('Weight must be a number')
];

// Routes
router.post('/start', protect, start_test_validation, start_test);
router.post('/answer', protect, save_answer_validation, save_answer);
router.put('/:id/complete', protect, complete_test);
router.get('/', protect, get_user_test_results);
router.get('/:id', protect, get_test_result);
router.get('/admin/all', protect, authorize('admin'), get_all_test_results);
router.delete('/incomplete', protect, delete_incomplete_test_results);

module.exports = router;
