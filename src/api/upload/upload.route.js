/**
 * Upload Routes
 * Routes for file uploads to AWS S3
 */
const express = require('express');
const router = express.Router();
const upload_controller = require('./upload.controller');
const { protect } = require('../../../middleware/auth');
const { upload_single, upload_multiple } = require('../../../config/s3');
const { body } = require('express-validator');

// Protect all routes
router.use(protect);

// Upload single file
router.post(
  '/:entity_type',
  upload_single('file'),
  upload_controller.upload_file
);

// Upload multiple files
router.post(
  '/multiple/:entity_type',
  upload_multiple('files', 10), // Allow up to 10 files
  upload_controller.upload_multiple_files
);

// Delete single file
router.delete(
  '/:key(*)',  // Use (*) to match any character including forward slashes
  upload_controller.delete_file
);

// Delete multiple files
router.delete(
  '/multiple',
  [
    body('urls')
      .isArray().withMessage('URLs must be an array')
      .notEmpty().withMessage('URLs array cannot be empty')
  ],
  upload_controller.delete_multiple_files
);

module.exports = router;
