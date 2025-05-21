/**
 * Razorpay Configuration
 * Provides configuration for Razorpay integration
 */

// Get environment variables
const razorpayConfig = {
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
  
  // Default webhook settings
  webhook: {
    secret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    enabled: process.env.RAZORPAY_WEBHOOK_ENABLED === 'true'
  }
};

module.exports = razorpayConfig;
