const mongoose = require('mongoose');

/**
 * Address Schema
 * Represents a user's address
 */
const AddressSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User is required']
  },
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [100, 'Name cannot be more than 100 characters']
  },
  phone_number: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  address: {
    type: String,
    required: [true, 'Address is required'],
    trim: true,
    maxlength: [200, 'Address cannot be more than 200 characters']
  },
  landmark: {
    type: String,
    trim: true,
    maxlength: [100, 'Landmark cannot be more than 100 characters']
  },
  city: {
    type: String,
    required: [true, 'City is required'],
    trim: true,
    maxlength: [50, 'City cannot be more than 50 characters']
  },
  zipcode: {
    type: String,
    required: [true, 'Zipcode is required'],
    trim: true,
    maxlength: [20, 'Zipcode cannot be more than 20 characters']
  },
  state: {
    type: String,
    required: [true, 'State is required'],
    trim: true,
    maxlength: [50, 'State cannot be more than 50 characters']
  },
  country: {
    type: String,
    required: [true, 'Country is required'],
    trim: true,
    maxlength: [50, 'Country cannot be more than 50 characters']
  },
  is_default: {
    type: Boolean,
    default: false
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

// Update the 'updated_at' field before saving
AddressSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

// Format phone number - remove '+' if present
AddressSchema.pre('save', function(next) {
  if (this.phone_number && this.phone_number.startsWith('+')) {
    this.phone_number = this.phone_number.substring(1);
  }
  next();
});

module.exports = mongoose.model('Address', AddressSchema);
