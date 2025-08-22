/**
 * Delhivery API Service
 * Production-ready utility functions for Delhivery APIs
 */

const axios = require('axios');
const { 
  DELHIVERY_APIS, 
  DELHIVERY_AUTH, 
  DELHIVERY_WAREHOUSE 
} = require('../config/delhiveryConfig');

/**
 * Create headers for Delhivery API requests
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
 * Handle API errors consistently
 * @param {Error} error - Error object from axios
 * @param {String} operation - Description of the operation that failed
 * @throws {Error} - Rethrows with more context
 */
const handle_api_error = (error, operation) => {
  console.error(`Delhivery API Error (${operation}):`, error);
  
  let error_message = 'Unknown error occurred';
  let status_code = 500;
  
  if (error.response) {
    // The request was made and the server responded with a status code
    // that falls out of the range of 2xx
    status_code = error.response.status;
    error_message = error.response.data?.error || 
                   error.response.data?.message || 
                   `API responded with status ${error.response.status}`;
    console.error('Response data:', error.response.data);
  } else if (error.request) {
    // The request was made but no response was received
    error_message = 'No response received from Delhivery API';
    console.error('No response received:', error.request);
  } else {
    // Something happened in setting up the request that triggered an Error
    error_message = error.message;
  }
  
  const enhanced_error = new Error(`Delhivery ${operation} failed: ${error_message}`);
  enhanced_error.status = status_code;
  enhanced_error.original_error = error;
  enhanced_error.delhivery_operation = operation;
  
  throw enhanced_error;
};

/**
 * Check serviceability of a pincode
 * @param {string} pincode - Pincode to check
 * @returns {Promise<Object>} - Serviceability details
 */
const check_serviceability = async (pincode) => {
  try {
    console.log(`Checking serviceability for pincode: ${pincode}`);
    
    // Prepare request parameters
    const params = {
      // token: DELHIVERY_AUTH.API_KEY,
      filter_codes: pincode
    };
    
    // Make API request
    const response = await axios.get(`${DELHIVERY_APIS.CHECK_SERVICEABILITY}?filter_codes=${pincode}`, {
    
      headers: create_headers()
    });
    
    // Process response
    const data = response.data;
    
    // Check if pincode is in delivery_codes
    if (data.delivery_codes.length === 0 || !data.delivery_codes[0].postal_code) {
      return {
        success: false,
        message: 'Pincode not found or not serviceable',
        delivery_codes: {}
      };
    }
    
    // Add explicit is_serviceable flag for easier checking
    const pincodeData = data.delivery_codes[0].postal_code;
    pincodeData.is_serviceable = 
      pincodeData.pre_paid === 'Y' && 
      pincodeData.cash === 'Y' && 
      pincodeData.pickup === 'Y';
    
    return {
      success: true,
      delivery_codes: {
        [pincode]: pincodeData
      }
    };
  } catch (error) {
    handle_api_error(error, 'serviceability check');
  }
};

/**
 * Create a new delivery order
 * @param {Object} orderData - Order details
 * @returns {Promise<Object>} - Created order details
 */
const create_order = async (orderData) => {
  try {
    console.log(`Creating delivery order for: ${orderData.order_id}`);
    
    // Format the shipment data according to Delhivery API requirements
    const shipment = {
      client: DELHIVERY_AUTH.CLIENT_NAME,
      name: orderData.name,
      add: `${orderData.address}, ${orderData.landmark || ''}`,
      pin: orderData.pin,
      city: orderData.city,
      state: orderData.state,
      country: orderData.country,
      phone: orderData.phone || orderData.phone_number,
      order: orderData.order_id,
      payment_mode: orderData.payment_method === 'COD' ? 'COD' : 'Prepaid',
      cod_amount: orderData.cod_amount || (orderData.payment_method === 'COD' ? orderData.total_amount.toString() : '0'),
      total_amount: orderData.total_amount.toString(),
      shipment_length: orderData.shipment_dimensions?.length || orderData.shipment_length || '10',
      shipment_width: orderData.shipment_dimensions?.breadth || orderData.shipment_width || '10',
      shipment_height: orderData.shipment_dimensions?.height || orderData.shipment_height || '10',
      weight: orderData.shipment_weight || orderData.weight || '0.5',
      waybill: orderData.waybill || '',  // If waybill is pre-generated
      return_pin: DELHIVERY_WAREHOUSE.RETURN_PIN,
      products_desc: orderData.products ? orderData.products.map(product => `${product.name} (x${product.quantity})`).join(', ') : '',      
      quantity: orderData.products ? orderData.products.reduce((total, product) => total + product.quantity, 0) : 0,     
      return_city: DELHIVERY_WAREHOUSE.CITY,
      return_state: DELHIVERY_WAREHOUSE.STATE,
      return_country: DELHIVERY_WAREHOUSE.COUNTRY,
      return_phone: DELHIVERY_WAREHOUSE.PHONE,
      return_add: DELHIVERY_WAREHOUSE.ADDRESS,
      return_name: DELHIVERY_WAREHOUSE.NAME
    };

    const shipmentData = {
      shipments: [shipment],
      pickup_location: {
        name: DELHIVERY_WAREHOUSE.NAME
      }
    };
    
    // Format the request data to match the expected Delhivery API format
    // Using URL-encoded format as required by the API
    const requestData = `format=json&data=${JSON.stringify(shipmentData)}`;
    
    // Make API request
    const response = await axios.post(
      DELHIVERY_APIS.CREATE_ORDER,
      requestData,
      { 
        headers: {
          ...create_headers(),
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      }
    );
    
    // Process response
    const data = response.data;
    
    // Check for errors in the response
    if (data.packages && data.packages.length > 0) {
      const packageData = data.packages[0];
      
      // Format the response for consistency
      return {
        success: true,
        packages: data.packages,
        message: 'Order created successfully',
        waybill: packageData.waybill
      };
    } else if (data.error) {
      throw new Error(data.error);
    } else {
      throw new Error('Unknown error occurred while creating order');
    }
  } catch (error) {
    handle_api_error(error, 'order creation');
  }
};

/**
 * Track an order by waybill
 * @param {string} waybill - Waybill number
 * @returns {Promise<Object>} - Tracking details
 */
const track_order = async (waybill) => {
  try {
    console.log(`Tracking order with waybill: ${waybill}`);
    
    // Prepare request parameters
    const params = {
      waybill: waybill,
      token: DELHIVERY_AUTH.API_KEY
    };
    
    // Make API request
    const response = await axios.get(DELHIVERY_APIS.TRACK_ORDER, {
      params,
      headers: create_headers()
    });
    
    // Process response
    const data = response.data;
    
    // Check if tracking data exists
    if (!data.ShipmentData || data.ShipmentData.length === 0) {
      return {
        success: false,
        message: 'No tracking information found for this waybill',
        waybill
      };
    }
    
    const shipmentData = data.ShipmentData[0];
    const scans = shipmentData.Shipment.Scans || [];
    
    // Format checkpoints
    const checkpoints = scans.map(scan => ({
      status: scan.ScanDetail.Scan,
      status_description: scan.ScanDetail.Instructions,
      location: scan.ScanDetail.ScannedLocation,
      date: scan.ScanDetail.ScanDateTime.split('T')[0],
      time: scan.ScanDetail.ScanDateTime.split('T')[1].split('.')[0],
    })).sort((a, b) => {
      // Sort by date and time in descending order (newest first)
      const dateA = new Date(`${a.date} ${a.time}`);
      const dateB = new Date(`${b.date} ${b.time}`);
      return dateB - dateA;
    });
    
    // Get the latest status
    const latestStatus = checkpoints.length > 0 ? checkpoints[0] : null;
    
    return {
      success: true,
      waybill,
      status: latestStatus ? latestStatus.status : 'Unknown', 
      status_description: latestStatus ? latestStatus.status_description : 'Unknown',
      status_date: latestStatus ? `${latestStatus.date} ${latestStatus.time}` : null,
      expected_delivery_date: shipmentData.ExpectedDeliveryDate,
      last_location: latestStatus ? latestStatus.location : null,
      checkpoints: checkpoints,
      reference_number: shipmentData.ReferenceNo,
      origin: shipmentData.Origin,
      destination: shipmentData.Destination
    };
  } catch (error) {
    handle_api_error(error, 'order tracking');
  }
};

/**
 * Cancel an order
 * @param {string} waybill - Waybill number
 * @returns {Promise<Object>} - Cancellation details
 */
const cancel_order = async (waybill) => {
  try {
    console.log(`Cancelling order with waybill: ${waybill}`);
    
    // Prepare request data
    const requestData = {
      waybill: waybill,
      cancellation: true
    };
    
    // Make API request
    const response = await axios.post(
      DELHIVERY_APIS.CANCEL_ORDER,
      requestData,
      { headers: create_headers() }
    );
    
    // Process response
    const data = response.data;
    
    // Check for success
    if (data.success || data.status === 'success') {
      return {
        success: true,
        waybill: waybill,
        status: 'Cancelled',
        cancellation_time: new Date().toISOString(),
        message: data.message || 'Order cancelled successfully'
      };
    } else {
      throw new Error(data.error || data.message || 'Failed to cancel order');
    }
  } catch (error) {
    handle_api_error(error, 'order cancellation');
  }
};

/**
 * Generate waybills from Delhivery API
 * @param {number} count - Number of waybills to generate
 * @returns {Promise<Array>} - Generated waybills
 */
const generate_waybill = async (count = 1) => {
  try {
    console.log(`Generating ${count} waybill(s)`);
    
    // Prepare request parameters
    const params = {
      token: DELHIVERY_AUTH.API_KEY,
      count: count
    };
    
    // Make API request
    const response = await axios.get(DELHIVERY_APIS.GENERATE_WAYBILL, {
      params,
      headers: create_headers()
    });
    
    // Process response
    const data = response.data;
    
    // Check for success
    if (!data.waybills || !Array.isArray(data.waybills) || data.waybills.length === 0) {
      throw new Error('Failed to generate waybills or received empty response');
    }
    
    return {
      success: true,
      waybills: data.waybills,
      count: data.waybills.length,
      message: `Generated ${data.waybills.length} waybill(s) successfully`
    };
  } catch (error) {
    handle_api_error(error, 'waybill generation');
  }
};

/**
 * Create a return order
 * @param {Object} returnData - Return order details
 * @returns {Promise<Object>} - Created return order details
 */
const create_return = async (returnData) => {
  try {
    console.log(`Creating return for waybill: ${returnData.waybill}`);
    
    // Prepare request data
    const requestData = {
      waybill: returnData.waybill,
      return_reason: returnData.reason || 'Customer requested return',
      return_type: returnData.return_type || 'Refund',
      pickup_address: {
        name: returnData.pickup_address?.name || returnData.customer_name,
        add: returnData.pickup_address?.address || returnData.address,
        city: returnData.pickup_address?.city || returnData.city,
        state: returnData.pickup_address?.state || returnData.state,
        country: returnData.pickup_address?.country || returnData.country || 'India',
        pin: returnData.pickup_address?.zipcode || returnData.zipcode,
        phone: returnData.pickup_address?.phone_number || returnData.phone_number
      },
      // Include any additional fields required by Delhivery
      client: DELHIVERY_AUTH.CLIENT_NAME
    };
    
    // Make API request
    const response = await axios.post(
      DELHIVERY_APIS.CREATE_RETURN,
      requestData,
      { headers: create_headers() }
    );
    
    // Process response
    const data = response.data;
    
    // Check for success
    if (data.success || data.return_waybill) {
      return {
        success: true,
        original_waybill: returnData.waybill,
        return_waybill: data.return_waybill,
        status: data.status || 'Return Initiated',
        pickup_date: data.pickup_date || new Date().toISOString().split('T')[0],
        message: data.message || 'Return order created successfully'
      };
    } else {
      throw new Error(data.error || data.message || 'Failed to create return order');
    }
  } catch (error) {
    handle_api_error(error, 'return order creation');
  }
};
/**
 * Verify address with Delhivery
 * @param {Object} addressData - Address details to verify
 * @returns {Promise<Object>} - Address verification details
 */
const verify_address = async (addressData) => {
  try {
    console.log(`Verifying address for pincode: ${addressData.zipcode}`);
    
    // Check if the pincode is serviceable
    const serviceability = await check_serviceability(addressData.zipcode);
    
    // Format address for verification
    const formattedAddress = {
      name: addressData.name,
      phone: addressData.phone_number,
      address: addressData.address,
      city: addressData.city,
      state: addressData.state,
      country: addressData.country || 'India',
      pin: addressData.zipcode,
      landmark: addressData.landmark || ''
    };
    
    // Check if pincode is serviceable
    if (!serviceability.success || !serviceability.delivery_codes[addressData.zipcode]) {
      return {
        is_verified: false,
        message: 'Pincode not serviceable',
        serviceability: null,
        formatted_address: formattedAddress
      };
    }
    
    const pincodeData = serviceability.delivery_codes[addressData.zipcode];
    
    return {
      is_verified: pincodeData.is_serviceable,
      message: pincodeData.is_serviceable ? 'Address verified successfully' : 'Address verification failed',
      serviceability: pincodeData,
      formatted_address: formattedAddress,
      is_cash_on_delivery_available: pincodeData.cod === 'Y'
    };
  } catch (error) {
    handle_api_error(error, 'address verification');
  }
};

/**
 * Generate shipping label PDF
 * @param {string} waybill - Waybill number
 * @returns {Promise<Object>} - Label generation details with PDF URL
 */
const generate_label = async (waybill) => {
  try {
    console.log(`Generating shipping label for waybill: ${waybill}`);
    
    // Prepare request parameters according to Delhivery API format
    const params = {
      wbns: waybill, // waybill numbers parameter
      pdf: 'true',    // request PDF format
      pdf_size: '4R', // PDF size
    };
    
    // Make API request
    const response = await axios.get(DELHIVERY_APIS.GENERATE_LABEL, {
      params,
      headers: create_headers(),
      responseType: 'json' // The API returns JSON with a URL to the PDF
    });
    
    // Process response
    const data = response.data;
    
    // Check for success - Delhivery returns packages array with pdf info
    if (data.packages && data.packages.length > 0 && data.packages_found > 0) {
      const packageData = data.packages[0];
      
      return {
        success: true,
        waybill: waybill,
        pdf_download_link: packageData.pdf_download_link,
        pdf_encoding: packageData.pdf_encoding, // Base64 encoded PDF data
        wbn: packageData.wbn, // Waybill number from response
        packages_found: data.packages_found,
        label_created_at: new Date().toISOString(),
        message: 'Shipping label generated successfully'
      };
    } else {
      throw new Error(data.error || data.message || 'Failed to generate shipping label - No packages found');
    }
  } catch (error) {
    handle_api_error(error, 'shipping label generation');
  }
};

/**
 * Update order details according to Delhivery API documentation
 * Supported fields: waybill, name, phone, pt (payment mode), add, products_desc, weight, dimensions
 * @param {Object} updateData - Order update details
 * @returns {Promise<Object>} - Update response
 */
const update_order = async (updateData) => {
  try {
    console.log(`Updating order with waybill: ${updateData.waybill}`);
    
    // Format the update data according to Delhivery API requirements
    const updatePayload = {
      waybill: updateData.waybill // Required field
    };
    
    // Add optional fields only if they are provided
    if (updateData.name) {
      updatePayload.name = updateData.name;
    }
    
    if (updateData.phone || updateData.phone_number) {
      updatePayload.phone = updateData.phone || updateData.phone_number;
    }
    
    if (updateData.payment_mode || updateData.pt) {
      updatePayload.pt = updateData.payment_mode || updateData.pt;
    }
    
    if (updateData.address || updateData.add) {
      updatePayload.add = updateData.address || updateData.add;
    }
    
    if (updateData.products_desc) {
      updatePayload.products_desc = updateData.products_desc;
    }
    
    if (updateData.weight) {
      updatePayload.weight = parseFloat(updateData.weight);
    }
    
    if (updateData.shipment_height) {
      updatePayload.shipment_height = parseFloat(updateData.shipment_height.toFixed(2));
    }
    
    if (updateData.shipment_width) {
      updatePayload.shipment_width = parseFloat(updateData.shipment_width);
    }
    
    if (updateData.shipment_length) {
      updatePayload.shipment_length = parseFloat(updateData.shipment_length);
    }
    
    let finalPayload = JSON.stringify(updatePayload);
    finalPayload = finalPayload.replace(/"weight":(\d+)(?!\.)/g, '"weight":$1.0');
    finalPayload = finalPayload.replace(/"shipment_height":(\d+)(?!\.)/g, '"shipment_height":$1.0');
    finalPayload = finalPayload.replace(/"shipment_width":(\d+)(?!\.)/g, '"shipment_width":$1.0');
    finalPayload = finalPayload.replace(/"shipment_length":(\d+)(?!\.)/g, '"shipment_length":$1.0');

    console.log('Delhivery update payload:', updatePayload);
    
    // Make API request
    const response = await axios.post(
      DELHIVERY_APIS.EDIT_ORDER,
      finalPayload,
      { 
        headers: {
          ...create_headers(),
          'Content-Type': 'application/json'
        }
      }
    );
    
    // Process response
    const data = response.data;
    
    // Check for success
    if (data.success || data.status === 'success' || response.status === 200) {
      return {
        success: true,
        waybill: updateData.waybill,
        updated_fields: updatePayload,
        message: data.message || 'Order updated successfully',
        updated_at: new Date().toISOString()
      };
    } else {
      throw new Error(data.error || data.message || 'Failed to update order');
    }
  } catch (error) {
    handle_api_error(error, 'order update');
  }
};

/**
 * Create pickup request
 * @param {Object} pickupData - Pickup request details
 * @returns {Promise<Object>} - Pickup request details
 */
const create_pickup = async (pickupData) => {
  try {
    console.log(`Creating pickup request for waybills: ${pickupData.waybills.join(', ')}`);
    
    // Format the pickup data according to Delhivery API requirements
    const pickupRequestData = {
      pickup_time: pickupData.pickup_time || '14:00-18:00',
      pickup_date: pickupData.pickup_date,
      pickup_location: pickupData.pickup_location || DELHIVERY_WAREHOUSE.NAME,
      expected_package_count: pickupData.waybills.length.toString(),
      waybills: pickupData.waybills.join(','),
      address: DELHIVERY_WAREHOUSE.ADDRESS,
      phone: DELHIVERY_WAREHOUSE.PHONE,
      city: DELHIVERY_WAREHOUSE.CITY,
      pin: DELHIVERY_WAREHOUSE.PIN,
      name: DELHIVERY_WAREHOUSE.NAME
    };
    
    // Format the request data as URL-encoded form data similar to order creation
    const requestData = `pickup_time=${encodeURIComponent(pickupRequestData.pickup_time)}&pickup_date=${encodeURIComponent(pickupRequestData.pickup_date)}&pickup_location=${encodeURIComponent(pickupRequestData.pickup_location)}&expected_package_count=${encodeURIComponent(pickupRequestData.expected_package_count)}&waybills=${encodeURIComponent(pickupRequestData.waybills)}&address=${encodeURIComponent(pickupRequestData.address)}&phone=${encodeURIComponent(pickupRequestData.phone)}&city=${encodeURIComponent(pickupRequestData.city)}&pin=${encodeURIComponent(pickupRequestData.pin)}&name=${encodeURIComponent(pickupRequestData.name)}`;
    
    // Make API request
    const response = await axios.post(
      DELHIVERY_APIS.REQUEST_PICKUP,
      requestData,
      { 
        headers: {
          ...create_headers(),
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      }
    );
    
    // Process response
    const data = response.data;
    
    // Check for success
    if (data.success || data.pickup_id) {
      return {
        success: true,
        pickup_id: data.pickup_id,
        waybills: pickupData.waybills,
        pickup_date: pickupData.pickup_date,
        pickup_time: pickupData.pickup_time || '14:00-18:00',
        status: data.status || 'Pickup Scheduled',
        message: data.message || 'Pickup request created successfully'
      };
    } else {
      throw new Error(data.error || data.message || 'Failed to create pickup request');
    }
  } catch (error) {
    handle_api_error(error, 'pickup request creation');
  }
};

module.exports = {
  check_serviceability,
  create_order,
  update_order,
  track_order,
  cancel_order,
  generate_waybill,
  create_return,
  verify_address,
  generate_label,
  create_pickup
};
