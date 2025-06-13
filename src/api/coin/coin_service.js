/**
 * Coin Service
 * Handles coin discount calculations
 */
const CoinRange = require('./coin_range.model');
const User = require('../user/user.model');
const mongoose = require('mongoose');
const { get_company_data } = require('../../../utils/companyService');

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

/**
 * Add coins to a user's account respecting the max limit from company configuration
 * @param {String} user_id - User ID
 * @param {Number} coins_to_add - Number of coins to add
 * @returns {Object} - Updated user coin balance and coins actually added
 */
exports.add_coins = async (user_id, coins_to_add) => {
  if (!coins_to_add || coins_to_add <= 0) {
    return {
      success: false,
      message: 'Invalid coin amount',
      coins_added: 0,
      current_balance: 0
    };
  }

  try {
    // Get company configuration for max coins
    const company_data = await get_company_data();
    const max_balance = company_data.coins?.max_balance || 1000;

    // Find user and calculate new balance respecting max limit
    const user = await User.findById(user_id);
    if (!user) {
      return {
        success: false,
        message: 'User not found',
        coins_added: 0,
        current_balance: 0
      };
    }

    const current_balance = user.hilop_coins || 0;
    const theoretical_new_balance = current_balance + coins_to_add;
    const actual_new_balance = Math.min(theoretical_new_balance, max_balance);
    const actual_coins_added = actual_new_balance - current_balance;

    if (actual_coins_added <= 0) {
      return {
        success: true,
        message: 'User already at maximum coin balance',
        coins_added: 0,
        current_balance
      };
    }

    // Update user's coin balance
    const updated_user = await User.findByIdAndUpdate(
      user_id,
      { $set: { hilop_coins: actual_new_balance } },
      { new: true }
    );

    return {
      success: true,
      message: 'Coins added successfully',
      coins_added: actual_coins_added,
      current_balance: updated_user.hilop_coins
    };
  } catch (error) {
    console.error('Error adding coins:', error);
    return {
      success: false,
      message: 'Error adding coins',
      coins_added: 0,
      current_balance: 0
    };
  }
};
