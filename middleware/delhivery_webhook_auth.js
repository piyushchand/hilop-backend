/**
 * Delhivery Webhook Authentication Middleware
 * Validates that incoming webhook requests are from Delhivery
 */
const { DELHIVERY_AUTH } = require('../config/delhiveryConfig');
const ErrorResponse = require('../utils/errorResponse');

/**
 * Middleware to authenticate Delhivery webhook requests
 * This can be enhanced with IP whitelisting or token validation
 * based on Delhivery's webhook documentation
 */
const delhivery_webhook_auth = (req, res, next) => {
  try {
    // Get the authorization token from header
    const auth_header = req.headers['authorization'];
    
    // Check if token exists and has correct format
    if (!auth_header || !auth_header.startsWith(DELHIVERY_AUTH.TOKEN_PREFIX)) {
      return next(new ErrorResponse('Unauthorized webhook request', 401));
    }
    
    // Extract token value
    const token = auth_header.split(' ')[1];
    
    // Validate token against configured API key
    // In production, you might want to validate against a specific webhook token
    if (token !== DELHIVERY_AUTH.API_KEY) {
      return next(new ErrorResponse('Invalid webhook authentication', 401));
    }
    
    // If we reach here, authentication is successful
    next();
  } catch (error) {
    return next(new ErrorResponse('Webhook authentication error', 401));
  }
};

module.exports = delhivery_webhook_auth;
