/**
 * Company Data Middleware
 * Preloads company data into req.company for routes that need it
 */
const { get_company_data, clear_company_cache } = require('../utils/companyService');

/**
 * Middleware to load company data into request object
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
exports.load_company_data = async (req, res, next) => {
  try {
    // Fetch company data and attach to request object
    req.company = await get_company_data();
    next();
  } catch (error) {
    console.error('Error loading company data in middleware:', error.message);
    // Continue even if data can't be loaded - the service will handle fallback
    next();
  }
};

/**
 * Middleware to clear company data cache after updates
 * Should be used after company data updates to ensure fresh data
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
exports.clear_company_cache = (req, res, next) => {
  clear_company_cache();
  next();
};
