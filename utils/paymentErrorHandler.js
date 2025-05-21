/**
 * Payment Error Handler
 * Specialized error handling for payment operations
 */

const ErrorResponse = require('./errorResponse');

/**
 * Log payment error details
 * @param {string} context - Context where error occurred
 * @param {Object} error - Error object
 * @param {Object} metadata - Additional metadata about the error
 */
const log_payment_error = (context, error, metadata = {}) => {
  console.error(`Payment Error [${context}]:`, {
    message: error.message,
    stack: error.stack,
    ...metadata
  });
};

/**
 * Handle Razorpay API errors
 * @param {Object} error - Error from Razorpay API
 * @returns {ErrorResponse} - Formatted error response
 */
const handle_razorpay_error = (error) => {
  // Extract error details
  const error_code = error.code || 'unknown_error';
  const error_description = error.description || error.message || 'Unknown error occurred';
  
  // Log detailed error
  log_payment_error('razorpay_api', error, { 
    code: error_code, 
    description: error_description 
  });
  
  // Map Razorpay error codes to appropriate HTTP status codes
  let status_code = 500;
  let user_message = 'Payment processing failed';
  
  switch (error_code) {
    case 'BAD_REQUEST_ERROR':
      status_code = 400;
      user_message = 'Invalid payment request';
      break;
    case 'GATEWAY_ERROR':
      status_code = 502;
      user_message = 'Payment gateway error';
      break;
    case 'SERVER_ERROR':
      status_code = 500;
      user_message = 'Payment server error';
      break;
    case 'AUTHENTICATION_ERROR':
      status_code = 401;
      user_message = 'Payment authentication failed';
      break;
    default:
      status_code = 500;
      user_message = 'Payment processing error';
  }
  
  return new ErrorResponse(user_message, status_code);
};

/**
 * Handle webhook processing errors
 * @param {Object} error - Error object
 * @param {string} event_type - Webhook event type
 * @returns {Object} - Error details for logging
 */
const handle_webhook_error = (error, event_type) => {
  const error_details = {
    message: error.message,
    event_type,
    timestamp: new Date().toISOString()
  };
  
  log_payment_error('webhook', error, { event_type });
  
  return error_details;
};

/**
 * Retry mechanism for failed payment operations
 * @param {Function} operation - Async function to retry
 * @param {number} max_attempts - Maximum number of retry attempts
 * @param {number} delay_ms - Delay between retries in milliseconds
 * @returns {Promise<any>} - Result of the operation
 */
const retry_payment_operation = async (operation, max_attempts = 3, delay_ms = 1000) => {
  let last_error;
  
  for (let attempt = 1; attempt <= max_attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      last_error = error;
      log_payment_error('retry', error, { attempt, max_attempts });
      
      if (attempt < max_attempts) {
        // Wait before next retry
        await new Promise(resolve => setTimeout(resolve, delay_ms));
        // Increase delay for next attempt (exponential backoff)
        delay_ms *= 2;
      }
    }
  }
  
  throw last_error;
};

module.exports = {
  log_payment_error,
  handle_razorpay_error,
  handle_webhook_error,
  retry_payment_operation
};
