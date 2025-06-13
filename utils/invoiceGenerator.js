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
 * @returns {Promise<Buffer>} - A promise that resolves to the image buffer
 */
const downloadImage = async (url) => {
  try {
    const response = await axios.get(url, { responseType: 'arraybuffer' });
    return Buffer.from(response.data, 'binary');
  } catch (error) {
    console.error('Error downloading logo:', error);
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
        addHeader(doc, order, logoImage);
      
      // Add invoice details
      addInvoiceDetails(doc, order);
      
      // Add billing and shipping information
      addAddressInformation(doc, order);
      
      // Add order items table and summary
      const yPos = addItemsTable(doc, order);
      
      // Add order summary
      addOrderSummary(doc, order, yPos);
      
      // Add footer
      addFooter(doc);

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
 */
const addHeader = (doc, order, logoImage) => {
  if (logoImage) {
    // Add logo image
    doc.image(logoImage, 50, 45, { 
      width: company_data.logo.width || 150,
      height: company_data.logo.height || 50
    });
  } else {
    // Fallback to text if logo can't be loaded
    doc.fontSize(20)
       .font('Helvetica-Bold')
       .text(company_data.name, 50, 50, { align: 'left' });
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
     .text(`Order Number: ${order.order_number}`, 50, 150)
     .text(`Order Date: ${format(new Date(order.createdAt), 'dd/MM/yyyy')}`, 50, 165)
     .text(`Payment Method: ${order.payment.method === 'razorpay' ? 'Online Payment' : 'Cash on Delivery'}`, 50, 180)
     .text(`Payment Status: ${order.payment.status}`, 50, 195);
  
  if (order.tracking_number) {
    doc.text(`Tracking Number: ${order.tracking_number}`, 50, 210);
  }
};

/**
 * Add billing and shipping information
 * @param {PDFDocument} doc - The PDF document
 * @param {Object} order - The order object
 */
const addAddressInformation = (doc, order) => {
  const address = order.shipping_address;
  
  // Customer information - move up to save space
  doc.fontSize(11)
     .font('Helvetica-Bold')
     .text('Bill To:', 50, 230);
  
  doc.fontSize(9)
     .font('Helvetica')
     .text(address.name, 50, 245)
     .text(address.phone_number, 50, 257)
     .text(address.address, 50, 269);
  
  if (address.landmark) {
    doc.text(address.landmark, 50, 281);
    doc.text(`${address.city}, ${address.state} - ${address.zipcode}`, 50, 293)
       .text(address.country, 50, 305);
  } else {
    doc.text(`${address.city}, ${address.state} - ${address.zipcode}`, 50, 281)
       .text(address.country, 50, 293);
  }
  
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
  order.items.forEach((item, index) => {
    doc.fontSize(10)
       .font('Helvetica')
       .text(item.name, 50, y, { width: 250 })
       .text(item.quantity.toString(), 300, y, { width: 50, align: 'center' })
       .text(`₹${item.price.toFixed(2)}`, 350, y, { width: 100, align: 'right' })
       .text(`₹${item.total.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    
    y += 20;
    
    // Add a light line after each item (except the last one)
    if (index < order.items.length - 1) {
      doc.strokeColor('#EEEEEE')
         .lineWidth(0.5)
         .moveTo(50, y - 5)
         .lineTo(550, y - 5)
         .stroke();
    }
  });
  
  // Add a line after all items
  doc.strokeColor('#CCCCCC')
     .lineWidth(1)
     .moveTo(50, y + 5)
     .lineTo(550, y + 5)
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
     .font('Helvetica')
     .text('Subtotal:', 350, y, { width: 100, align: 'right' })
     .text(`₹${order.subtotal.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
  
  y += 20;
  
  if (order.shipping_fee > 0) {
    doc.text('Shipping:', 350, y, { width: 100, align: 'right' })
       .text(`₹${order.shipping_fee.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  if (order.tax > 0) {
    doc.text('Tax:', 350, y, { width: 100, align: 'right' })
       .text(`₹${order.tax.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  if (order.hilop_coins_discount > 0) {
    doc.text('Hilop Coins Discount:', 350, y, { width: 100, align: 'right' })
       .text(`-₹${order.hilop_coins_discount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  if (order.coupon && order.coupon.discount_amount > 0) {
    doc.text(`Coupon (${order.coupon.code}):`, 350, y, { width: 100, align: 'right' })
       .text(`-₹${order.coupon.discount_amount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
    y += 20;
  }
  
  // Add a line before the total
  doc.strokeColor('#CCCCCC')
     .lineWidth(1)
     .moveTo(350, y)
     .lineTo(550, y)
     .stroke();
  
  y += 10;
  
  // Total
  doc.fontSize(12)
     .font('Helvetica-Bold')
     .text('Total:', 350, y, { width: 100, align: 'right' })
     .text(`₹${order.total.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
  
  return y + 30; // Return the Y position after the summary
};

/**
 * Add footer
 * @param {PDFDocument} doc - The PDF document
 */
const addFooter = (doc) => {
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
     .font('Helvetica')
     .text(company_data.invoice.footer.text, 50, y, { align: 'center', width: 500 })
     .text(company_data.invoice.footer.subtext, 50, y + 12, { align: 'center', width: 500 })
     .text(`Email: ${company_data.email} | Phone: ${company_data.phone} | Website: ${company_data.website}`, 50, y + 24, { align: 'center', width: 500 });
  
  // Add legal information right below contact info
  y += 40;
  doc.fontSize(8)
     .text(company_data.legal.company_registration + ' | ' + company_data.legal.gst, 50, y, { align: 'center', width: 500 });
};

module.exports = {
  generateInvoice
};
