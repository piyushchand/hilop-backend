/**
 * Invoice Generator
 * Utility to generate PDF invoices for orders using HTML templates
 */
const fs = require('fs').promises;
const path = require('path');
const { format } = require('date-fns');
const handlebars = require('handlebars');
const puppeteer = require('puppeteer');
const { get_company_data } = require('./companyService');

/**
 * Format currency value
 * @param {Number} value - The value to format
 * @returns {String} - Formatted currency string
 */
const formatCurrency = (value) => {
  return parseFloat(value || 0).toFixed(2);
};

/**
 * Format address object into a proper address string
 * @param {Object} address - The address object
 * @returns {String} - Formatted address string
 */
const formatAddress = (address) => {
  if (!address || typeof address === 'string') {
    return address || '';
  }
  
  const address_parts = [];
  
  // Add line1 and line2
  if (address.line1) address_parts.push(address.line1);
  if (address.line2) address_parts.push(address.line2);
  
  // Add city, state, zipcode
  const city_state_zip = [];
  if (address.city) city_state_zip.push(address.city);
  if (address.state) city_state_zip.push(address.state);
  if (address.zipcode) city_state_zip.push(address.zipcode);
  
  if (city_state_zip.length > 0) {
    address_parts.push(city_state_zip.join(', '));
  }
  
  // Add country
  if (address.country) address_parts.push(address.country);
  
  return address_parts.join('\n');
};

/**
 * Prepare template data from order object
 * @param {Object} order - The order object
 * @param {Object} company_data - The company data
 * @returns {Object} - Template data object
 */
const prepareTemplateData = (order, company_data) => {
  // Format dates safely
  let order_date = 'N/A';
  try {
    if (order.createdAt) {
      const date = new Date(order.createdAt);
      if (!isNaN(date.getTime())) {
        order_date = format(date, 'dd MMM yyyy');
      }
    }
  } catch (error) {
    console.error('Error formatting order date:', error);
  }
  
  const generated_date = format(new Date(), 'dd MMM yyyy HH:mm:ss');

  // Prepare items data safely
  const items = (order.items || []).map(item => {
    const product = item.product || {};
    const quantity = item.quantity || 0;
    const price = item.price || 0;
    
    return {
      name: product.name?.en || product.name || 'Unknown Product',
      label: product.label?.en || product.label || '',
      quantity: quantity,
      unit_price: formatCurrency(price),
      total_price: formatCurrency(price * quantity)
    };
  });

  // Prepare address data
  const shipping_address = order.shipping_address || {};
  const billing_address = order.billing_address || shipping_address;

  return {
    // Company information
    company_name: company_data.name || 'Hilop',
    company_logo: company_data.logo?.url || null,
    company_address: formatAddress(company_data.address),
    company_phone: company_data.phone || '',
    company_email: company_data.email || '',
    company_website: company_data.website || '',
    company_terms: company_data.terms || '',

    // Order information
    order_number: order.order_number,
    order_date: order_date,
    generated_date: generated_date,
    status: order.status,

    // Payment information
    payment_method: order.payment?.method || 'Not specified',
    payment_status: order.payment?.status || 'Pending',
    tracking_number: order.shipping?.tracking_number || null,

    // Billing address
    billing_name: billing_address.name || '',
    billing_phone: billing_address.phone_number || '',
    billing_address: billing_address.address || '',
    billing_landmark: billing_address.landmark || '',
    billing_city: billing_address.city || '',
    billing_state: billing_address.state || '',
    billing_zipcode: billing_address.zipcode || '',
    billing_country: billing_address.country || '',

    // Shipping address
    shipping_name: shipping_address.name || '',
    shipping_phone: shipping_address.phone_number || '',
    shipping_address: shipping_address.address || '',
    shipping_landmark: shipping_address.landmark || '',
    shipping_city: shipping_address.city || '',
    shipping_state: shipping_address.state || '',
    shipping_zipcode: shipping_address.zipcode || '',
    shipping_country: shipping_address.country || '',

    // Items
    items: items,

    // Financial summary
    subtotal: formatCurrency(order.subtotal),
    shipping_fee: order.shipping_fee ? formatCurrency(order.shipping_fee) : null,
    tax: order.tax ? formatCurrency(order.tax) : null,
    hilop_coins_discount: order.hilop_coins_discount ? formatCurrency(order.hilop_coins_discount) : null,
    plan_discount: order.plan_discount ? formatCurrency(order.plan_discount) : null,
    total: formatCurrency(order.total)
  };
};

/**
 * Generate an invoice PDF for an order using HTML template
 * @param {Object} order - The order object with all details
 * @param {Stream} stream - The stream to write the PDF to
 * @returns {Promise} - Resolves when PDF generation is complete
 */
const generateInvoice = async (order, stream) => {
  let browser = null;
  
  try {
    // Validate order object
    if (!order) {
      throw new Error('Order object is required');
    }
    
    if (!order.order_number) {
      throw new Error('Order number is required');
    }
    
    // Get company data
    const company_data = await get_company_data();

    // Read the HTML template
    const template_path = path.join(__dirname, '..', 'templates', 'invoice.html');
    const html_template = await fs.readFile(template_path, 'utf8');

    // Register Handlebars helpers
    handlebars.registerHelper('eq', function(a, b) {
      return a === b;
    });
    
    // Compile the template with Handlebars
    const template = handlebars.compile(html_template);

    // Prepare template data with error handling
    let template_data;
    try {
      template_data = prepareTemplateData(order, company_data);
    } catch (data_error) {
      console.error('Error preparing template data:', data_error);
      throw new Error(`Failed to prepare invoice data: ${data_error.message}`);
    }

    // Generate HTML with data
    let html_content;
    try {
      html_content = template(template_data);
    } catch (template_error) {
      console.error('Error compiling template:', template_error);
      throw new Error(`Failed to compile invoice template: ${template_error.message}`);
    }

    // Launch Puppeteer browser
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();

    // Set content and wait for it to load
    await page.setContent(html_content, {
      waitUntil: 'networkidle0'
    });

    // Generate PDF
    const pdf_buffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '20px',
        right: '20px',
        bottom: '20px',
        left: '20px'
      }
    });

    // Write PDF to stream
    stream.write(pdf_buffer);
    stream.end();

    return Promise.resolve();

  } catch (error) {
    console.error('Error generating invoice PDF:', error);
    
    // Write error to stream if possible
    if (stream && !stream.destroyed) {
      stream.destroy(error);
    }
    
    throw error;
  } finally {
    // Clean up browser
    if (browser) {
      try {
        await browser.close();
      } catch (close_error) {
        console.error('Error closing browser:', close_error);
      }
    }
  }
};

module.exports = {
  generateInvoice
};
