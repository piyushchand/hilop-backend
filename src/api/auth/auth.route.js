/**
 * Auth Routes
 * Routes for user authentication
 */
const express = require('express');
const router = express.Router();
const auth_controller = require('./auth.controller');
const { register_validation, otp_validation, login_validation, firebase_auth_validation, checkout_login_validation, phone_auth_send_otp_validation, phone_auth_verify_validation, phone_auth_complete_profile_validation } = require('./auth.validator');

// Register a new user
router.post('/register', register_validation, auth_controller.register);

// Verify OTP after registration
router.post('/verify-otp', otp_validation, auth_controller.verify_otp);

// Login user (send OTP)
router.post('/login', login_validation, auth_controller.login);

// Verify login OTP
router.post('/verify-login', otp_validation, auth_controller.verify_login_otp);

// Firebase authentication
router.post('/firebase', firebase_auth_validation, auth_controller.firebase_auth);

// Checkout login (unified login/register for checkout flow)
router.post('/checkout-login', checkout_login_validation, auth_controller.checkout_login);

// Phone Auth Step 1 - Send OTP to phone number
router.post('/phone-auth-send-otp', phone_auth_send_otp_validation, auth_controller.phone_auth_send_otp);

// Phone Auth Step 2 - Verify OTP and complete auth
router.post('/phone-auth-verify', phone_auth_verify_validation, auth_controller.phone_auth_verify);

// Phone Auth Step 3 - Complete profile for new users
router.post('/phone-auth-complete-profile', phone_auth_complete_profile_validation, auth_controller.phone_auth_complete_profile);

module.exports = router;
