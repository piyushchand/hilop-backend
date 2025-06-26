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
      // Two options for initialization:
      // 1. Using a service account file path from env variable
      // 2. Using a service account JSON string from env variable
      
      if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH) {
        // Option 1: Use service account file
        const service_account_path = path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH);
        
        if (fs.existsSync(service_account_path)) {
          admin.initializeApp({
            credential: admin.credential.cert(service_account_path)
          });
        } else {
          throw new Error(`Firebase service account file not found at: ${service_account_path}`);
        }
      } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        // Option 2: Use service account JSON string
        const service_account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        
        admin.initializeApp({
          credential: admin.credential.cert(service_account)
        });
      } else {
        throw new Error('Firebase service account not provided');
      }

      console.log('Firebase Admin SDK initialized successfully');
    }
  } catch (error) {
    console.error('Error initializing Firebase Admin SDK:', error);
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
    initialize_firebase();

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
    initialize_firebase();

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
