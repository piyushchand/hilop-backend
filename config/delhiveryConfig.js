/**
 * Delhivery API Configuration
 * Contains all Delhivery API endpoints and configuration
 */

// Environment-based configuration
const isDevelopment = process.env.DELHIVERY_ENVIRONMENT !== 'production';

// Base URLs
const BASE_URLS = {
  TEST: 'https://staging-express.delhivery.com',
  LIVE: 'https://track.delhivery.com'
};

// API endpoints
const ENDPOINTS = {
  // Warehouse and Pickup
  CREATE_WAREHOUSE: '/api/backend/clientwarehouse/create/',
  EDIT_WAREHOUSE: '/api/backend/clientwarehouse/edit/',
  
  // Pincode and Serviceability
  CHECK_SERVICEABILITY: '/c/api/pin-codes/json/',
  PINCODE_SEARCH: '/c/api/pin-codes/json/',
  
  // Order Management
  CREATE_ORDER: '/api/cmu/create.json',
  CANCEL_ORDER: '/api/cmu/delete.json',
  EDIT_ORDER: '/api/cmu/edit.json',
  TRACK_ORDER: '/api/v1/packages/json/',
  
  // Waybill Management
  GENERATE_WAYBILL: '/waybill/api/fetch/json/',
  WAYBILL_STATUS: '/api/p/packing_slip',
  
  // Label Management
  GENERATE_LABEL: '/api/p/packing_slip',
  
  // Pickup Management
  REQUEST_PICKUP: '/fm/request/new/',
  CANCEL_PICKUP: '/fm/request/cancel/',
  
  // Invoicing and Billing
  GENERATE_INVOICE: '/api/p/invoice',
  
  // Returns Management
  CREATE_RETURN: '/api/v2/reverse/create/'
};

// Current active base URL based on environment
const BASE_URL = isDevelopment ? BASE_URLS.TEST : BASE_URLS.LIVE;

// Generate full URLs for each endpoint
const DELHIVERY_APIS = Object.keys(ENDPOINTS).reduce((apis, key) => {
  apis[key] = `${BASE_URL}${ENDPOINTS[key]}`;
  return apis;
}, {});

// Authentication and headers
const DELHIVERY_AUTH = {
  TOKEN_HEADER: 'Authorization',
  TOKEN_PREFIX: 'Token',
  CONTENT_TYPE: 'application/json',
  API_KEY: process.env.DELHIVERY_API_KEY,
  CLIENT_NAME: process.env.DELHIVERY_CLIENT_NAME
};

// Warehouse and return configuration
const DELHIVERY_WAREHOUSE = {
  NAME: process.env.DELHIVERY_WAREHOUSE_NAME,
  ADDRESS: process.env.DELHIVERY_WAREHOUSE_ADDRESS || 'B-4, 358, 7R, Hirra Bagh, Jagraon',
  CITY: process.env.DELHIVERY_WAREHOUSE_CITY || 'Jagraon',
  STATE: process.env.DELHIVERY_WAREHOUSE_STATE || 'Punjab',
  COUNTRY: process.env.DELHIVERY_WAREHOUSE_COUNTRY || 'India',
  PIN: process.env.DELHIVERY_WAREHOUSE_PIN || '142026',
  PHONE: process.env.DELHIVERY_WAREHOUSE_PHONE || '8054435288',
  RETURN_PIN: process.env.DELHIVERY_RETURN_PIN || '142026'
};

module.exports = {
  BASE_URL,
  BASE_URLS,
  ENDPOINTS,
  DELHIVERY_APIS,
  DELHIVERY_AUTH,
  DELHIVERY_WAREHOUSE,
  isDevelopment
};
