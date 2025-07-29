/**
 * Test Notification Script
 * Sends a test notification to all users with FCM tokens
 */

const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../src/api/user/user.model');
const firebase = require('../config/firebase');

const send_test_notification_to_all_users = async () => {
  try {
    console.log('=== Test Notification Script ===\n');
    
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    // Initialize Firebase
    const firebase_initialized = firebase.initialize_firebase();
    if (!firebase_initialized) {
      console.log('❌ Failed to initialize Firebase');
      return;
    }
    console.log('✅ Firebase initialized');
    
    // Get all users with FCM tokens
    const users_with_tokens = await User.find({
      fcm_token: { $exists: true, $ne: null, $ne: '' }
    }).select('name email fcm_token');
    
    console.log(`\n📱 Found ${users_with_tokens.length} users with FCM tokens`);
    
    if (users_with_tokens.length === 0) {
      console.log('❌ No users have FCM tokens. Cannot send test notifications.');
      console.log('💡 Users need to login through the app and provide FCM tokens.');
      return;
    }
    
    // Show users who will receive notifications
    console.log('\n👥 Users who will receive test notifications:');
    users_with_tokens.forEach((user, index) => {
      console.log(`   ${index + 1}. ${user.name} (${user.email})`);
    });
    
    // Create test notification payload
    const test_notification = {
      title: '🧪 Hilop Test Notification',
      body: 'This is a test notification to verify Firebase messaging is working correctly!'
    };
    
    const test_data = {
      type: 'test_notification',
      timestamp: new Date().toISOString(),
      message: 'Firebase notification system test'
    };
    
    console.log('\n🚀 Sending test notifications...');
    
    // Send notifications to all users
    const results = [];
    let success_count = 0;
    let failure_count = 0;
    
    for (let i = 0; i < users_with_tokens.length; i++) {
      const user = users_with_tokens[i];
      
      try {
        console.log(`   Sending to ${user.name}...`);
        
        const result = await firebase.send_notification(
          user.fcm_token,
          test_notification,
          test_data
        );
        
        console.log(`   ✅ Success: ${user.name}`);
        results.push({
          user: user.name,
          email: user.email,
          status: 'success',
          message_id: result
        });
        success_count++;
        
      } catch (error) {
        console.log(`   ❌ Failed: ${user.name} - ${error.message}`);
        results.push({
          user: user.name,
          email: user.email,
          status: 'failed',
          error: error.message
        });
        failure_count++;
      }
      
      // Add small delay between notifications to avoid rate limiting
      if (i < users_with_tokens.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    
    // Summary
    console.log('\n📊 Test Notification Results:');
    console.log(`   ✅ Successful: ${success_count}`);
    console.log(`   ❌ Failed: ${failure_count}`);
    console.log(`   📱 Total users: ${users_with_tokens.length}`);
    
    if (success_count > 0) {
      console.log('\n🎉 Firebase notification system is working!');
      console.log('   Check your mobile devices for the test notification.');
    }
    
    if (failure_count > 0) {
      console.log('\n⚠️  Some notifications failed:');
      results.filter(r => r.status === 'failed').forEach(result => {
        console.log(`   - ${result.user}: ${result.error}`);
      });
    }
    
    // Additional diagnostics
    console.log('\n🔍 Diagnostics:');
    console.log('   - Firebase Project ID:', process.env.FIREBASE_PROJECT_ID || 'Not set');
    console.log('   - Firebase Client Email:', process.env.FIREBASE_CLIENT_EMAIL ? 'Set' : 'Not set');
    console.log('   - Firebase Private Key:', process.env.FIREBASE_PRIVATE_KEY ? 'Set' : 'Not set');
    
    console.log('\n=== Test Complete ===');
    
  } catch (error) {
    console.error('❌ Error during test:', error.message);
    console.error('Stack trace:', error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('📝 Database connection closed');
  }
};

// Alternative function to send to specific user by email
const send_test_notification_to_user = async (user_email) => {
  try {
    console.log(`=== Sending Test Notification to ${user_email} ===\n`);
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    const firebase_initialized = firebase.initialize_firebase();
    if (!firebase_initialized) {
      console.log('❌ Failed to initialize Firebase');
      return;
    }
    
    const user = await User.findOne({ 
      email: user_email,
      fcm_token: { $exists: true, $ne: null, $ne: '' }
    }).select('name email fcm_token');
    
    if (!user) {
      console.log(`❌ User ${user_email} not found or has no FCM token`);
      return;
    }
    
    const test_notification = {
      title: '🧪 Hilop Personal Test',
      body: `Hello ${user.name}! This is your personal test notification.`
    };
    
    const test_data = {
      type: 'personal_test',
      user_id: user._id.toString(),
      timestamp: new Date().toISOString()
    };
    
    console.log(`🚀 Sending test notification to ${user.name}...`);
    
    const result = await firebase.send_notification(
      user.fcm_token,
      test_notification,
      test_data
    );
    
    console.log('✅ Test notification sent successfully!');
    console.log('📱 Check your device for the notification.');
    console.log('Message ID:', result);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
};

// Check command line arguments
const args = process.argv.slice(2);

if (args.length > 0) {
  // Send to specific user
  const user_email = args[0];
  send_test_notification_to_user(user_email);
} else {
  // Send to all users
  send_test_notification_to_all_users();
}
