/**
 * Invoice Generator
 * Utility to generate PDF invoices for orders
 */
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { format } = require('date-fns');
const axios = require('axios');
const { get_company_data } = require('./companyService');

/**
 * Download an image from a URL
 * @param {String} url - The URL of the image
 * @returns {Promise<Buffer>} - A promise that resolves to the image buffer or null if download fails
 */
const downloadImage = async (url) => {
  // Validate URL
  if (!url || typeof url !== 'string') {
    console.error('Invalid image URL provided');
    return null;
  }
  
  try {
    // Add timeout and validate content type
    const response = await axios.get(url, { 
      responseType: 'arraybuffer',
      timeout: 5000, // 5 second timeout
      validateStatus: status => status === 200
    });
    
    // Check if we got an image
    const contentType = response.headers['content-type'];
    if (!contentType || !contentType.startsWith('image/')) {
      console.error('URL did not return an image:', url);
      return null;
    }
    
    // Check if we got data
    if (!response.data || response.data.length === 0) {
      console.error('Empty image data received');
      return null;
    }
    
    return Buffer.from(response.data, 'binary');
  } catch (error) {
    console.error(`Error downloading image from ${url}:`, error.message);
    return null;
  }
};

/**
 * Generate an invoice PDF for an order
 * @param {Object} order - The order object with all details
 * @param {Stream} stream - The stream to write the PDF to
 * @returns {Promise} - Resolves when PDF generation is complete
 */
const generateInvoice = async (order, stream) => {
  try {
    // Get company data
    const company_data = await get_company_data();
    
    // Download the logo if available
    let logoImage = null;
    if (company_data.logo && company_data.logo.url) {
      logoImage = await downloadImage(company_data.logo.url);
    }
    
    return new Promise((resolve, reject) => {
      try {
        // Create a new PDF document
        const doc = new PDFDocument({ 
          size: 'A4', 
          margin: 50,
          info: {
            Title: `Invoice - ${order.order_number}`,
            Author: company_data.name,
            Subject: 'Order Invoice',
          }
        });

        // Pipe the PDF to the provided stream
        doc.pipe(stream);

        // Add company logo and header
        addHeader(doc, order, logoImage, company_data);
      
      // Add invoice details
      addInvoiceDetails(doc, order);
      
      // Add billing and shipping information
      addAddressInformation(doc, order);
      
      // Add order items table and summary
      const yPos = addItemsTable(doc, order);
      
      // Add order summary
      addOrderSummary(doc, order, yPos);
      
      // Add footer
      addFooter(doc, company_data);

      // Finalize the PDF
      doc.end();
      
      // Resolve when the stream is finished
      stream.on('finish', () => {
        resolve();
      });
      
      // Reject on error
      stream.on('error', (err) => {
        reject(err);
      });
    } catch (error) {
      reject(error);
    }
  });
  } catch (error) {
    throw error;
  }
};

/**
 * Add header with company logo and title
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} order - The order object
 * @param {Buffer} logoImage - The logo image buffer
 * @param {Object} company_data - The company data
 */
const addHeader = (doc, order, logoImage, company_data) => {
  if (logoImage) {
    // Add logo image
    doc.image(logoImage, 50, 45, { 
      width: company_data?.logo?.width || 150,
      height: company_data?.logo?.height || 50
    });
  } else {
    // Fallback to text if logo can't be loaded
    doc.fontSize(20)
       .font('Helvetica-Bold')
       .text(company_data?.name || 'Hilop', 50, 50, { align: 'left' });
  }
  
  // Invoice title
  doc.fontSize(20)
     .font('Helvetica-Bold')
     .text('INVOICE', 450, 50, { align: 'right' });
     
  // Invoice details with adjusted positioning
  doc.fontSize(10)
     .font('Helvetica')
     .text(`Invoice #: ${order.order_number}`, 300, 75, { align: 'right', width: 250 })
     .text(`Date: ${format(new Date(order.createdAt), 'dd/MM/yyyy')}`, 300, 90, { align: 'right', width: 250 });
  
  // Add a horizontal line
  doc.strokeColor('#999999')
     .lineWidth(1)
     .moveTo(50, 110)
     .lineTo(550, 110)
     .stroke();
};

/**
 * Add invoice details
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} order - The order object
 */
const addInvoiceDetails = (doc, order) => {
  doc.fontSize(12)
     .font('Helvetica-Bold')
     .text('Order Information', 50, 130);
  
  doc.fontSize(10)
     .font('Helvetica')
     .text(`Order Number: ${order.order_number || 'N/A'}`, 50, 150);
  
  // Format date safely
  let orderDate = 'N/A';
  try {
    if (order.createdAt) {
      orderDate = format(new Date(order.createdAt), 'dd/MM/yyyy');
    }
  } catch (error) {
    console.error('Error formatting date:', error);
  }
  doc.text(`Order Date: ${orderDate}`, 50, 165);
  
  // Handle payment information safely
  const paymentMethod = order.payment?.method || 'N/A';
  const paymentStatus = order.payment?.status || 'N/A';
  
  doc.text(`Payment Method: ${paymentMethod}`, 50, 180)
     .text(`Payment Status: ${paymentStatus}`, 50, 195);
  
  if (order.tracking_number) {
    doc.text(`Tracking Number: ${order.tracking_number}`, 50, 210);
  }
  
  // Add a horizontal line
  doc.strokeColor('#CCCCCC')
     .lineWidth(1)
     .moveTo(50, 215)
     .lineTo(550, 215)
     .stroke();
};

/**
 * Add billing and shipping information
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} order - The order object
 */
const addAddressInformation = (doc, order) => {
  // Get shipping address safely
  const address = order.shipping_address || {};
  
  // If no shipping address is found, try to get from user's addresses
  let userAddress = {};
  if (!address.name && order.user && order.user.addresses && order.user.addresses.length > 0) {
    // Find the default address or use the first one
    userAddress = order.user.addresses.find(addr => addr.is_default) || order.user.addresses[0] || {};
  }
  
  // Merge addresses with user address as fallback
  const displayAddress = {
    name: address.name || userAddress.name || (order.user ? order.user.name : 'N/A'),
    phone_number: address.phone_number || userAddress.phone_number || (order.user ? order.user.mobile_number : 'N/A'),
    address: address.address || userAddress.address || 'N/A',
    landmark: address.landmark || userAddress.landmark || '',
    city: address.city || userAddress.city || 'N/A',
    state: address.state || userAddress.state || 'N/A',
    zipcode: address.zipcode || userAddress.zipcode || 'N/A',
    country: address.country || userAddress.country || 'India'
  };
  
  // Customer information - move up to save space
  doc.fontSize(11)
     .font('Helvetica-Bold')
     .text('Bill To:', 50, 230);
  
  doc.fontSize(9)
     .font('Helvetica')
     .text(displayAddress.name, 50, 245)
     .text(displayAddress.phone_number, 50, 257)
     .text(displayAddress.address, 50, 269);
  
  let currentY = 281;
  
  if (displayAddress.landmark) {
    doc.text(displayAddress.landmark, 50, currentY);
    currentY += 12;
  }
  
  doc.text(`${displayAddress.city}, ${displayAddress.state} - ${displayAddress.zipcode}`, 50, currentY);
  currentY += 12;
  doc.text(displayAddress.country, 50, currentY);
  
  // Shipping information (if different from billing)
  doc.fontSize(11)
     .font('Helvetica-Bold')
     .text('Ship To:', 300, 230);
  
  doc.fontSize(9)
     .font('Helvetica')
     .text(address.name, 300, 245)
     .text(address.phone_number, 300, 257)
     .text(address.address, 300, 269);
  
  if (address.landmark) {
    doc.text(address.landmark, 300, 281);
    doc.text(`${address.city}, ${address.state} - ${address.zipcode}`, 300, 293)
       .text(address.country, 300, 305);
  } else {
    doc.text(`${address.city}, ${address.state} - ${address.zipcode}`, 300, 281)
       .text(address.country, 300, 293);
  }
};

/**
 * Add items table
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} order - The order object
 * @returns {Number} - The Y position after the table
 */
const addItemsTable = (doc, order) => {
  // Start position for the table - reduce to save space
  const startY = 350;
  
  // Table headers
  doc.fontSize(10)
     .font('Helvetica-Bold')
     .text('Item', 50, startY, { width: 250 })
     .text('Quantity', 300, startY, { width: 50, align: 'center' })
     .text('Price', 350, startY, { width: 100, align: 'right' })
     .text('Total', 450, startY, { width: 100, align: 'right' });
  
  // Add a line below headers
  doc.strokeColor('#CCCCCC')
     .lineWidth(1)
     .moveTo(50, startY + 15)
     .lineTo(550, startY + 15)
     .stroke();
  
  // Add items
  let y = startY + 30;
  
  // Check if order has items
  if (!order.items || !Array.isArray(order.items) || order.items.length === 0) {
    doc.fontSize(10)
       .font('Helvetica-Oblique')
       .text('No items in this order', 50, y, { width: 500, align: 'center' });
    y += 30;
  } else {
    // Process each item safely
    order.items.forEach((item, index) => {
      try {
        const itemName = item.name || 'Unknown Item';
        const quantity = item.quantity || 0;
        
        // Handle price and total safely
        let price = 0;
        let total = 0;
        
        if (typeof item.price === 'number' && !isNaN(item.price)) {
          price = item.price;
        } else if (typeof item.price === 'string') {
          price = parseFloat(item.price) || 0;
        }
        
        if (typeof item.total === 'number' && !isNaN(item.total)) {
          total = item.total;
        } else if (typeof item.total === 'string') {
          total = parseFloat(item.total) || 0;
        } else {
          // Calculate total if not available
          total = price * quantity;
        }
        
        doc.fontSize(10)
           .font('Helvetica')
           .text(itemName, 50, y, { width: 250 })
           .text(quantity.toString(), 300, y, { width: 50, align: 'center' })
           .text(`₹${price.toFixed(2)}`, 350, y, { width: 100, align: 'right' })
           .text(`₹${total.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
        
        y += 20;
        
        // Add a line after each item except the last one
        if (index < order.items.length - 1) {
          doc.strokeColor('#EEEEEE')
             .lineWidth(0.5)
             .moveTo(50, y - 5)
             .lineTo(550, y - 5)
             .stroke();
        }
      } catch (error) {
        console.error('Error processing invoice item:', error);
        // Add a placeholder for the errored item
        doc.fontSize(10)
           .font('Helvetica')
           .text('Item information unavailable', 50, y, { width: 250 })
           .text('--', 300, y, { width: 50, align: 'center' })
           .text('--', 350, y, { width: 100, align: 'right' })
           .text('--', 450, y, { width: 100, align: 'right' });
        y += 20;
      }
    });
  }
  
  // Add a line after all items
  doc.strokeColor('#CCCCCC')
     .lineWidth(1)
     .moveTo(50, y)
     .lineTo(550, y)
     .stroke();
  
  return y + 15; // Return the Y position after the table
};

/**
 * Add order summary
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} order - The order object
 * @param {Number} y - The Y position to start from
 * @returns {Number} - The Y position after the summary
 */
const addOrderSummary = (doc, order, y) => {
  // Summary table
  doc.fontSize(10)
     .font('Helvetica');
  
  // Handle subtotal safely
  let subtotal = 0;
  if (typeof order.subtotal === 'number' && !isNaN(order.subtotal)) {
    subtotal = order.subtotal;
  } else if (typeof order.subtotal === 'string') {
    subtotal = parseFloat(order.subtotal) || 0;
  }
  
  doc.text('Subtotal:', 350, y, { width: 100, align: 'right' })
     .text(`₹${subtotal.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
  
  y += 20;
  
  // Handle shipping fee safely
  let shipping_fee = 0;
  if (typeof order.shipping_fee === 'number' && !isNaN(order.shipping_fee)) {
    shipping_fee = order.shipping_fee;
  } else if (typeof order.shipping_fee === 'string') {
    shipping_fee = parseFloat(order.shipping_fee) || 0;
  }
  
  if (shipping_fee > 0) {
    doc.text('Shipping:', 350, y, { width: 100, align: 'right' })
       .text(`₹${shipping_fee.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  // Handle tax safely
  let tax = 0;
  if (typeof order.tax === 'number' && !isNaN(order.tax)) {
    tax = order.tax;
  } else if (typeof order.tax === 'string') {
    tax = parseFloat(order.tax) || 0;
  }
  
  if (tax > 0) {
    doc.text('Tax:', 350, y, { width: 100, align: 'right' })
       .text(`₹${tax.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  // Handle hilop coins discount safely
  let hilop_coins_discount = 0;
  if (typeof order.hilop_coins_discount === 'number' && !isNaN(order.hilop_coins_discount)) {
    hilop_coins_discount = order.hilop_coins_discount;
  } else if (typeof order.hilop_coins_discount === 'string') {
    hilop_coins_discount = parseFloat(order.hilop_coins_discount) || 0;
  }
  
  if (hilop_coins_discount > 0) {
    doc.text('Hilop Coins Discount:', 350, y, { width: 100, align: 'right' })
       .text(`-₹${hilop_coins_discount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  // Handle coupon discount safely
  if (order.coupon && order.coupon.discount_amount) {
    let coupon_discount = 0;
    if (typeof order.coupon.discount_amount === 'number' && !isNaN(order.coupon.discount_amount)) {
      coupon_discount = order.coupon.discount_amount;
    } else if (typeof order.coupon.discount_amount === 'string') {
      coupon_discount = parseFloat(order.coupon.discount_amount) || 0;
    }
    
    if (coupon_discount > 0) {
      const coupon_code = order.coupon.code || 'DISCOUNT';
      doc.text(`Coupon (${coupon_code}):`, 350, y, { width: 100, align: 'right' })
         .text(`-₹${coupon_discount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
      y += 20;
    }
  }
  
  // Add a line before the total
  doc.strokeColor('#CCCCCC')
     .lineWidth(1)
     .moveTo(350, y)
     .lineTo(550, y)
     .stroke();
  
  y += 10;
  
  // Handle total amount safely
  let total = 0;
  if (typeof order.total === 'number' && !isNaN(order.total)) {
    total = order.total;
  } else if (typeof order.total === 'string') {
    total = parseFloat(order.total) || 0;
  } else {
    // Calculate total if not available
    total = subtotal + shipping_fee + tax - hilop_coins_discount;
    if (order.coupon && order.coupon.discount_amount) {
      let coupon_discount = 0;
      if (typeof order.coupon.discount_amount === 'number' && !isNaN(order.coupon.discount_amount)) {
        coupon_discount = order.coupon.discount_amount;
      } else if (typeof order.coupon.discount_amount === 'string') {
        coupon_discount = parseFloat(order.coupon.discount_amount) || 0;
      }
      total -= coupon_discount;
    }
  }
  
  // Total in bold
  doc.fontSize(12)
     .font('Helvetica-Bold')
     .text('Total:', 350, y, { width: 100, align: 'right' })
     .text(`₹${total.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
  
  // Add payment status
  y += 25;
  const payment_status = order.payment?.status || 'Unknown';
  const status_color = payment_status.toLowerCase() === 'paid' ? '#007700' : 
                      payment_status.toLowerCase() === 'pending' ? '#FF9900' : '#000000';
  
  doc.fontSize(10)
     .fillColor(status_color)
     .text(`Payment Status: ${payment_status}`, 350, y, { width: 200, align: 'right' });
  
  return y + 30; // Return the Y position after the summary
};

/**
 * Add footer
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} company_data - The company data
 */
const addFooter = (doc, company_data) => {
  // Position the footer at the bottom of the page - move up to ensure it fits on one page
  let y = 650;
  // Add a line above the footer
  doc.strokeColor('#999999')
     .lineWidth(1)
     .moveTo(50, y)
     .lineTo(550, y)
     .stroke();
  
  y += 15;
  
  // Footer text - make more compact
  doc.fontSize(9)
     .font('Helvetica');
  
  // Only add footer text if it exists
  if (company_data?.invoice?.footer?.text) {
    doc.text(company_data.invoice.footer.text, 50, y, { align: 'center', width: 500 });
    y += 12;
  }
  
  // Only add footer subtext if it exists
  if (company_data?.invoice?.footer?.subtext) {
    doc.text(company_data.invoice.footer.subtext, 50, y, { align: 'center', width: 500 });
    y += 12;
  }
  
  // Add contact information if available
  const contactInfo = [];
  if (company_data?.email) contactInfo.push(`Email: ${company_data.email}`);
  if (company_data?.phone) contactInfo.push(`Phone: ${company_data.phone}`);
  if (company_data?.website) contactInfo.push(`Website: ${company_data.website}`);
  
  if (contactInfo.length > 0) {
    doc.text(contactInfo.join(' | '), 50, y, { align: 'center', width: 500 });
    y += 24;
  }
  
  // Add legal information right below contact info if available
  if (company_data?.legal?.company_registration || company_data?.legal?.gst) {
    const legalInfo = [];
    if (company_data?.legal?.company_registration) legalInfo.push(company_data.legal.company_registration);
    if (company_data?.legal?.gst) legalInfo.push(company_data.legal.gst);
    
    doc.fontSize(8)
       .text(legalInfo.join(' | '), 50, y, { align: 'center', width: 500 });
  }
};

module.exports = {
  generateInvoice
};
