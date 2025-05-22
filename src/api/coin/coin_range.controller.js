/**
 * Coin Range Controller
 * Handles coin range operations
 */
const CoinRange = require('./coin_range.model');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Get all coin ranges
 * @route   GET /api/v1/coin-ranges
 * @access  Private/Admin
 */
exports.get_coin_ranges = async_handler(async (req, res) => {
  const coin_ranges = await CoinRange.find().sort('min_coins');
  
  res.status(200).json({
    success: true,
    count: coin_ranges.length,
    data: coin_ranges
  });
});

/**
 * @desc    Create a new coin range
 * @route   POST /api/v1/coin-ranges
 * @access  Private/Admin
 */
exports.create_coin_range = async_handler(async (req, res, next) => {
  const { min_coins, max_coins, discount_percentage } = req.body;
  
  // Validate input
  if (min_coins >= max_coins) {
    return next(new ErrorResponse('Minimum coins must be less than maximum coins', 400));
  }
  
  if (discount_percentage < 0 || discount_percentage > 100) {
    return next(new ErrorResponse('Discount percentage must be between 0 and 100', 400));
  }
  
  const coin_range = await CoinRange.create({
    min_coins,
    max_coins,
    discount_percentage
  });
  
  res.status(201).json({
    success: true,
    data: coin_range
  });
});

/**
 * @desc    Update a coin range
 * @route   PUT /api/v1/coin-ranges/:id
 * @access  Private/Admin
 */
exports.update_coin_range = async_handler(async (req, res, next) => {
  const { min_coins, max_coins, discount_percentage, is_active } = req.body;
  
  // Find coin range
  let coin_range = await CoinRange.findById(req.params.id);
  
  if (!coin_range) {
    return next(new ErrorResponse('Coin range not found', 404));
  }
  
  // Validate input if provided
  if (min_coins !== undefined && max_coins !== undefined && min_coins >= max_coins) {
    return next(new ErrorResponse('Minimum coins must be less than maximum coins', 400));
  }
  
  if (discount_percentage !== undefined && (discount_percentage < 0 || discount_percentage > 100)) {
    return next(new ErrorResponse('Discount percentage must be between 0 and 100', 400));
  }
  
  // Update coin range
  coin_range = await CoinRange.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );
  
  res.status(200).json({
    success: true,
    data: coin_range
  });
});

/**
 * @desc    Delete a coin range
 * @route   DELETE /api/v1/coin-ranges/:id
 * @access  Private/Admin
 */
exports.delete_coin_range = async_handler(async (req, res, next) => {
  const coin_range = await CoinRange.findById(req.params.id);
  
  if (!coin_range) {
    return next(new ErrorResponse('Coin range not found', 404));
  }
  
  await coin_range.remove();
  
  res.status(200).json({
    success: true,
    data: {}
  });
});
