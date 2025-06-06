const express = require('express');
const router = express.Router();

const {
  getDietPlan,
  updateDietPlan,
  resetDietPlan,
  getUserDietLogs,
  getDietLogByDate,
  getDietLogItemsByMealTime,
  toggleDietItem,
  addDietLogItem,
  removeDietLogItem,
  clearDietLog,
  upload_diet_image
} = require('./diet.controller');

const { upload_single } = require('../../../config/s3');

const { protect, authorize } = require('../../../middleware/auth');

// Single diet plan route
router.route('/plan')
  .get(getDietPlan)
  .put(protect, authorize('admin'), updateDietPlan)
  .delete(protect, authorize('admin'), resetDietPlan);

// Diet logs routes
router.route('/logs')
  .get(protect, getUserDietLogs)
  .delete(protect, clearDietLog);

// Diet Log Item toggle route (protected)
router
  .route('/log/toggle/:meal_time_id/:diet_item_id')
  .put(protect, toggleDietItem);

router.route('/logs/:date')
  .get(protect, getDietLogByDate);

// Diet image upload route
router.route('/upload')
  .post(protect, (req, res, next) => {
    // Set entity type as 'diet' for S3 folder structure
    req.params.entity_type = 'diet';
    next();
  }, upload_single('image'), upload_diet_image);

module.exports = router;
