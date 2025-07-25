/**
 * Analytics Controller
 * Handles analytics operations for admin panel
 */
const User = require('../user/user.model');
const Order = require('../order/order.model');
const TreatmentPlan = require('../treatment_plan/treatment_plan.model');
const CallBooking = require('../call_booking/call_booking.model');
const WeightLossTracking = require('../weight_loss_tracking/weight_loss_tracking.model');
const DietLog = require('../diet/diet_log.model');
const DosageCheckin = require('../dosage/dosage_checkin.model');
const Coupon = require('../coupon/coupon.model');
const async_handler = require('../../../middleware/async');
const mongoose = require('mongoose');

/**
 * Get comprehensive user analytics data
 * @route GET /api/v1/analytics/user/:userId
 * @access Private/Admin
 */
const getUserAnalytics = async_handler(async (req, res) => {
  const { userId } = req.params;

  // Validate user exists
  const user = await User.findById(userId);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  try {
    // Get all analytics data in parallel
    const [
      orders,
      treatmentPlans,
      callBookings,
      weightLossData,
      dietLogs,
      dosageData,
      couponsUsed
    ] = await Promise.allSettled([
      // Get user orders
      Order.find({ user: userId })
        .populate('items.product', 'name price')
        .sort({ createdAt: -1 })
        .limit(1000),
      
      // Get user treatment plans
      TreatmentPlan.find({ user: userId })
        .populate('product', 'name')
        .populate('test_result')
        .sort({ createdAt: -1 }),
      
      // Get user call bookings
      CallBooking.find({ user: userId })
        .populate('time_slot')
        .sort({ createdAt: -1 })
        .limit(1000),
      
      // Get user weight loss tracking
      WeightLossTracking.findOne({ user: userId, active: true }),
      
      // Get user diet logs (recent 100 entries)
      DietLog.find({ user: userId })
        .sort({ date: -1 })
        .limit(100),
      
      // Get user dosage tracking
      DosageCheckin.findOne({ user: userId, active: true })
        .populate('products_tracked.product', 'name'),
      
      // Get coupons used by user (from orders)
      Order.find({ user: userId, coupon_code: { $exists: true, $ne: null } })
        .select('coupon_code coupon_discount createdAt')
        .sort({ createdAt: -1 })
    ]);

    // Process results
    const ordersData = orders.status === 'fulfilled' ? orders.value : [];
    const treatmentPlansData = treatmentPlans.status === 'fulfilled' ? treatmentPlans.value : [];
    const callBookingsData = callBookings.status === 'fulfilled' ? callBookings.value : [];
    const weightLossTrackingData = weightLossData.status === 'fulfilled' ? weightLossData.value : null;
    const dietLogsData = dietLogs.status === 'fulfilled' ? dietLogs.value : [];
    const dosageTrackingData = dosageData.status === 'fulfilled' ? dosageData.value : null;
    const couponsUsedData = couponsUsed.status === 'fulfilled' ? couponsUsed.value : [];

    // Calculate analytics summary
    const analytics = {
      // User information
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        mobile_number: user.mobile_number,
        hilop_coins: user.hilop_coins || 0,
        gender: user.gender,
        birthdate: user.birthdate,
        createdAt: user.createdAt
      },

      // Order analytics
      orders: {
        total: ordersData.length,
        totalSpent: ordersData.reduce((sum, order) => sum + (order.total_amount || 0), 0),
        byStatus: ordersData.reduce((acc, order) => {
          acc[order.status] = (acc[order.status] || 0) + 1;
          return acc;
        }, {}),
        byPaymentStatus: ordersData.reduce((acc, order) => {
          acc[order.payment_status] = (acc[order.payment_status] || 0) + 1;
          return acc;
        }, {}),
        recent: ordersData.slice(0, 10) // Recent 10 orders
      },

      // Treatment plan analytics
      treatmentPlans: {
        total: treatmentPlansData.length,
        active: treatmentPlansData.filter(plan => !plan.completed).length,
        completed: treatmentPlansData.filter(plan => plan.completed).length,
        data: treatmentPlansData
      },

      // Call booking analytics
      callBookings: {
        total: callBookingsData.length,
        resolved: callBookingsData.filter(booking => booking.resolved).length,
        pending: callBookingsData.filter(booking => !booking.resolved).length,
        recent: callBookingsData.slice(0, 10) // Recent 10 bookings
      },

      // Weight loss tracking
      weightLossTracking: {
        hasData: !!weightLossTrackingData,
        entriesCount: weightLossTrackingData?.entries?.length || 0,
        data: weightLossTrackingData
      },

      // Diet logs analytics
      dietLogs: {
        total: dietLogsData.length,
        totalCalories: dietLogsData.reduce((sum, log) => sum + (log.total_calories || 0), 0),
        averageCalories: dietLogsData.length > 0 
          ? Math.round(dietLogsData.reduce((sum, log) => sum + (log.total_calories || 0), 0) / dietLogsData.length)
          : 0,
        recent: dietLogsData.slice(0, 20) // Recent 20 logs
      },

      // Dosage tracking analytics
      dosageTracking: {
        hasData: !!dosageTrackingData,
        productsTracked: dosageTrackingData?.products_tracked?.length || 0,
        isActive: dosageTrackingData?.active || false,
        data: dosageTrackingData
      },

      // Coupon usage analytics
      coupons: {
        totalUsed: couponsUsedData.length,
        totalDiscount: couponsUsedData.reduce((sum, order) => sum + (order.coupon_discount || 0), 0),
        recent: couponsUsedData.slice(0, 10) // Recent 10 coupon uses
      },

      // Summary statistics
      summary: {
        totalOrders: ordersData.length,
        totalSpent: ordersData.reduce((sum, order) => sum + (order.total_amount || 0), 0),
        activeTreatmentPlans: treatmentPlansData.filter(plan => !plan.completed).length,
        totalCallBookings: callBookingsData.length,
        progressPhotos: weightLossTrackingData?.entries?.length || 0,
        currentCoins: user.hilop_coins || 0,
        couponsUsed: couponsUsedData.length,
        dietEntries: dietLogsData.length,
        medicineTracking: !!dosageTrackingData
      }
    };

    res.status(200).json({
      success: true,
      message: 'User analytics retrieved successfully',
      data: analytics
    });

  } catch (error) {
    console.error('Error fetching user analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user analytics',
      error: error.message
    });
  }
});

/**
 * Get user orders with pagination
 * @route GET /api/v1/analytics/user/:userId/orders
 * @access Private/Admin
 */
const getUserOrders = async_handler(async (req, res) => {
  const { userId } = req.params;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  try {
    const [orders, total] = await Promise.all([
      Order.find({ user: userId })
        .populate('items.product', 'name price images')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments({ user: userId })
    ]);

    res.status(200).json({
      success: true,
      message: 'User orders retrieved successfully',
      data: {
        orders,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Error fetching user orders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user orders',
      error: error.message
    });
  }
});

/**
 * Get user treatment plans
 * @route GET /api/v1/analytics/user/:userId/treatment-plans
 * @access Private/Admin
 */
const getUserTreatmentPlans = async_handler(async (req, res) => {
  const { userId } = req.params;

  try {
    const treatmentPlans = await TreatmentPlan.find({ user_id: userId })
      .populate('product_id', 'name price images')
      .populate('test_result_id')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      message: 'User treatment plans retrieved successfully',
      data: treatmentPlans
    });

  } catch (error) {
    console.error('Error fetching user treatment plans:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user treatment plans',
      error: error.message
    });
  }
});

/**
 * Get user call bookings with pagination
 * @route GET /api/v1/analytics/user/:userId/call-bookings
 * @access Private/Admin
 */
const getUserCallBookings = async_handler(async (req, res) => {
  const { userId } = req.params;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  try {
    const [callBookings, total] = await Promise.all([
      CallBooking.find({ user: userId })
        .populate('time_slot')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      CallBooking.countDocuments({ user: userId })
    ]);

    res.status(200).json({
      success: true,
      message: 'User call bookings retrieved successfully',
      data: {
        call_bookings: callBookings,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Error fetching user call bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user call bookings',
      error: error.message
    });
  }
});

/**
 * Get user weight loss tracking
 * @route GET /api/v1/analytics/user/:userId/weight-loss
 * @access Private/Admin
 */
const getUserWeightLossTracking = async_handler(async (req, res) => {
  const { userId } = req.params;

  try {
    const weightLossData = await WeightLossTracking.findOne({ 
      user: userId, 
      active: true 
    });

    res.status(200).json({
      success: true,
      message: 'User weight loss tracking retrieved successfully',
      data: weightLossData
    });

  } catch (error) {
    console.error('Error fetching user weight loss tracking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user weight loss tracking',
      error: error.message
    });
  }
});

/**
 * Get user diet logs with pagination
 * @route GET /api/v1/analytics/user/:userId/diet-logs
 * @access Private/Admin
 */
const getUserDietLogs = async_handler(async (req, res) => {
  const { userId } = req.params;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const startDate = req.query.start_date;
  const endDate = req.query.end_date;

  try {
    // Build query
    let query = { user: userId };
    
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    const [dietLogs, total] = await Promise.all([
      DietLog.find(query)
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit),
      DietLog.countDocuments(query)
    ]);

    res.status(200).json({
      success: true,
      message: 'User diet logs retrieved successfully',
      data: {
        diet_logs: dietLogs,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });

  } catch (error) {
    console.error('Error fetching user diet logs:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user diet logs',
      error: error.message
    });
  }
});

/**
 * Get user dosage tracking
 * @route GET /api/v1/analytics/user/:userId/dosage-tracking
 * @access Private/Admin
 */
const getUserDosageTracking = async_handler(async (req, res) => {
  const { userId } = req.params;

  try {
    const dosageData = await DosageCheckin.findOne({ 
      user: userId, 
      active: true 
    }).populate('products_tracked.product', 'name price images');

    res.status(200).json({
      success: true,
      message: 'User dosage tracking retrieved successfully',
      data: dosageData
    });

  } catch (error) {
    console.error('Error fetching user dosage tracking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user dosage tracking',
      error: error.message
    });
  }
});

/**
 * Get user coin history
 * @route GET /api/v1/analytics/user/:userId/coin-history
 * @access Private/Admin
 */
const getUserCoinHistory = async_handler(async (req, res) => {
  const { userId } = req.params;

  try {
    // Get user's current coin balance
    const user = await User.findById(userId).select('hilop_coins');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get coin-related transactions from orders (where coins were used)
    const coinTransactions = await Order.find({
      user: userId,
      coin_discount: { $gt: 0 }
    }).select('coin_discount createdAt order_number total_amount').sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      message: 'User coin history retrieved successfully',
      data: {
        current_balance: user.hilop_coins || 0,
        transactions: coinTransactions,
        total_spent: coinTransactions.reduce((sum, tx) => sum + (tx.coin_discount || 0), 0)
      }
    });

  } catch (error) {
    console.error('Error fetching user coin history:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user coin history',
      error: error.message
    });
  }
});

module.exports = {
  getUserAnalytics,
  getUserOrders,
  getUserTreatmentPlans,
  getUserCallBookings,
  getUserWeightLossTracking,
  getUserDietLogs,
  getUserDosageTracking,
  getUserCoinHistory
};
