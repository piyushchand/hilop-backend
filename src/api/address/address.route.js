const express = require('express');
const { check } = require('express-validator');
const { 
  create_address, 
  get_addresses, 
  get_address, 
  update_address, 
  delete_address,
  verify_address 
} = require('./address.controller');
const { protect, authorize } = require('../../../middleware/auth');

const router = express.Router();

// Validation rules for creating and updating addresses
const address_validation = [
  check('name')
    .not().isEmpty()
    .withMessage('Name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot be more than 100 characters'),
  check('phone_number')
    .not().isEmpty()
    .withMessage('Phone number is required'),
  check('address')
    .not().isEmpty()
    .withMessage('Address is required')
    .isLength({ max: 200 })
    .withMessage('Address cannot be more than 200 characters'),
  check('landmark')
    .optional()
    .isLength({ max: 100 })
    .withMessage('Landmark cannot be more than 100 characters'),
  check('city')
    .not().isEmpty()
    .withMessage('City is required')
    .isLength({ max: 50 })
    .withMessage('City cannot be more than 50 characters'),
  check('zipcode')
    .not().isEmpty()
    .withMessage('Zipcode is required')
    .isLength({ max: 20 })
    .withMessage('Zipcode cannot be more than 20 characters'),
  check('state')
    .not().isEmpty()
    .withMessage('State is required')
    .isLength({ max: 50 })
    .withMessage('State cannot be more than 50 characters'),
  check('country')
    .not().isEmpty()
    .withMessage('Country is required')
    .isLength({ max: 50 })
    .withMessage('Country cannot be more than 50 characters'),
  check('is_default')
    .optional()
    .isBoolean()
    .withMessage('is_default must be a boolean value')
];

// Protect all routes - require authentication
router.use(protect);

// Routes
router.route('/')
  .get(get_addresses)
  .post(address_validation, create_address);

router.route('/verify/:id')
  .get(verify_address);

router.route('/:id')
  .get(get_address)
  .put(address_validation, update_address)
  .delete(delete_address);

module.exports = router;
