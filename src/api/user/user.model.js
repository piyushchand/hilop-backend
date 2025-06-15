/**
 * User model schema
 * Defines the structure for user data in the database
 */
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('../../../config/config');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a name'],
    trim: true,
    maxlength: [50, 'Name cannot be more than 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Please provide an email'],
    unique: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email'
    ]
  },
  mobile_number: {
    type: String,
    required: [true, 'Please provide a mobile number'],
    unique: true
  },
  birthdate: {
    type: Date,
    required: [true, 'Please provide a birthdate']
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'other', 'prefer_not_to_say']
  },
  profile_image: {
    type: String,
    default: null
  },
  is_verified: {
    type: Boolean,
    default: false
  },
  is_admin: {
    type: Boolean
  },
  hilop_coins: {
    type: Number,
    default: 0,
    min: [0, 'Hilop coins cannot be negative']
    // Max value is now managed dynamically by the company configuration
  },
  google_id: {
    type: String,
    unique: true,
    sparse: true
  },
  auth_type: {
    type: String,
    enum: ['local', 'google'],
    default: 'local'
  },
  fcm_token: {
    type: String,
    default: null
  },
  purchased_products: {
    type: [mongoose.Schema.Types.ObjectId],
    ref: 'Product',
    default: []
  }
}, {
  timestamps: true
});

/**
 * Generate JWT token for authentication
 * @returns {String} JWT token
 */
UserSchema.methods.getSignedJwtToken = function() {
  return jwt.sign(
    { id: this._id },
    config.jwt_secret,
    { expiresIn: config.jwt_expire }
  );
};

module.exports = mongoose.model('User', UserSchema);
