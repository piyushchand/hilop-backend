// Centralized error handler middleware
const error_handler = (err, req, res, next) => {
  // Log error for server-side debugging
  console.error(err.stack);

  // Default error object
  let error = { ...err };
  error.message = err.message;

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = `Resource not found`;
    error = new Error(message);
    error.status_code = 404;
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const message = 'Duplicate field value entered';
    error = new Error(message);
    error.status_code = 400;
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message);
    error = new Error(message);
    error.status_code = 400;
  }

  // Send response
  res.status(error.status_code || 500).json({
    success: false,
    error: error.message || 'Server Error'
  });
};

module.exports = error_handler;
