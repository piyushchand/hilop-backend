/**
 * Help & Support Routes
 * Defines API endpoints for help and support
 */
const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../../../middleware/auth');
const {
  get_all_topics,
  get_topic,
  create_topic,
  update_topic,
  delete_topic,
  add_faq,
  update_faq,
  delete_faq,
  search_help_support
} = require('./help_support.controller');

// Public routes
router.get('/', get_all_topics);
router.get('/search', search_help_support);
router.get('/:id', get_topic);

// Protected admin routes
router.use(protect);
router.use(authorize('admin'));

router.post('/', create_topic);
router.put('/:id', update_topic);
router.delete('/:id', delete_topic);

router.post('/:id/faq', add_faq);
router.put('/:id/faq/:faq_id', update_faq);
router.delete('/:id/faq/:faq_id', delete_faq);

module.exports = router;
