// Environment-based configuration
const env = process.env.NODE_ENV || 'development';

const config = {
  development: {
    port: process.env.PORT || 3000,
    mongo_uri: process.env.MONGODB_URI,
    jwt_secret: process.env.JWT_SECRET,
    jwt_expire: process.env.JWT_EXPIRE || '30d',
    cors_options: {
      origin: '*', // Allow all origins in development
      options_success_status: 200
    },
  },
  production: {
    port: process.env.PORT || 3000,
    mongo_uri: process.env.MONGODB_URI,
    jwt_secret: process.env.JWT_SECRET,
    jwt_expire: process.env.JWT_EXPIRE || '30d',
    cors_options: {
      origin: process.env.CORS_ORIGIN || '*', // Restrict to specific domains in production
      options_success_status: 200
    },
  },
  test: {
    port: process.env.PORT || 3000,
    mongo_uri: process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/hilop_test',
    jwt_secret: 'test_secret',
    jwt_expire: '1h',
    cors_options: {
      origin: '*',
      options_success_status: 200
    },
    razorpay: {
      key_id: 'test_razorpay_key_id',
      key_secret: 'test_razorpay_key_secret'
    },
  }
};

module.exports = config[env];
