/**
 * Eligibility Routes
 * Defines API endpoints for eligibility-related operations
 */
const express = require('express');
const router = express.Router();
const { protect } = require('../../../middleware/auth');
const { check_eligibility, check_coin_eligibility, check_dosage_eligibility } = require('./eligibility.controller');

// All routes require authentication
router.use(protect);

// Check eligibility for various features
router.get('/', check_eligibility);

// Check coin eligibility and discount tiers
router.get('/coins', check_coin_eligibility);

// Check dosage tracking eligibility and coin reward
router.get('/dosage', check_dosage_eligibility);

module.exports = router;
