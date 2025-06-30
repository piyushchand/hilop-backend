/**
 * Firebase Configuration
 * Sets up Firebase Admin SDK for sending notifications
 */
const admin = require('firebase-admin');
// No need for path/fs/config for env-based init

// Initialize Firebase Admin SDK with service account
const initialize_firebase = () => {
  try {
    if (admin.apps.length === 0) {
      const project_id = process.env.FIREBASE_PROJECT_ID;
      const client_email = process.env.FIREBASE_CLIENT_EMAIL;
      let private_key = process.env.FIREBASE_PRIVATE_KEY;

      if (!project_id || !client_email || !private_key) {
        throw new Error('Missing one or more required Firebase environment variables: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY');
      }

      // Replace escaped newlines with real newlines for private key
      private_key = private_key.replace(/\\n/g, '\n');

      admin.initializeApp({
        credential: admin.credential.cert({
          project_id,
          client_email,
          private_key
        })
      });
      console.log('Firebase Admin SDK initialized successfully with environment variables');
      return true;
    } else {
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
