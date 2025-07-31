/**
 * Dashboard Controller
 * Handles dashboard statistics and analytics
 */
const Order = require('../order/order.model');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const async_handler = require('../../../middleware/async');

/**
 * @desc    Get dashboard statistics
 * @route   GET /api/v1/dashboard/stats
 * @access  Private/Admin
 */
exports.get_dashboard_stats = async_handler(async (req, res) => {
  // Get today's date range
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

  // Get date filter parameters
  const { start_date, end_date } = req.query;
  let dateFilter = {};
  
  if (start_date && end_date) {
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    endDate.setHours(23, 59, 59, 999); // Include the entire end date
    dateFilter = { createdAt: { $gte: startDate, $lte: endDate } };
  }

  // Get order statistics
  const todayOrders = await Order.countDocuments({
    createdAt: { $gte: startOfToday, $lt: endOfToday }
  });

  const totalOrders = await Order.countDocuments(dateFilter);

  // Get revenue statistics
  const todayRevenueResult = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: startOfToday, $lt: endOfToday },
        'payment.status': 'completed'
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$total' }
      }
    }
  ]);

  const totalRevenueResult = await Order.aggregate([
    {
      $match: {
        'payment.status': 'completed',
        ...dateFilter
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$total' }
      }
    }
  ]);

  const todayRevenue = todayRevenueResult.length > 0 ? todayRevenueResult[0].total : 0;
  const totalRevenue = totalRevenueResult.length > 0 ? totalRevenueResult[0].total : 0;

  // Additional statistics
  const totalUsers = await User.countDocuments();
  const totalProducts = await Product.countDocuments();

  res.status(200).json({
    success: true,
    data: {
      orders: {
        today: todayOrders,
        total: totalOrders
      },
      revenue: {
        today: todayRevenue,
        total: totalRevenue
      },
      users: {
        total: totalUsers
      },
      products: {
        total: totalProducts
      }
    }
  });
});

/**
 * @desc    Get order statistics
 * @route   GET /api/v1/dashboard/orders
 * @access  Private/Admin
 */
exports.get_order_stats = async_handler(async (req, res) => {
  // Get today's date range
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

  // Get date filter parameters
  const { start_date, end_date } = req.query;
  let dateFilter = {};
  
  if (start_date && end_date) {
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    endDate.setHours(23, 59, 59, 999); // Include the entire end date
    dateFilter = { createdAt: { $gte: startDate, $lte: endDate } };
  }

  // Get order counts
  const todayOrders = await Order.countDocuments({
    createdAt: { $gte: startOfToday, $lt: endOfToday }
  });

  const totalOrders = await Order.countDocuments(dateFilter);

  // Get order status breakdown
  const orderStatusBreakdown = await Order.aggregate([
    {
      $match: dateFilter
    },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);

  // Get payment status breakdown
  const paymentStatusBreakdown = await Order.aggregate([
    {
      $match: dateFilter
    },
    {
      $group: {
        _id: '$payment.status',
        count: { $sum: 1 }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      today_orders: todayOrders,
      total_orders: totalOrders,
      order_status_breakdown: orderStatusBreakdown,
      payment_status_breakdown: paymentStatusBreakdown
    }
  });
});

/**
 * @desc    Get revenue statistics
 * @route   GET /api/v1/dashboard/revenue
 * @access  Private/Admin
 */
exports.get_revenue_stats = async_handler(async (req, res) => {
  // Get today's date range
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

  // Get date filter parameters
  const { start_date, end_date } = req.query;
  let dateFilter = {};
  
  if (start_date && end_date) {
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    endDate.setHours(23, 59, 59, 999); // Include the entire end date
    dateFilter = { createdAt: { $gte: startDate, $lte: endDate } };
  }

  // Get today's revenue
  const todayRevenueResult = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: startOfToday, $lt: endOfToday },
        'payment.status': 'completed'
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$total' }
      }
    }
  ]);

  // Get total revenue
  const totalRevenueResult = await Order.aggregate([
    {
      $match: {
        'payment.status': 'completed',
        ...dateFilter
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$total' }
      }
    }
  ]);

  // Get monthly revenue for current year
  const currentYear = new Date().getFullYear();
  const monthlyRevenueResult = await Order.aggregate([
    {
      $match: {
        createdAt: {
          $gte: new Date(currentYear, 0, 1),
          $lt: new Date(currentYear + 1, 0, 1)
        },
        'payment.status': 'completed'
      }
    },
    {
      $group: {
        _id: { $month: '$createdAt' },
        total: { $sum: '$total' },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { '_id': 1 }
    }
  ]);

  const todayRevenue = todayRevenueResult.length > 0 ? todayRevenueResult[0].total : 0;
  const totalRevenue = totalRevenueResult.length > 0 ? totalRevenueResult[0].total : 0;

  res.status(200).json({
    success: true,
    data: {
      today_revenue: todayRevenue,
      total_revenue: totalRevenue,
      monthly_revenue: monthlyRevenueResult
    }
  });
});
