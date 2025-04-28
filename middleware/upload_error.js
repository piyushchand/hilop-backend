/**
 * Upload Error Middleware
 * Handles errors from multer and multer-s3
 */
const upload_error_handler = (err, req, res, next) => {
  if (err) {
    let error_message = 'File upload error';
    let status_code = 400;

    // Handle specific multer errors
    if (err.code === 'LIMIT_FILE_SIZE') {
      error_message = 'File too large. Maximum size is 10MB';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      error_message = 'Too many files or unexpected field name';
    } else if (err.message) {
      error_message = err.message;
    }

    return res.status(status_code).json({
      success: false,
      message: error_message
    });
  }
  
  next();
};

module.exports = upload_error_handler;
