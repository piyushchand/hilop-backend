/**
 * Auth Routes
 * Routes for user authentication
 */
const express = require('express');
const router = express.Router();
const auth_controller = require('./auth.controller');
const { register_validation, otp_validation, login_validation, google_auth_validation } = require('./auth.validator');

// Register a new user
router.post('/register', register_validation, auth_controller.register);

// Verify OTP after registration
router.post('/verify-otp', otp_validation, auth_controller.verify_otp);

// Login user (send OTP)
router.post('/login', login_validation, auth_controller.login);

// Verify login OTP
router.post('/verify-login', otp_validation, auth_controller.verify_login_otp);

// Google authentication
router.post('/google', google_auth_validation, auth_controller.google_auth);

module.exports = router;
