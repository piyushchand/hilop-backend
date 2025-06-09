/**
 * Eligibility Routes
 * Defines API endpoints for eligibility-related operations
 */
const express = require('express');
const router = express.Router();
const { protect } = require('../../../middleware/auth');
const { check_eligibility } = require('./eligibility.controller');

// All routes require authentication
router.use(protect);

// Check eligibility for various features
router.get('/', check_eligibility);

module.exports = router;
