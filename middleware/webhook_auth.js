/**
 * Webhook Authentication Middleware
 * Verifies the authenticity of incoming webhook requests
 */
const crypto = require('crypto');

/**
 * Verify Delhivery webhook request
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
exports.verify_delhivery_webhook = (req, res, next) => {
  try {
    // Get the signature from headers
    const signature = req.headers['x-delhivery-signature'];
    
    // If signature verification is not enabled or in development, skip verification
    if (process.env.NODE_ENV !== 'production' || process.env.SKIP_WEBHOOK_VERIFICATION === 'true') {
      console.log('Webhook signature verification skipped');
      return next();
    }
    
    // If no signature provided in production, reject the request
    if (!signature) {
      console.error('Webhook signature missing');
      return res.status(401).json({
        success: false,
        message: 'Webhook signature missing'
      });
    }
    
    // Get the webhook secret from environment variables
    const webhook_secret = process.env.DELHIVERY_WEBHOOK_SECRET;
    
    // If webhook secret is not configured, log warning and continue
    if (!webhook_secret) {
      console.warn('Delhivery webhook secret not configured');
      return next();
    }
    
    // Create expected signature using the request body and secret
    const payload = JSON.stringify(req.body);
    const expected_signature = crypto
      .createHmac('sha256', webhook_secret)
      .update(payload)
      .digest('hex');
    
    // Compare signatures
    if (signature !== expected_signature) {
      console.error('Invalid webhook signature');
      return res.status(401).json({
        success: false,
        message: 'Invalid webhook signature'
      });
    }
    
    // Signature is valid, proceed
    next();
  } catch (error) {
    console.error('Error verifying webhook signature:', error);
    res.status(500).json({
      success: false,
      message: 'Error verifying webhook signature',
      error: error.message
    });
  }
};
