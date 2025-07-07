// Utility functions for referral system
// Generates a unique referral code and validates codes

const crypto = require('crypto');
const User = require('../api/user/user.model');

/**
 * Generate a unique referral code (6 alphanumeric characters, uppercase)
 * Ensures code does not already exist in the DB
 * @returns {Promise<string>} referral_code
 */
async function generate_unique_referral_code() {
  let code;
  let exists = true;
  while (exists) {
    code = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
    exists = await User.exists({ referral_code: code });
  }
  return code;
}

/**
 * Validate a referral code (must exist and not be the user's own code)
 * @param {string} code - Referral code to validate
 * @param {string} [self_user_id] - User ID of the registering user (optional)
 * @returns {Promise<object|null>} - Referrer user object if valid, else null
 */
async function validate_referral_code(code, self_user_id = null) {
  if (!code) return null;
  const referrer = await User.findOne({ referral_code: code });
  if (!referrer) return null;
  if (self_user_id && referrer._id.toString() === self_user_id.toString()) return null; // Prevent self-referral
  return referrer;
}

module.exports = {
  generate_unique_referral_code,
  validate_referral_code
};
