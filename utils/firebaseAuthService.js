/**
 * Firebase Authentication Service
 * Utilities for verifying Firebase ID tokens and extracting user information
 */
const admin = require('firebase-admin');
const firebase_init = require('../config/firebase');

// Use the centralized Firebase initialization
firebase_init.initialize_firebase();

/**
 * Verify Firebase ID token and extract user information
 * @param {String} idToken - The ID token received from the client
 * @returns {Object} User information extracted from the token
 */
const verify_firebase_token = async (idToken) => {
  try {
    // Verify the token
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    // Extract user information
    return {
      firebase_uid: decodedToken.uid,
      email: decodedToken.email || null,
      name: decodedToken.name || null,
      profile_image: decodedToken.picture || null,
      email_verified: decodedToken.email_verified || false,
      provider_id: decodedToken.firebase?.sign_in_provider || null,
      mobile_number: decodedToken.phone_number || "1234567890"
    };
  } catch (error) {
    throw new Error(`Failed to verify Firebase token: ${error.message}`);
  }
};

module.exports = {
  verify_firebase_token
};
