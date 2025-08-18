/**
 * User Profile Controller
 * Handles user profile management operations
 */
const { validationResult } = require('express-validator');
const User = require('./user.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose'); // Added mongoose import
const { delete_file, extract_key_from_url, s3_client, s3_config } = require('../../../config/s3');
const { PutObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');
const util = require('util');
const readFile = util.promisify(fs.readFile);

/**
 * @desc    Get current user profile
 * @route   GET /api/v1/user/profile
 * @access  Private
 */
exports.get_profile = async_handler(async (req, res) => {
  const user = await User.findById(req.user.id).select('-__v');
  
  const user_data = user.toObject();

  res.status(200).json({
    success: true,
    data: {
      id: user_data._id,
      name: user_data.name,
      email: user_data.email,
      mobile_number: user_data.mobile_number,
      gender: user_data.gender,
      profile_image: user_data.profile_image,
      is_verified: user_data.is_verified,
      hilop_coins: user_data.hilop_coins,
      purchased_products: user_data.purchased_products,
      auth_type: user_data.auth_type,
      referral_code: user_data.referral_code,
      referred_by: user_data.referred_by,
      fcm_token: user_data.fcm_token
    }
  });
});

/**
 * @desc    Update user profile
 * @route   PUT /api/v1/user/profile
 * @access  Private 
 */
exports.update_profile = async_handler(async (req, res) => {
  // Validate request data
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false, 
      errors: errors.array() 
    });
  }

  const { name, email, mobile_number, gender, fcm_token } = req.body;
  
  // Check if email is already taken by another user
  if (email) {
    const existing_email = await User.findOne({ 
      email, 
      _id: { $ne: req.user.id } 
    });
    
    if (existing_email) {
      return res.status(400).json({
        success: false,
        message: 'Email is already taken'
      });
    }
  }
  
  // Check if mobile number is already taken by another user
  if (mobile_number) {
    const existing_mobile = await User.findOne({ 
      mobile_number, 
      _id: { $ne: req.user.id } 
    });
    
    if (existing_mobile) {
      return res.status(400).json({
        success: false,
        message: 'Mobile number is already taken'
      });
    }
  }

  // Build update fields object
  const update_fields = {};
  if (name) update_fields.name = name;
  if (email) update_fields.email = email;
  if (mobile_number) update_fields.mobile_number = mobile_number;
  if (gender) update_fields.gender = gender;
  if (fcm_token !== undefined) update_fields.fcm_token = fcm_token; // Allow setting to null/empty
  
  // Handle profile image upload if file is provided
  if (req.file) {
    try {
      // Get current user to check if they already have a profile image
      const current_user = await User.findById(req.user.id);
      
      // If user has an existing profile image, delete it from S3
      if (current_user.profile_image) {
        const old_image_key = extract_key_from_url(current_user.profile_image);
        try {
          await delete_file(old_image_key);
          console.log(`Deleted old profile image: ${old_image_key}`);
        } catch (error) {
          console.error('Error deleting old profile image:', error);
          // Continue with the update even if deletion fails
        }
      }
      
      // Define the new image key using user ID and file extension
      const file_extension = path.extname(req.file.originalname);
      const image_key = `user/${req.user.id}${file_extension}`;
      
      // Upload the new image to S3
      const upload_params = {
        Bucket: s3_config.bucket,
        Key: image_key,
        Body: req.file.buffer,
        ContentType: req.file.mimetype
      };
      
      await s3_client.send(new PutObjectCommand(upload_params));
      
      // Generate the S3 URL for the uploaded image
      const image_url = `https://${s3_config.bucket}.s3.${s3_config.region}.amazonaws.com/${image_key}`;
      
      // Add the image URL to the update fields
      update_fields.profile_image = image_url;
      
      console.log(`Uploaded new profile image: ${image_key}`);
    } catch (error) {
      console.error('Error handling profile image upload:', error);
      return res.status(500).json({
        success: false,
        message: 'Error uploading profile image',
        error: error.message
      });
    }
  }
  
  // Update user profile
  const updated_user = await User.findByIdAndUpdate(
    req.user.id,
    { $set: update_fields },
    { new: true, runValidators: true }
  ).select('-__v');
  
  const user_data = updated_user.toObject();

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      id: user_data._id,
      name: user_data.name,
      email: user_data.email,
      mobile_number: user_data.mobile_number,
      gender: user_data.gender,
      profile_image: user_data.profile_image,
      is_verified: user_data.is_verified,
      is_admin: user_data.is_admin,
      fcm_token: user_data.fcm_token
    }
  });
});

/**
 * @desc    Get user profile by ID (admin only)
 * @route   GET /api/v1/user/profile/:id
 * @access  Private/Admin
 */
exports.get_user_by_id = async_handler(async (req, res) => {
  const user_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(user_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user ID format'
    });
  }

  // Find user by ID
  const user = await User.findById(user_id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  let user_data = user.toObject();

  res.status(200).json({
    success: true,
    data: {
      id: user_data._id,
      name: user_data.name,
      email: user_data.email,
      mobile_number: user_data.mobile_number,
      gender: user_data.gender,
      profile_image: user_data.profile_image,
      is_verified: user_data.is_verified,
      is_admin: user_data.is_admin,
      hilop_coins: user_data.hilop_coins,
      created_at: user_data.createdAt,
      updated_at: user_data.updatedAt
    }
  });
});

/**
 * @desc    Get all users (admin only)
 * @route   GET /api/v1/user/list
 * @access  Private/Admin
 */
exports.get_users = async_handler(async (req, res) => {
  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  // Build query conditions
  const query_conditions = {};
  
  // Search by name, email, or mobile number if provided
  if (req.query.search) {
    const searchTerm = req.query.search.trim();
    query_conditions.$or = [
      { name: { $regex: searchTerm, $options: 'i' } },
      { email: { $regex: searchTerm, $options: 'i' } },
      { mobile_number: { $regex: searchTerm.replace(/^\+/, ''), $options: 'i' } } // Remove + prefix if present
    ];
  }
  
  // Filter by admin status if requested
  if (req.query.is_admin === 'true') {
    query_conditions.is_admin = true;
  } else if (req.query.is_admin === 'false') {
    query_conditions.is_admin = false;
  }
  
  // Filter by verification status if requested
  if (req.query.is_verified === 'true') {
    query_conditions.is_verified = true;
  } else if (req.query.is_verified === 'false') {
    query_conditions.is_verified = false;
  }
  
  // Filter by date range if provided
  if (req.query.start_date && req.query.end_date) {
    try {
      const startDate = new Date(req.query.start_date);
      const endDate = new Date(req.query.end_date);
      endDate.setHours(23, 59, 59, 999); // Set to end of day
      
      query_conditions.createdAt = {
        $gte: startDate,
        $lte: endDate
      };
    } catch (error) {
      console.error('Invalid date format:', error);
    }
  }

  // Get total count
  const total = await User.countDocuments(query_conditions);

  // Get users with pagination
  const users = await User.find(query_conditions)
    .select('-__v')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const formatted_users = users.map(user => {
    const user_obj = user.toObject();
    return {
      id: user_obj._id,
      name: user_obj.name,
      email: user_obj.email,
      mobile_number: user_obj.mobile_number,
      gender: user_obj.gender,
      profile_image: user_obj.profile_image,
      is_verified: user_obj.is_verified,
      is_admin: user_obj.is_admin,
      created_at: user_obj.createdAt,
      updated_at: user_obj.updatedAt
    };
  });

  // Calculate pagination metadata
  const total_pages = Math.ceil(total / limit);
  const has_next_page = page < total_pages;
  const has_prev_page = page > 1;

  res.status(200).json({
    success: true,
    count: formatted_users.length,
    pagination: {
      total,
      total_pages,
      current_page: page,
      has_next_page,
      has_prev_page
    },
    data: formatted_users
  });
});

/**
 * @desc    Delete a user (admin only)
 * @route   DELETE /api/v1/user/:id
 * @access  Private/Admin
 */
exports.delete_user = async_handler(async (req, res) => {
  const user_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(user_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user ID format'
    });
  }

  // Find user by ID
  const user = await User.findById(user_id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Prevent deleting self
  if (user_id === req.user.id) {
    return res.status(400).json({
      success: false,
      message: 'You cannot delete your own account'
    });
  }

  // Delete user
  await user.deleteOne();

  res.status(200).json({
    success: true,
    message: 'User deleted successfully'
  });
});

/**
 * @desc    Create a new user (admin only)
 * @route   POST /api/v1/user
 * @access  Private/Admin
 */
exports.create_user = async_handler(async (req, res) => {
  // Check for validation errors
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { name, email, mobile_number, gender, is_admin, is_verified, profile_image } = req.body;

  // Check if email is already in use
  const email_exists = await User.findOne({ email });
  if (email_exists) {
    return res.status(400).json({
      success: false,
      message: 'Email is already in use'
    });
  }

  // Check if mobile number is already in use
  const mobile_exists = await User.findOne({ mobile_number });
  if (mobile_exists) {
    return res.status(400).json({
      success: false,
      message: 'Mobile number is already in use'
    });
  }

  // Create user object
  const user_data = {
    name,
    email,
    mobile_number,
    is_verified: is_verified || false,
    profile_image: profile_image || null
  };

  // Add optional fields if provided
  if (gender) user_data.gender = gender;
  if (is_admin !== undefined) user_data.is_admin = is_admin;

  // Create user
  const user = await User.create(user_data);

  const formatted_user = user.toObject();

  res.status(201).json({
    success: true,
    data: {
      id: formatted_user._id,
      name: formatted_user.name,
      email: formatted_user.email,
      mobile_number: formatted_user.mobile_number,
      gender: formatted_user.gender,
      profile_image: formatted_user.profile_image,
      is_verified: formatted_user.is_verified
    }
  });
});

/**
 * @desc    Update a user (admin only)
 * @route   PUT /api/v1/user/:id
 * @access  Private/Admin
 */
exports.update_user = async_handler(async (req, res) => {
  // Check for validation errors
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const user_id = req.params.id;
  
  // Check if the ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(user_id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid user ID format'
    });
  }

  // Find user by ID
  const user = await User.findById(user_id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  const { name, email, mobile_number, gender, is_admin, is_verified, profile_image, hilop_coins } = req.body;

  // Build update object with only provided fields
  const update_fields = {};
  if (name) update_fields.name = name;
  if (gender) update_fields.gender = gender;
  if (is_admin !== undefined) update_fields.is_admin = is_admin;
  if (is_verified !== undefined) update_fields.is_verified = is_verified;
  if (profile_image) update_fields.profile_image = profile_image;
  if (hilop_coins !== undefined) update_fields.hilop_coins = hilop_coins;

  // Handle email update with uniqueness check
  if (email) {
    // Check if email is already in use by another user
    const existing_user = await User.findOne({ email, _id: { $ne: user_id } });
    if (existing_user) {
      return res.status(400).json({
        success: false,
        message: 'Email is already in use'
      });
    }
    update_fields.email = email;
  }

  // Handle mobile number update with uniqueness check
  if (mobile_number) {
    // Check if mobile number is already in use by another user
    const existing_user = await User.findOne({ mobile_number, _id: { $ne: user_id } });
    if (existing_user) {
      return res.status(400).json({
        success: false,
        message: 'Mobile number is already in use'
      });
    }
    update_fields.mobile_number = mobile_number;
  }

  // Update user
  const updated_user = await User.findByIdAndUpdate(
    user_id,
    update_fields,
    { new: true, runValidators: true }
  );

  const formatted_user = updated_user.toObject();

  res.status(200).json({
    success: true,
    data: {
      id: formatted_user._id,
      name: formatted_user.name,
      email: formatted_user.email,
      mobile_number: formatted_user.mobile_number,
      gender: formatted_user.gender,
      profile_image: formatted_user.profile_image,
      is_verified: formatted_user.is_verified,
      is_admin: formatted_user.is_admin,
      hilop_coins: formatted_user.hilop_coins
    }
  });
});

/**
 * @desc    Delete user account (soft delete)
 * @route   DELETE /api/v1/user/delete-account
 * @access  Private
 */
exports.delete_account = async_handler(async (req, res) => {
  // Get user ID from authenticated user
  const user_id = req.user.id;

  // Find user by ID
  const user = await User.findById(user_id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Soft delete by setting is_deleted flag and removing fcm_token
  user.is_deleted = true;
  user.fcm_token = null; // Remove FCM token to stop notifications
  
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Account deleted successfully'
  });
});
