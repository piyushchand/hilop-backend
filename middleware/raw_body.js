/**
 * Raw Body Middleware
 * Captures the raw request body for webhook signature verification
 */

const raw_body_middleware = (req, res, next) => {
  let data = '';
  
  // Skip if not a webhook request
  if (!req.originalUrl.includes('/api/v1/payment/webhook')) {
    return next();
  }
  
  req.on('data', chunk => {
    data += chunk.toString();
  });
  
  req.on('end', () => {
    req.rawBody = data;
    next();
  });
};

module.exports = raw_body_middleware;
