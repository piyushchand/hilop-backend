/**
 * Invoice Generator
 * Utility to generate PDF invoices for orders using PDFKit
 */
const PDFDocument = require('pdfkit');
const { format } = require('date-fns');
const { get_company_data } = require('./companyService');

/**
 * Format currency value
 * @param {Number} value - The value to format
 * @returns {String} - Formatted currency string
 */
const formatCurrency = (value) => {
  // PDFKit has issues with Unicode rupee symbol, using Rs. for reliability
  return 'Rs. ' + parseFloat(value || 0).toFixed(2);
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
  
  // Add address line
  if (address.address) address_parts.push(address.address);
  if (address.landmark) address_parts.push(address.landmark);
  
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
 * Create PDF invoice using PDFKit
 * @param {Object} order - The order object
 * @param {Object} company_data - The company data
 * @param {Stream} stream - The stream to write PDF to
 * @returns {Promise} - Resolves when PDF generation is complete
 */
const createPDFInvoice = async (order, company_data, stream) => {
  return new Promise((resolve, reject) => {
    try {
      // Create a new PDF document with font that supports Unicode
      const doc = new PDFDocument({ 
        margin: 50
      });
      
      // Try to register a font that supports rupee symbol
      try {
        doc.font('Times-Roman'); // Times-Roman has better Unicode support
      } catch (e) {
        console.log('Font registration failed, using default');
      }
      
      // Pipe the PDF to the response stream
      doc.pipe(stream);
      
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
      
      // Header Section
      doc.fontSize(20).text('INVOICE', 50, 50, { align: 'center' });
      doc.moveDown();
      
      // Company Information
      doc.fontSize(16).text(company_data.name || 'Hilop', 50, 100);
      if (company_data.address) {
        doc.fontSize(10).text(formatAddress(company_data.address), 50, 120);
      }
      if (company_data.phone) {
        doc.text(`Phone: ${company_data.phone}`, 50, 160);
      }
      if (company_data.email) {
        doc.text(`Email: ${company_data.email}`, 50, 175);
      }
      
      // Invoice Details (Right side)
      doc.fontSize(12).text(`Invoice #: ${order.order_number}`, 350, 100);
      doc.text(`Date: ${order_date}`, 350, 115);
      doc.text(`Status: ${order.status}`, 350, 130);
      doc.text(`Generated: ${generated_date}`, 350, 145);
      
      // Customer Information
      const shipping_address = order.shipping_address || {};
      doc.fontSize(14).text('Bill To:', 50, 220);
      doc.fontSize(10);
      if (shipping_address.name) {
        doc.text(shipping_address.name, 50, 240);
      }
      if (shipping_address.phone_number) {
        doc.text(`Phone: ${shipping_address.phone_number}`, 50, 255);
      }
      doc.text(formatAddress(shipping_address), 50, 270);
      

      
      // Items Table
      let yPosition = 320;
      doc.fontSize(12).text('Items:', 50, yPosition);
      yPosition += 20;
      
      // Table headers
      doc.fontSize(10);
      doc.text('Item', 50, yPosition);
      doc.text('Qty', 300, yPosition);
      doc.text('Price', 350, yPosition);
      doc.text('Total', 450, yPosition);
      
      // Draw line under headers
      yPosition += 15;
      doc.moveTo(50, yPosition).lineTo(550, yPosition).stroke();
      yPosition += 10;
      
      // Items
      (order.items || []).forEach(item => {
        const product = item.product || {};
        const quantity = item.quantity || 0;
        const price = item.price || 0;
        const total = price * quantity;
        
        doc.text(product.name?.en || product.name || 'Unknown Product', 50, yPosition, { width: 240 });
        doc.text(quantity.toString(), 300, yPosition);
        doc.text(formatCurrency(price), 350, yPosition);
        doc.text(formatCurrency(total), 450, yPosition);
        yPosition += 20;
      });
      
      // Summary Section
      yPosition += 20;
      doc.moveTo(350, yPosition).lineTo(550, yPosition).stroke();
      yPosition += 15;
      
      doc.text('Subtotal:', 350, yPosition, { width: 100, align: 'right' })
     .text(formatCurrency(order.subtotal), 450, yPosition, { width: 100, align: 'right' });
      yPosition += 15;
      
      if (order.shipping_fee) {
        doc.text('Shipping:', 350, yPosition, { width: 100, align: 'right' })
       .text(formatCurrency(order.shipping_fee), 450, yPosition, { width: 100, align: 'right' });
        yPosition += 15;
      }
      
      if (order.tax) {
        doc.text('Tax:', 350, yPosition, { width: 100, align: 'right' })
       .text(formatCurrency(order.tax), 450, yPosition, { width: 100, align: 'right' });
        yPosition += 15;
      }
      
      if (order.hilop_coins_discount) {
        doc.text('Hilop Coins Discount:', 350, yPosition, { width: 100, align: 'right' })
       .text(`-${formatCurrency(order.hilop_coins_discount)}`, 450, yPosition, { width: 100, align: 'right' });
        yPosition += 15;
      }
      
      if (order.plan_discount) {
        doc.text('Plan Discount:', 350, yPosition);
        doc.text(`-${formatCurrency(order.plan_discount)}`, 450, yPosition);
        yPosition += 15;
      }
      
      // Total
      doc.moveTo(350, yPosition).lineTo(550, yPosition).stroke();
      yPosition += 10;
      doc.fontSize(12).text('Total:', 350, yPosition);
      doc.text(formatCurrency(order.total), 450, yPosition);
      
      // Footer Section
      yPosition += 60;
      
      // Add a separator line
      doc.strokeColor('#CCCCCC')
         .lineWidth(1)
         .moveTo(50, yPosition)
         .lineTo(550, yPosition)
         .stroke();
      
      yPosition += 20;
      
      // Thank you message
      doc.fontSize(12)
         .fillColor('#000000')
         .text('Thank you for your business!', 50, yPosition, { align: 'center', width: 500 });
      
      yPosition += 25;
      
      // Terms and conditions
      doc.fontSize(8)
         .text('Terms & Conditions:', 50, yPosition)
         .text('• All sales are final unless otherwise specified', 50, yPosition + 12)
         .text('• Please retain this invoice for your records', 50, yPosition + 24)
         .text('• For any queries, please contact our customer support', 50, yPosition + 36);
      
      // Company contact info in footer
      doc.fontSize(8)
         .text(`${company_data.name || 'Hilop'}`, 350, yPosition, { align: 'right', width: 200 });
      
      if (company_data.phone) {
        doc.text(`Phone: ${company_data.phone}`, 350, yPosition + 12, { align: 'right', width: 200 });
      }
      
      if (company_data.email) {
        doc.text(`Email: ${company_data.email}`, 350, yPosition + 24, { align: 'right', width: 200 });
      }
      
      if (company_data.website) {
        doc.text(`Website: ${company_data.website}`, 350, yPosition + 36, { align: 'right', width: 200 });
      }
      
      // Page number (if needed for multi-page invoices)
      doc.fontSize(8)
         .fillColor('#666666')
         .text('Page 1 of 1', 50, 750, { align: 'center', width: 500 });
      
      // Finalize the PDF
      doc.end();
      
      doc.on('end', () => {
        console.log('PDF generation completed successfully');
        resolve();
      });
      
      doc.on('error', (error) => {
        console.error('PDF generation error:', error);
        reject(error);
      });
      
    } catch (error) {
      console.error('Error creating PDF invoice:', error);
      reject(error);
    }
  });
};

/**
 * Generate an invoice PDF for an order using PDFKit
 * @param {Object} order - The order object with all details
 * @param {Stream} stream - The stream to write the PDF to
 * @returns {Promise} - Resolves when PDF generation is complete
 */
const generateInvoice = async (order, stream) => {
  try {
    // Validate order object
    if (!order) {
      throw new Error('Order object is required');
    }
    
    if (!order.order_number) {
      throw new Error('Order number is required');
    }
    
    console.log('Starting PDF invoice generation for order:', order.order_number);
    
    // Get company data
    const company_data = await get_company_data();
    console.log('Company data retrieved successfully');
    
    // Create PDF invoice using PDFKit
    await createPDFInvoice(order, company_data, stream);
    console.log('PDF invoice generated and streamed successfully for order:', order.order_number);

    return Promise.resolve();

  } catch (error) {
    console.error('Error generating invoice:', error);
    
    // Send error response to stream if possible
    if (stream && !stream.destroyed && !stream.headersSent) {
      try {
        stream.statusCode = 500;
        stream.write('Error generating invoice: ' + error.message);
        stream.end();
      } catch (streamError) {
        console.error('Error writing to stream:', streamError);
      }
    }
    
    throw error;
  }
};

module.exports = {
  generateInvoice
};
