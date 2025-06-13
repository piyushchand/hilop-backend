const express = require('express');
const {
  get_company,
  update_company,
  get_company_by_id,
  create_company,
  delete_company
} = require('./company.controller');
const { company_validator } = require('./company.validator');
const { protect, authorize } = require('../../../middleware/auth');
const { clear_company_cache } = require('../../../middleware/companyData');

const router = express.Router();

// Public routes
router.get('/', get_company);

// Admin routes - protected with authentication and admin role
// Clear cache after any operation that modifies company data
router.post('/', protect, authorize('admin'), company_validator, create_company, clear_company_cache);
router.put('/', protect, authorize('admin'), company_validator, update_company, clear_company_cache);
router.get('/:id', protect, authorize('admin'), get_company_by_id);
router.delete('/:id', protect, authorize('admin'), delete_company, clear_company_cache);

module.exports = router;
