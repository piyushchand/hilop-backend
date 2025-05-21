/**
 * Custom Error Response Class
 * Extends the standard Error class with additional properties for API responses
 */

class ErrorResponse extends Error {
  /**
   * Create a new ErrorResponse
   * @param {string} message - Error message
   * @param {number} status_code - HTTP status code
   * @param {Object} metadata - Additional error metadata
   */
  constructor(message, status_code, metadata = {}) {
    super(message);
    this.status_code = status_code;
    this.metadata = metadata;
    
    // Capture stack trace
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = ErrorResponse;
