/**
 * Weight Loss Tracking Routes
 * Defines API endpoints for weight loss tracking
 */
const express = require('express');
const router = express.Router();
const { protect } = require('../../../middleware/auth');
const {
  upload_middleware,
  add_entry,
  get_tracking,
  delete_entry,
  check_eligibility
} = require('./weight_loss_tracking.controller');

// All routes require authentication
router.use(protect);

// Add a new tracking entry with image
router.post('/', upload_middleware, add_entry);

// Get all tracking entries for a user
router.get('/', get_tracking);

// Delete a tracking entry
router.delete('/entries/:entry_id', delete_entry);

// Check if user is eligible for weight loss tracking
router.get('/eligibility', check_eligibility);

module.exports = router;
