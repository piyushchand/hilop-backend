/**
 * Order Routes
 * Routes for order management
 */
const express = require('express');
const router = express.Router();
const order_controller = require('./order.controller');
const webhook_controller = require('./webhook.controller');
const { 
  create_order_validation, 
  cancel_order_validation,
  update_order_status_validation,
  admin_edit_order_validation
} = require('./order.validator');
const { protect, authorize } = require('../../../middleware/auth');
const delhivery_webhook_auth = require('../../../middleware/delhivery_webhook_auth');

// User routes (protected)
router.post('/', protect, create_order_validation, order_controller.create_order);
router.get('/', protect, order_controller.get_orders);

// Admin routes (protected and require admin role)
router.get('/admin', protect, authorize('admin'), order_controller.admin_get_orders);
router.get('/admin/:id', protect, authorize('admin'), order_controller.admin_get_order);
router.put('/admin/:id/edit', protect, authorize('admin'), admin_edit_order_validation, order_controller.admin_edit_order);
router.delete('/admin/:id', protect, authorize('admin'), order_controller.admin_delete_order);

// Order-specific routes with ID parameter
router.get('/:id', protect, order_controller.get_order);
router.get('/:id/track', protect, order_controller.track_order_shipping);
router.get('/:id/invoice', protect, order_controller.download_invoice);
router.get('/:id/refund-status', protect, order_controller.get_refund_status);
router.put('/:id/cancel', protect, cancel_order_validation, order_controller.cancel_order);
router.put('/:id/status', protect, authorize('admin'), update_order_status_validation, order_controller.update_order_status);

// Webhook route - secured by Delhivery authentication middleware
router.post('/webhook', delhivery_webhook_auth, webhook_controller.process_webhook);

module.exports = router;
