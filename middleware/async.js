// Async error handler middleware to avoid try-catch blocks in controllers
const async_handler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = async_handler;
