/**
 * Trending Product model schema
 * Defines the structure for trending products in the database
 */
const mongoose = require('mongoose');

const TrendingProductSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product reference is required']
  },
  is_active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Ensure unique products in trending list
TrendingProductSchema.index({ product: 1 }, { unique: true });

module.exports = mongoose.model('TrendingProduct', TrendingProductSchema);
