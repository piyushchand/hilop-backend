/**
 * User model schema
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
    type: Boolean,
    default: false
  },
  hilop_coins: {
    type: Number,
    default: 0,
    min: [0, 'Hilop coins cannot be negative']
  },
  firebase_uid: {
    type: String,
    unique: true,
    sparse: true
  },
  auth_type: {
    type: String,
    enum: ['local', 'firebase'],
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
  },
  // Unique referral code for each user
  referral_code: {
    type: String,
    unique: true,
    required: true,
    trim: true
  },
  // Stores the referral code or user ID of the referrer (null if not referred)
  referred_by: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

 UserSchema.methods.getSignedJwtToken = function() {
  return jwt.sign(
    { id: this._id },
    config.jwt_secret,
    { expiresIn: config.jwt_expire }
  );
};

module.exports = mongoose.model('User', UserSchema);
