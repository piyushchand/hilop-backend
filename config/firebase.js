/**
 * Firebase Configuration
 * Sets up Firebase Admin SDK for sending notifications
 */
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
const config = require('./config');

// Initialize Firebase Admin SDK with service account
const initialize_firebase = () => {
  try {
    // Check if Firebase is already initialized
    if (admin.apps.length === 0) {
      // Use service account JSON string from env variable
      if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        try {
          // Get the service account string and clean it up if needed
          let service_account_str = process.env.FIREBASE_SERVICE_ACCOUNT;
          
          // Try to parse the JSON string
          let service_account;
          try {
            console.log('Service account JSON:', service_account_str);
            service_account = JSON.parse(JSON.stringify(service_account_str));
          } catch (initialParseError) {
            console.log('Initial JSON parse failed, attempting to clean the string...');
            
            // If parsing fails, try to clean up the string
            // Replace single quotes with double quotes (common issue)
            service_account_str = service_account_str.replace(/'/g, '"');
            
            // Try parsing again
            try {
              service_account = JSON.parse(service_account_str);
            } catch (secondParseError) {
              console.error('Failed to parse JSON after cleanup:', secondParseError);
              throw new Error('Invalid Firebase service account JSON format. Please check your environment variable.');
            }
          }
          
          // Initialize Firebase with the parsed service account
          admin.initializeApp({
            credential: admin.credential.cert(service_account)
          });
          
          console.log('Firebase Admin SDK initialized successfully with service account JSON');
          return true;
        } catch (error) {
          console.error('Error initializing Firebase with service account JSON:', error);
          throw new Error(`Firebase initialization failed: ${error.message}`);
        }
      } else {
        throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is required');
      }
    } else {
      // Firebase is already initialized
      return true;
    }
  } catch (error) {
    console.error('Error initializing Firebase Admin SDK:', error);
    return false;
  }
};

/**
 * Send notification to a specific device
 * @param {string} token - FCM token of the device
 * @param {object} notification - Notification object with title and body
 * @param {object} data - Additional data to send with the notification
 * @returns {Promise} - Promise that resolves with the messaging response
 */
const send_notification = async (token, notification, data = {}) => {
  try {
    // Initialize Firebase if not already initialized
    const initialized = initialize_firebase();
    if (!initialized) {
      throw new Error('Firebase Admin SDK not initialized');
    }

    // Message payload
    const message = {
      token,
      notification,
      data,
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'medication_reminders'
        }
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1
          }
        }
      }
    };

    // Send the message
    const response = await admin.messaging().send(message);
    console.log('Notification sent successfully:', response);
    return response;
  } catch (error) {
    console.error('Error sending notification:', error);
    throw error;
  }
};

/**
 * Send notification to multiple devices
 * @param {Array} tokens - Array of FCM tokens
 * @param {object} notification - Notification object with title and body
 * @param {object} data - Additional data to send with the notification
 * @returns {Promise} - Promise that resolves with the messaging response
 */
const send_multicast_notification = async (tokens, notification, data = {}) => {
  try {
    // Initialize Firebase if not already initialized
    const initialized = initialize_firebase();
    if (!initialized) {
      throw new Error('Firebase Admin SDK not initialized');
    }

    // Check if tokens array is valid
    if (!tokens || !Array.isArray(tokens) || tokens.length === 0) {
      console.warn('No valid FCM tokens provided for multicast notification');
      return { successCount: 0, failureCount: 0 };
    }

    // Message payload
    const message = {
      tokens,
      notification,
      data,
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'medication_reminders'
        }
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1
          }
        }
      }
    };

    // Send the message
    const response = await admin.messaging().sendEachForMulticast(message);
    console.log(`Sent ${response.successCount} messages successfully`);
    return response;
  } catch (error) {
    console.error('Error sending multicast notification:', error);
    throw error;
  }
};

module.exports = {
  initialize_firebase,
  send_notification,
  send_multicast_notification
};
