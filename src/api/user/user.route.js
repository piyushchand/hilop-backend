/**
 * User Routes
 * Routes for user profile management
 */
const express = require('express');
const router = express.Router();
const user_controller = require('./user.controller');
const { 
  update_user_validation, 
  create_user_validation,
  admin_update_user_validation,
  user_list_validation 
} = require('./user.validator');
const { protect } = require('../../../middleware/auth');

// Admin middleware to check if user is an admin
const admin = (req, res, next) => {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({
      success: false,
      message: 'Access denied: Admin privileges required'
    });
  }
  next();
};

// Protect all routes
router.use(protect);

// User profile routes
router.get('/profile', user_controller.get_profile);
router.put('/profile', update_user_validation, user_controller.update_profile);

// Admin routes
router.get('/list', admin, user_list_validation, user_controller.get_users);
router.get('/profile/:id', admin, user_controller.get_user_by_id);
router.post('/', admin, create_user_validation, user_controller.create_user);
router.put('/:id', admin, admin_update_user_validation, user_controller.update_user);
router.delete('/:id', admin, user_controller.delete_user);

module.exports = router;
