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
  clearDietLog
} = require('./diet.controller');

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

module.exports = router;
