/**
 * Coin Range model schema
 * Defines the structure for coin ranges and their discount percentages
 */
const mongoose = require('mongoose');

const CoinRangeSchema = new mongoose.Schema({
  min_coins: {
    type: Number,
    required: [true, 'Minimum coin value is required'],
    min: 0
  },
  max_coins: {
    type: Number,
    required: [true, 'Maximum coin value is required'],
    min: 0
  },
  discount_percentage: {
    type: Number,
    required: [true, 'Discount percentage is required'],
    min: 0,
    max: 100
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Ensure ranges don't overlap
CoinRangeSchema.pre('save', async function(next) {
  const overlappingRange = await this.constructor.findOne({
    _id: { $ne: this._id },
    is_active: true,
    $or: [
      { min_coins: { $lte: this.min_coins }, max_coins: { $gte: this.min_coins } },
      { min_coins: { $lte: this.max_coins }, max_coins: { $gte: this.max_coins } },
      { min_coins: { $gte: this.min_coins }, max_coins: { $lte: this.max_coins } }
    ]
  });

  if (overlappingRange) {
    const error = new Error('Coin range overlaps with an existing range');
    return next(error);
  }

  next();
});

module.exports = mongoose.model('CoinRange', CoinRangeSchema);
