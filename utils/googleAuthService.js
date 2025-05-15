/**
 * Google Authentication Service
 * Utilities for verifying Google ID tokens and extracting user information
 */
const { OAuth2Client } = require('google-auth-library');
const config = require('../config/config');

// Create a new OAuth client using the Google client ID
const client = new OAuth2Client(config.google_oauth.client_id);

/**
 * Verify Google ID token and extract user information
 * @param {String} idToken - The ID token received from the client
 * @returns {Object} User information extracted from the token
 */
const verify_google_token = async (idToken) => {
  try {
    // Verify the token
    const ticket = await client.verifyIdToken({
      idToken: idToken,
      audience: config.google_oauth.client_id
    });
    
    // Get the payload from the ticket
    const payload = ticket.getPayload();
    
    // Extract user information
    return {
      google_id: payload.sub,
      email: payload.email,
      name: payload.name,
      profile_image: payload.picture,
      email_verified: payload.email_verified
    };
  } catch (error) {
    throw new Error(`Failed to verify Google token: ${error.message}`);
  }
};

module.exports = {
  verify_google_token
};
