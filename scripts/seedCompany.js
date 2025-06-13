/**
 * Company Data Seeder
 * Imports brand configuration into the database
 */

const mongoose = require('mongoose');
require('dotenv').config(); // Load environment variables from .env file
const Company = require('../src/api/company/company.model');

/**
 * Create a default company data structure
 */
const getDefaultCompanyData = () => {
  return {
    name: 'Hilop',
    tagline: 'Health at your fingertips',
    email: 'contact@hilop.com',
    phone: '+1 (555) 123-4567',
    website: 'https://hilop.com',
    doctor: {
      name: 'Dr. Medical Expert',
      degree: 'MBBS, MD',
      registration_number: 'MED12345',
      signature_image: 'https://example.com/signature.png'
    },
    address: {
      line1: '123 Health Street',
      line2: 'Suite 101',
      city: 'Wellness City',
      state: 'Health State',
      zipcode: '12345',
      country: 'United States'
    },
    social: {
      facebook: 'https://facebook.com/hilop',
      instagram: 'https://instagram.com/hilop',
      twitter: 'https://twitter.com/hilop'
    },
    logo: {
      url: 'https://example.com/hilop-logo.png',
      width: 150,
      height: 50
    },
    legal: {
      company_registration: 'REG123456789',
      gst: 'GST1234567890',
      terms: 'https://hilop.com/terms',
      privacy: 'https://hilop.com/privacy'
    },
    product: {
      auto_add_threshold_days: 15
    },
    coins: {
      daily_check_in_reward: 5,
      max_balance: 1000
    },
    invoice: {
      prefix: 'INV',
      footer: {
        text: 'Thank you for your business',
        subtext: 'Payment is due within 30 days'
      },
      terms: 'All sales are final'
    }
  };
};

// Connect to MongoDB directly in the script
const connect_db = async () => {
  try {
    // Get MongoDB URI from environment variables - try both possible variable names
    const mongo_uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    
    if (!mongo_uri) {
      throw new Error('MongoDB URI not found in environment variables');
    }
    
    await mongoose.connect(mongo_uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    
    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error('Error connecting to MongoDB:', error.message);
    process.exit(1);
  }
};

// Import data
const import_data = async () => {
  try {
    // Check if company data already exists
    const existing_company = await Company.findOne();
    
    if (existing_company) {
      // Create or update with default data
      const company_data = await Company.findOneAndUpdate(
        {}, // Find the first document
        getDefaultCompanyData(),
        {
          new: true,
          upsert: true
        }
      );

      console.log(`Company data updated successfully: ${company_data.name}`);
    } else {
      await Company.create(getDefaultCompanyData());
    }
    
    console.log('Company data imported successfully');
    process.exit(0);
  } catch (error) {
    console.error(`Error importing data: ${error.message}`);
    process.exit(1);
  }
};

// Delete data
const delete_data = async () => {
  try {
    await Company.deleteMany();
    console.log('Company data deleted successfully');
    process.exit(0);
  } catch (error) {
    console.error(`Error deleting data: ${error.message}`);
    process.exit(1);
  }
};

// Run script
(async () => {
  await connect_db();
  
  if (process.argv[2] === '-d') {
    await delete_data();
  } else {
    await import_data();
  }
})();
