/**
 * Company Service
 * Helper service to get company data from database
 */
const Company = require('../src/api/company/company.model');

// Cache to store company data to reduce database calls
let company_cache = null;
let cache_time = null;
const CACHE_DURATION = 60 * 60 * 1000; // 1 hour in milliseconds

/**
 * Get company information from database
 * @returns {Promise<Object>} Company data object
 */
const get_company_data = async () => {
  // Check if data is already in cache and not expired
  const current_time = new Date().getTime();
  if (company_cache && cache_time && (current_time - cache_time < CACHE_DURATION)) {
    return company_cache;
  }
  
  try {
    // Get the latest company data from database
    const company = await Company.findOne().sort('-created_at');
    
    if (!company) {
      throw new Error('Company information not found in database');
    }
    
    // Update cache
    company_cache = company.toObject();
    cache_time = current_time;
    
    return company_cache;
  } catch (error) {
    console.error('Error getting company data:', error.message);
    
    // Return empty default object if database fetch fails
    console.error('Failed to fetch company data - using defaults');
    return {
      name: 'Hilop',
      email: 'contact@hilop.com',
      phone: '+1 (555) 123-4567',
      website: 'https://hilop.com',
      doctor: {
        name: 'Dr. Medical Expert',
        degree: 'MBBS, MD',
        registration_number: 'MED12345',
      },
      product: {
        auto_add_threshold_days: 15
      },
      coins: {
        daily_check_in_reward: 5,
        max_balance: 1000
      }
    };
  }
};

/**
 * Clear company data cache
 */
const clear_company_cache = () => {
  company_cache = null;
  cache_time = null;
};

module.exports = {
  get_company_data,
  clear_company_cache
};
