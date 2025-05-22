/**
 * Coin Range Routes
 * Defines API endpoints for coin ranges
 */
const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../../../middleware/auth');
const {
  get_coin_ranges,
  create_coin_range,
  update_coin_range,
  delete_coin_range
} = require('./coin_range.controller');

router.use(protect);
router.use(authorize('admin'));

router.route('/')
  .get(get_coin_ranges)
  .post(create_coin_range);

router.route('/:id')
  .put(update_coin_range)
  .delete(delete_coin_range);

module.exports = router;
