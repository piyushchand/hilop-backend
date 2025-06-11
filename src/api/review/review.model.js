/**
 * Review model schema
 * Defines the structure for review data in the database
 */
const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required']
  },
  rating: {
    type: Number,
    required: [true, 'Please provide a rating'],
    min: [1, 'Rating must be at least 1'],
    max: [5, 'Rating cannot be more than 5']
  },
  description: {
    type: String,
    required: [true, 'Please provide a review description'],
    trim: true,
    maxlength: [500, 'Description cannot be more than 500 characters']
  },
  is_featured: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Add indexes for efficient querying
ReviewSchema.index({ user: 1, createdAt: -1 });
ReviewSchema.index({ product: 1, createdAt: -1 });
ReviewSchema.index({ is_featured: 1, createdAt: -1 });

module.exports = mongoose.model('Review', ReviewSchema);
