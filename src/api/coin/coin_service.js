/**
 * Coin Service
 * Handles coin discount calculations
 */
const CoinRange = require('./coin_range.model');
const User = require('../user/user.model');

/**
 * Calculate discount based on user's coin balance
 * @param {String} user_id - User ID
 * @param {Number} cart_total - Cart total amount
 * @param {Boolean} use_coins - Whether to use coins for discount
 * @returns {Object} - Discount details
 */
exports.calculate_coin_discount = async (user_id, cart_total, use_coins) => {
  // If not using coins, return zero discount
  if (!use_coins) {
    return {
      coins_used: 0,
      discount_percentage: 0,
      discount_amount: 0
    };
  }
  
  // Get user's coin balance
  const user = await User.findById(user_id);
  if (!user || user.hilop_coins <= 0) {
    return {
      coins_used: 0,
      discount_percentage: 0,
      discount_amount: 0
    };
  }
  
  // Find applicable coin range
  const coin_range = await CoinRange.findOne({
    min_coins: { $lte: user.hilop_coins },
    max_coins: { $gte: user.hilop_coins },
    is_active: true
  });
  
  // If no applicable range found, return zero discount
  if (!coin_range) {
    return {
      coins_used: 0,
      discount_percentage: 0,
      discount_amount: 0
    };
  }
  
  // Calculate discount
  const discount_percentage = coin_range.discount_percentage;
  // Round off discount amount to avoid decimal values
  const discount_amount = Math.floor((cart_total * discount_percentage) / 100);
  
  // Use all available coins for the discount
  // The maximum discount is still limited by the percentage from the coin range
  const coins_used = user.hilop_coins;
  
  return {
    coins_used,
    discount_percentage,
    discount_amount
  };
};
