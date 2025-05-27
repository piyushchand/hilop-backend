/**
 * Delhivery API Service (MOCK IMPLEMENTATION)
 * Mock utility functions for simulating Delhivery APIs
 * This is a temporary bypass implementation that returns fake data
 */

// Mock implementation doesn't need axios for real API calls
// but we'll keep the config imports for consistency
const { 
  DELHIVERY_APIS, 
  DELHIVERY_AUTH, 
  DELHIVERY_WAREHOUSE 
} = require('../config/delhiveryConfig');

/**
 * Mock function for creating headers (not actually used in mock implementation)
 * @param {Object} additionalHeaders - Additional headers to include
 * @returns {Object} - Headers object
 */
const create_headers = (additionalHeaders = {}) => {
  return {
    [DELHIVERY_AUTH.TOKEN_HEADER]: `${DELHIVERY_AUTH.TOKEN_PREFIX} ${DELHIVERY_AUTH.API_KEY}`,
    'Content-Type': DELHIVERY_AUTH.CONTENT_TYPE,
    ...additionalHeaders
  };
};

/**
 * Mock function to check serviceability of a pincode
 * @param {string} pincode - Pincode to check
 * @returns {Promise<Object>} - Mock serviceability details
 */
const check_serviceability = async (pincode) => {
  try {
    console.log(`[MOCK] Checking serviceability for pincode: ${pincode}`);
    
    // Generate mock response based on pincode
    // For demo purposes, we'll make all pincodes serviceable
    const mockResponse = {
      delivery_codes: {
        [pincode]: {
          district: 'Mock District',
          pre_paid: 'Y',
          cash: 'Y',
          cod: 'Y',
          return_pickup: 'Y',
          pickup: 'Y',
          expected_delivery_days: '3-5',
          repl_pickup: 'Y',
          repl_courier: 'Delhivery Surface',
          state_code: 'MH',
          is_serviceable: true
        }
      },
      success: true
    };
    
    return mockResponse;
  } catch (error) {
    console.error('[MOCK] Error in serviceability check:', error.message);
    throw error;
  }
};

/**
 * Mock function to create a new delivery order
 * @param {Object} orderData - Order details
 * @returns {Promise<Object>} - Mock created order details
 */
const create_order = async (orderData) => {
  try {
    console.log(`[MOCK] Creating delivery order for: ${orderData.order_id}`);
    
    // Generate a random waybill number for tracking
    const generateWaybill = () => {
      const prefix = 'MOCK';
      const randomDigits = Math.floor(10000000 + Math.random() * 90000000);
      return `${prefix}${randomDigits}`;
    };
    
    const waybill = generateWaybill();
    
    // Create mock successful response
    const mockResponse = {
      success: true,
      packages: [
        {
          client: DELHIVERY_AUTH.CLIENT_NAME || 'HILOP',
          reference_id: orderData.order_id,
          waybill: waybill,
          payment: orderData.payment_method === 'COD' ? 'COD' : 'Prepaid',
          cod_amount: orderData.payment_method === 'COD' ? orderData.total_amount : '0',
          status: 'Pickup Scheduled',
          status_code: 'PKS',
          status_datetime: new Date().toISOString(),
          expected_delivery_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        }
      ],
      message: 'Order created successfully'
    };
    
    // Log the mock response for debugging
    console.log(`[MOCK] Created order with waybill: ${waybill}`);
    
    return mockResponse;
  } catch (error) {
    console.error('[MOCK] Error creating order:', error.message);
    throw error;
  }
};

/**
 * Mock function to track an order by waybill
 * @param {string} waybill - Waybill number
 * @returns {Promise<Object>} - Mock tracking details
 */
const track_order = async (waybill) => {
  try {
    console.log(`[MOCK] Tracking order with waybill: ${waybill}`);
    
    // Generate random status based on waybill
    // This will provide different statuses for different waybills but consistent for the same waybill
    const statuses = [
      { code: 'PKS', desc: 'Pickup Scheduled' },
      { code: 'PKD', desc: 'Picked' },
      { code: 'DPC', desc: 'Dispatched' },
      { code: 'INT', desc: 'In Transit' },
      { code: 'OFD', desc: 'Out For Delivery' },
      { code: 'DEL', desc: 'Delivered' }
    ];
    
    // Use the waybill to determine a consistent status
    // If waybill starts with 'MOCK', use the last digit to determine status
    let statusIndex = 0;
    if (waybill.startsWith('MOCK')) {
      const lastDigit = parseInt(waybill.slice(-1));
      statusIndex = lastDigit % statuses.length;
    } else {
      // For non-mock waybills, use a random status
      statusIndex = Math.floor(Math.random() * statuses.length);
    }
    
    const status = statuses[statusIndex];
    
    const mockResponse = {
      success: true,
      tracking_data: {
        shipment_id: waybill,
        status: status.desc,
        status_code: status.code,
        current_location: 'Mock Location',
        updated_at: new Date().toISOString(),
        expected_delivery_date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        tracking_history: [
          {
            status: status.desc,
            status_code: status.code,
            location: 'Mock Location',
            timestamp: new Date().toISOString()
          }
        ]
      }
    };
    
    return mockResponse;
  } catch (error) {
    console.error('[MOCK] Error tracking order:', error.message);
    throw error;
  }
};

/**
 * Mock function to cancel an order
 * @param {string} waybill - Waybill number
 * @returns {Promise<Object>} - Mock cancellation details
 */
const cancel_order = async (waybill) => {
  try {
    console.log(`[MOCK] Cancelling order with waybill: ${waybill}`);
    
    // Create mock successful cancellation response
    const mockResponse = {
      success: true,
      waybill: waybill,
      status: 'Cancelled',
      cancellation_time: new Date().toISOString(),
      message: 'Order cancelled successfully'
    };
    
    return mockResponse;
  } catch (error) {
    console.error('[MOCK] Error cancelling order:', error.message);
    throw error;
  }
};

/**
 * Mock function to generate waybills
 * @param {number} count - Number of waybills to generate
 * @returns {Promise<Array>} - Mock generated waybills
 */
const generate_waybill = async (count = 1) => {
  try {
    console.log(`[MOCK] Generating ${count} waybill(s)`);
    
    // Generate random waybill numbers
    const generateWaybill = () => {
      const prefix = 'MOCK';
      const randomDigits = Math.floor(10000000 + Math.random() * 90000000);
      return `${prefix}${randomDigits}`;
    };
    
    // Create array of waybills based on count
    const waybills = Array.from({ length: count }, () => generateWaybill());
    
    // Create mock successful response
    const mockResponse = {
      success: true,
      waybills: waybills,
      count: waybills.length
    };
    
    return mockResponse;
  } catch (error) {
    console.error('[MOCK] Error generating waybill:', error.message);
    throw error;
  }
};

/**
 * Mock function to create a return order
 * @param {Object} returnData - Return order details
 * @returns {Promise<Object>} - Mock created return order details
 */
const create_return = async (returnData) => {
  try {
    console.log(`[MOCK] Creating return for waybill: ${returnData.waybill}`);
    
    // Generate a random return waybill number
    const generateReturnWaybill = () => {
      const prefix = 'MOCKR';
      const randomDigits = Math.floor(10000000 + Math.random() * 90000000);
      return `${prefix}${randomDigits}`;
    };
    
    const returnWaybill = generateReturnWaybill();
    
    // Create mock successful response
    const mockResponse = {
      success: true,
      original_waybill: returnData.waybill,
      return_waybill: returnWaybill,
      status: 'Return Initiated',
      pickup_date: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      message: 'Return order created successfully'
    };
    
    return mockResponse;
  } catch (error) {
    console.error('[MOCK] Error creating return:', error.message);
    throw error;
  }
};
/**
 * Mock function to verify address with Delhivery
 * @param {Object} addressData - Address details to verify
 * @returns {Promise<Object>} - Mock address verification details
 */
const verify_address = async (addressData) => {
  try {
    console.log(`[MOCK] Verifying address for pincode: ${addressData.zipcode}`);
    
    // First check if the pincode is serviceable using our mock function
    const serviceability = await check_serviceability(addressData.zipcode);
    
    // Format address for verification
    const formattedAddress = {
      name: addressData.name,
      phone: addressData.phone_number,
      address: addressData.address,
      city: addressData.city,
      state: addressData.state,
      country: addressData.country,
      pin: addressData.zipcode,
      landmark: addressData.landmark || ''
    };
    
    // Create mock address verification response
    // For demo purposes, we'll make all addresses valid
    const addressVerification = {
      is_verified: true,
      message: 'Address verified successfully',
      serviceability: serviceability.delivery_codes[addressData.zipcode],
      formatted_address: formattedAddress,
      estimated_delivery_days: '3-5',
      is_cash_on_delivery_available: true
    };
    
    return addressVerification;
  } catch (error) {
    console.error('[MOCK] Error verifying address:', error.message);
    throw error;
  }
};

module.exports = {
  check_serviceability,
  create_order,
  track_order,
  cancel_order,
  generate_waybill,
  create_return,
  verify_address
};
