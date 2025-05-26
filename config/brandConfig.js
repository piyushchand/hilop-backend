/**
 * Brand Configuration
 * Contains brand details for use across the application
 */

const brandConfig = {
  // Company details
  name: 'HILOP',
  tagline: 'Health & Wellness Products',
  
  // Contact information
  email: 'support@hilop.com',
  phone: '+91 1234-567890',
  website: 'https://www.hilop.com',
  
  // Address information
  address: {
    line1: '123 Health Street',
    line2: 'Wellness District',
    city: 'Mumbai',
    state: 'Maharashtra',
    zipcode: '400001',
    country: 'India'
  },
  
  // Social media
  social: {
    facebook: 'https://facebook.com/hilopwellness',
    instagram: 'https://instagram.com/hilopwellness',
    twitter: 'https://twitter.com/hilopwellness'
  },
  
  // Logo and branding
  logo: {
    url: 'https://hilop-s3-bucket.s3.ap-south-1.amazonaws.com/brand/logo.png', // Replace with actual logo URL
    width: 150,
    height: 50
  },
  
  // Legal information
  legal: {
    companyRegistration: 'CIN: U12345MH2023PTC123456',
    gst: 'GSTIN: 27AABCH1234A1Z5',
    terms: 'https://www.hilop.com/terms',
    privacy: 'https://www.hilop.com/privacy'
  },
  
  // Invoice specific settings
  invoice: {
    prefix: 'INV-',
    footer: {
      text: 'Thank you for your purchase!',
      subtext: 'For any questions or concerns, please contact our customer support.'
    },
    terms: [
      'All prices are inclusive of GST where applicable.',
      'For complete terms and conditions, visit our website.'
    ]
  }
};

module.exports = brandConfig;
