/**
 * Firebase Authentication Service
 * Utilities for verifying Firebase ID tokens and extracting user information
 */
const admin = require('firebase-admin');
const config = require('../config/config');

// Initialize Firebase Admin SDK if not already initialized
if (!admin.apps.length) {
  // Check if we have a service account JSON string in the environment
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
      // Parse the service account JSON string
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
    } catch (error) {
      console.error('Error initializing Firebase with service account JSON:', error);
      // Fallback to individual credentials if available
      if (config.firebase && config.firebase.project_id) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: config.firebase.project_id,
            clientEmail: config.firebase.client_email,
            privateKey: config.firebase.private_key.replace(/\n/g, '\n')
          })
        });
      } else {
        throw new Error('Firebase initialization failed. No valid credentials found.');
      }
    }
  } else if (config.firebase && config.firebase.project_id) {
    // Use individual credential fields from config
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: config.firebase.project_id,
        clientEmail: config.firebase.client_email,
        privateKey: config.firebase.private_key.replace(/\n/g, '\n')
      })
    });
  } else {
    throw new Error('Firebase initialization failed. No credentials found.');
  }
}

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
      provider_id: decodedToken.firebase?.sign_in_provider || null
    };
  } catch (error) {
    throw new Error(`Failed to verify Firebase token: ${error.message}`);
  }
};

module.exports = {
  verify_firebase_token
};
