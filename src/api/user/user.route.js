/**
 * User Routes
 * Routes for user profile management
 */
const express = require('express');
const router = express.Router();
const multer = require('multer');
const user_controller = require('./user.controller');
const { 
  update_user_validation, 
  create_user_validation,
  admin_update_user_validation,
  user_list_validation,
  delete_account_validation
} = require('./user.validator');
const { protect } = require('../../../middleware/auth');

// Configure multer for memory storage (for S3 upload)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept only image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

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
router.put('/profile', upload.single('profile_image'), update_user_validation, user_controller.update_profile);
router.delete('/delete-account', delete_account_validation, user_controller.delete_account);

// Admin routes
router.get('/list', admin, user_list_validation, user_controller.get_users);
router.get('/profile/:id', admin, user_controller.get_user_by_id);
router.post('/', admin, create_user_validation, user_controller.create_user);
router.put('/:id', admin, admin_update_user_validation, user_controller.update_user);
router.delete('/:id', admin, user_controller.delete_user);

module.exports = router;
