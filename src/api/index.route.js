/**
 * API Routes Index
 * Combines all API routes
 */
const express = require('express');
const router = express.Router();

// Import route modules
const auth_routes = require('./auth/auth.route');
const user_routes = require('./user/user.route');
const product_routes = require('./product/product.route');
const review_routes = require('./review/review.route');
const upload_routes = require('./upload/upload.route');
const test_routes = require('./test/test.route');
const test_result_routes = require('./test_result/test_result.route');
const address_routes = require('./address/address.route');
const cart_routes = require('./cart/cart.route');
const coupon_routes = require('./coupon/coupon.route');
const order_routes = require('./order/order.route');
const trending_product_routes = require('./trending_product/trending_product.route');
const payment_routes = require('./payment/payment.route');
const reminder_routes = require('./reminder/reminder.route');
const prescription_routes = require('./prescription/prescription.route');
const weight_loss_tracking_routes = require('./weight_loss_tracking/weight_loss_tracking.route');
const dosage_checkin_routes = require('./dosage/dosage_checkin.route');
const diet_routes = require('./diet/diet.route');
const call_booking_routes = require('./call_booking/call_booking.route');
const plan_routes = require('./plan/plan.route');
const help_support_routes = require('./help_support/help_support.route');
const eligibility_routes = require('./eligibility/eligibility.route');
const treatment_plan_routes = require('./treatment_plan/treatment_plan.route');
const company_routes = require('./company/company.route');
const webhook_routes = require('./webhook/webhook.route');
const shipping_routes = require('./shipping/shipping.route');
const analytics_routes = require('./analytics/analytics.route');
const dashboard_routes = require('./dashboard/dashboard.route');
const notification_settings_routes = require('./notification/notification_settings.route');

// Mount routes
router.use('/auth', auth_routes);
router.use('/user', user_routes);
router.use('/products', product_routes);
router.use('/reviews', review_routes);
router.use('/upload', upload_routes);
router.use('/tests', test_routes);
router.use('/test-results', test_result_routes);
router.use('/addresses', address_routes);
router.use('/cart', cart_routes);
router.use('/coupons', coupon_routes);
router.use('/orders', order_routes);
router.use('/trending-products', trending_product_routes);
router.use('/payment', payment_routes);
router.use('/reminders', reminder_routes);
router.use('/prescriptions', prescription_routes);
router.use('/weight-loss-tracking', weight_loss_tracking_routes);
router.use('/dosage', dosage_checkin_routes);
router.use('/diet', diet_routes);
router.use('/company', company_routes);
router.use('/call-bookings', call_booking_routes);
router.use('/plans', plan_routes);
router.use('/help-support', help_support_routes);
router.use('/eligibility', eligibility_routes);
router.use('/treatment-plans', treatment_plan_routes);
router.use('/webhook', webhook_routes);
router.use('/shipping', shipping_routes);
router.use('/analytics', analytics_routes);
router.use('/dashboard', dashboard_routes);
router.use('/notification-settings', notification_settings_routes);

// Health check route
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'API is running che',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
